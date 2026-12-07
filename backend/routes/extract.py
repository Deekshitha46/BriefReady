"""
POST /api/extract
Payload: { "text": "<client request text>" }
Response: {
  confirmed: [...],
  unclear: [...],
  missing: [...],
  questions: [...],
  highlights: { "green": [start,end], "amber": [start,end] }
}
Uses Gemini for structured extraction + deterministic quote verifier
+ offline rule engine fallback when Gemini unavailable.
"""
import os
import json
import logging
import re
from typing import List, Dict, Any, Tuple

import google.generativeai as genai
from dotenv import load_dotenv
from flask import Blueprint, request, jsonify

load_dotenv()

bp = Blueprint("extract", __name__)
logger = logging.getLogger(__name__)

# ── Gemini adapter ──────────────────────────────────────────────────
_GEMINI_MODEL = "gemini-2.5-flash-lite"  # cheapest fast model that supports strict JSON

def _configure_gemini():
    api_key = os.environ.get("GEMINI_API_KEY", "")
    if api_key:
        genai.configure(api_key=api_key)
    return bool(api_key)

def _llm_extract(source: str) -> Dict[str, Any]:
    """One optional Gemini call — strict JSON output, skipped when no key exists."""
    if not _configure_gemini():
        raise RuntimeError("GEMINI_API_KEY is not configured")
    model = genai.GenerativeModel(_GEMINI_MODEL)
    # Very strict prompt: output ONLY a JSON object, no prose.
    prompt = f"""
You are extracting structured project requirements from a single client request.
Return STRICT JSON ONLY. Do not add any prose, explanation, or markdown formatting.
Output exactly this schema (no extra keys, no missing required fields):

{{
  "confirmed": [{{"quote": "<exact substring>", "reason": "<why this is confirmed>"}}],
  "unclear": [{{"quote": "<vague phrase>", "reason": "why this is unclear>"}}],
  "missing_decision": [{{"category": "pages|features|content_owner|deadline|definition_of_done", "prompt": "<question to client>"}}],
  "questions": [{{"priority": 1-5, "question": "<plain-language question>"}}]
}}

Client request:
\"\"\"{source}\"\"\"

Guidelines:
- confirmed: every quoted substring MUST appear word-for-word in the source text above. If you cannot find the exact phrase, put it in unclear instead.
- unclear: any vague modifier (modern, simple, ASAP, quick, etc.) goes here with a brief reason.
- missing_decision: pick from categories: pages, features, content_owner, deadline, definition_of_done.
- questions: prioritize 1-5 (1=most critical). Phrase as plain-language copy-ready questions.
"""
    resp = model.generate_content(prompt)
    # The model may wrap JSON in ``` blocks; strip them.
    text = resp.text.strip()
    if text.startswith("```"):
        text = text.lstrip("`")
        if text.endswith("```"):
            text = text[: -len("```")]
        text = text.strip()
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        raise ValueError("Gemini returned invalid JSON") from None
    if not isinstance(parsed, dict):
        raise ValueError("Gemini returned an invalid response shape")
    for field in ("confirmed", "unclear", "missing_decision", "questions"):
        if not isinstance(parsed.get(field), list):
            raise ValueError(f"Gemini returned an invalid {field} field")
    for field in ("confirmed", "unclear", "missing_decision", "questions"):
        if any(not isinstance(item, dict) for item in parsed[field]):
            raise ValueError(f"Gemini returned an invalid item in {field}")
    if any(not isinstance(item.get("question"), str) for item in parsed["questions"]):
        raise ValueError("Gemini returned an invalid question")
    return parsed

# ── Deterministic quote verifier ──────────────────────────────────
def _word_for_word_verify(items: Any, source: str) -> Tuple[List[Dict], List[Dict]]:
    """Downgrade any paraphrased claim to Unclear.
    Keeps only exact substring matches in confirmed; moves everything else to unclear."""
    verified = []
    downgraded = []
    if not isinstance(items, list):
        return verified, downgraded

    for item in items:
        if not isinstance(item, dict):
            continue
        quote = item.get("quote")
        if not isinstance(quote, str) or not quote.strip():
            continue
        if quote in source:
            verified.append({
                **item,
                "reason": "Exact wording from the original request.",
                "source": "request",
            })
        else:
            downgraded.append({
                "quote": "",
                "candidate": quote,
                "reason": "This model suggestion is not an exact quote from the request.",
            })
    return verified, downgraded

# ── Offline rule engine ───────────────────────────────────────────
_VAGUE_WORDS = {
    "modern", "simple", "quick", "quickly", "fast", "easy", "ASAP", "soon", "short",
    "basic", "maybe", "might", "possibly", "perhaps", "probably", "around", "roughly",
}
_MONTH = (
    r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|"
    r"nov(?:ember)?|dec(?:ember)?)"
)
_DATE_WORD_RE = re.compile(
    r"\b(?:"
    r"\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|"
    rf"\d{{1,2}}\s+{_MONTH}\s+\d{{2,4}}|"
    rf"{_MONTH}\s+\d{{1,2}},?\s*\d{{0,4}}|"
    r"(?:mon|tues|wednes|thurs|fri|satur|sun)day"
    r")\b",
    re.I,
)

def _detect_vague(source_lower: str) -> List[Dict]:
    found = []
    for word in sorted(_VAGUE_WORDS):
        # word boundary match, case-insensitive
        pattern = r"\b" + re.escape(word) + r"\b"
        if re.search(pattern, source_lower):
            found.append({"quote": word, "reason": "Vague modifier detected"})
    return found

def _extract_dates(source: str) -> List[Dict]:
    dates = []
    for m in _DATE_WORD_RE.finditer(source):
        dates.append({"quote": m.group(0), "reason": "Date / deadline found"})
    return dates

def _fallback_confirmed(source: str) -> List[Dict]:
    """Only keep complete, exact sentences that contain no detected vague wording."""
    confirmed = []
    for sentence in re.split(r"(?<=[.!?])\s+|[\r\n]+", source):
        sentence = sentence.strip()
        if not sentence or len(sentence) > 240:
            continue
        if _detect_vague(sentence.lower()):
            continue
        confirmed.append({
            "quote": sentence,
            "reason": "Exact source wording (offline fallback)",
            "source": "request",
        })
    return confirmed

def _dedupe_quotes(items: List[Dict]) -> List[Dict]:
    unique = []
    seen = set()
    for item in items:
        quote = item.get("quote") or item.get("candidate", "")
        key = quote.casefold() if isinstance(quote, str) else ""
        if key and key not in seen:
            seen.add(key)
            unique.append(item)
    return unique

def _quote_spans(text: str, quote: str) -> List[Tuple[int, int]]:
    spans = []
    start = 0
    while quote:
        index = text.lower().find(quote.lower(), start)
        if index == -1:
            break
        spans.append((index, index + len(quote)))
        start = index + len(quote)
    return spans

def _missing_decisions(source_lower: str) -> List[Dict]:
    """Heuristic checklist — ask client if items are missing."""
    prompts = []
    # Check pages
    if not re.search(r"\b(page|pages|screens)\b", source_lower):
        prompts.append({"category": "pages", "prompt": "How many pages / screens do you need?"})
    # Check features
    if not re.search(r"\b(feature|function|integration|payment|checkout|cart|login|dashboard)\b", source_lower):
        prompts.append({"category": "features", "prompt": "Which features or integrations are required?"})
    # Check content owner
    if not re.search(r"\b(content|copy|text|writer|owner)\b", source_lower):
        prompts.append({"category": "content_owner", "prompt": "Who will provide the copy / content?"})
    # Check deadline
    if not _DATE_WORD_RE.search(source_lower):
        prompts.append({"category": "deadline", "prompt": "What is your deadline?"})
    # Check definition of done
    if not re.search(r"\b(done|complete|finished|acceptance criteria|ready)\b", source_lower):
        prompts.append({"category": "definition_of_done", "prompt": "What does 'done' look like for you?"})
    return prompts

def _score_questions(unclear: List[Dict], missing: List[Dict]) -> List[Dict]:
    """Build a short, deterministic, prioritized question list."""
    questions = []
    for index, item in enumerate(missing):
        questions.append({
            "priority": 1,
            "question": item["prompt"],
        })
    for item in unclear:
        questions.append({
            "priority": 2,
            "question": f"Could you clarify what you mean by \"{item['quote']}\"?",
        })
    return sorted(questions, key=lambda question: question["priority"])

# ── Route ─────────────────────────────────────────────────────────
@bp.route("/extract", methods=["POST"])
def extract():
    data = request.get_json(silent=True)
    if not data or not str(data.get("text", "")).strip():
        return jsonify({"error": "Missing 'text' in payload"}), 400

    source = str(data["text"]).strip()
    source_lower = source.lower()

    llm_succeeded = False
    try:
        llm_output = _llm_extract(source)
        llm_succeeded = True
    except Exception as exc:
        logger.warning("Gemini extraction failed; using offline rules: %s", exc)
        llm_output = {"confirmed": [], "unclear": [], "missing_decision": [], "questions": []}

    llm_confirmed = llm_output.get("confirmed", [])
    llm_unclear = llm_output.get("unclear", [])

    # Offline rules identify vague wording even when the model is available.
    fallback_vague = _detect_vague(source_lower)
    combined_unclear = [
        item for item in llm_unclear
        if isinstance(item, dict)
        and isinstance(item.get("quote"), str)
        and item["quote"] in source
    ]
    for item in fallback_vague:
        if item["quote"].casefold() not in {
            u.get("quote", "").casefold() for u in combined_unclear
        }:
            combined_unclear.append(item)

    confirmed_verified, downgraded = _word_for_word_verify(llm_confirmed, source)
    combined_unclear.extend(downgraded)
    if not llm_succeeded:
        confirmed_verified = _fallback_confirmed(source)

    confirmed_verified = _dedupe_quotes(confirmed_verified)
    combined_unclear = _dedupe_quotes(combined_unclear)
    unclear_spans = [
        span
        for item in combined_unclear
        for span in _quote_spans(source, item.get("quote", ""))
    ]
    retained_confirmed = []
    for item in confirmed_verified:
        spans = _quote_spans(source, item.get("quote", ""))
        if any(
            start < unclear_end and unclear_start < end
            for start, end in spans
            for unclear_start, unclear_end in unclear_spans
        ):
            combined_unclear.append({
                "quote": item["quote"],
                "reason": "Contains wording flagged as unclear; review before confirming.",
            })
        else:
            retained_confirmed.append(item)
    confirmed_verified = retained_confirmed
    combined_unclear = _dedupe_quotes(combined_unclear)

    missing = _missing_decisions(source_lower)

    llm_questions = llm_output.get("questions", [])
    fallback_questions = _score_questions(combined_unclear, missing)
    questions = llm_questions if llm_questions else fallback_questions

    # Build highlights only from source quotes, with unclear spans taking priority.
    confirmed_quotes = [c.get("quote", "") for c in confirmed_verified if c.get("quote")]
    unclear_quotes = [u.get("quote", "") for u in combined_unclear if u.get("quote")]
    green_spans = [
        span for quote in confirmed_quotes for span in _quote_spans(source, quote)
    ]
    amber_spans = [
        span for quote in unclear_quotes for span in _quote_spans(source, quote)
    ]
    green_spans = [
        (start, end) for start, end in green_spans
        if not any(start < amber_end and amber_start < end for amber_start, amber_end in amber_spans)
    ]

    highlights = {
        "green": [list(span) for span in sorted(set(green_spans))],
        "amber": [list(span) for span in sorted(set(amber_spans))],
    }

    # 5️⃣ Return response
    result = {
        "confirmed": confirmed_verified,
        "unclear": combined_unclear,
        "missing_decision": missing,
        "questions": questions,
        "highlights": highlights,
        "fallback_mode": not llm_succeeded,
    }
    return jsonify(result)