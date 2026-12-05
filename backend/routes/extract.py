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
import re
from typing import List, Dict, Any

import google.generativeai as genai
from dotenv import load_dotenv
from flask import Blueprint, request, jsonify

load_dotenv()

bp = Blueprint("extract", __name__)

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
        # If the model really misbehaves, fall back to empty structure
        parsed = {"confirmed": [], "unclear": [], "missing_decision": [], "questions": []}
    return parsed

# ── Deterministic quote verifier ──────────────────────────────────
def _word_for_word_verify(items: List[Dict], source: str) -> List[Dict]:
    """Downgrade any paraphrased claim to Unclear.
    Keeps only exact substring matches in confirmed; moves everything else to unclear."""
    verified = []
    for item in items:
        quote = item.get("quote", "")
        if quote and quote in source:  # exact substring
            verified.append(item)
        else:
            # move to unclear with reason
            verified.append({
                "quote": quote,
                "reason": "Downgraded — paraphrased; exact phrase not found in source."
            })
    return verified

# ── Offline rule engine ───────────────────────────────────────────
_VAGUE_WORDS = {"modern", "simple", "quick", "fast", "easy", "ASAP", "soon", "short", "basic"}
_DATE_WORD_RE = re.compile(r"\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]?\s+\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]?\s+\d{1,2},\s*\d{2,4})\b", re.I)

def _detect_vague(source_lower: str) -> List[Dict]:
    found = []
    for word in _VAGUE_WORDS:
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

def _missing_decisions(source_lower: str) -> List[Dict]:
    """Heuristic checklist — ask client if items are missing."""
    prompts = []
    # Check pages
    if not re.search(r"\b(page|pages|screens)\b", source_lower):
        prompts.append({"category": "pages", "prompt": "How many pages / screens do you need?"})
    # Check features
    if not re.search(r"\b(feature|function|integration|payment|login|dashboard)\b", source_lower):
        prompts.append({"category": "features", "prompt": "Which features or integrations are required?"})
    # Check content owner
    if not re.search(r"\b(content|copy|text|writer|owner)\b", source_lower):
        prompts.append({"category": "content_owner", "prompt": "Who will provide the copy / content?"})
    # Check deadline
    if not re.search(r"\b(deadline|by [A-Za-z]+|due|ASAP)\b", source_lower):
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

    # 1️⃣ Try LLM extraction
    try:
        llm_output = _llm_extract(source)
    except Exception:
        llm_output = {"confirmed": [], "unclear": [], "missing_decision": [], "questions": []}

    llm_confirmed = llm_output.get("confirmed", [])
    llm_unclear = llm_output.get("unclear", [])

    # 3️⃣ Offline rule engine fallback (also supplements LLM output)
    fallback_vague = _detect_vague(source_lower)
    vague_quotes = {item["quote"].lower() for item in fallback_vague}
    combined_unclear = list(llm_unclear)
    for item in fallback_vague:
        if item["quote"].lower() not in {u.get("quote", "").lower() for u in combined_unclear}:
            combined_unclear.append(item)

    # 2️⃣ Word-for-word verify confirmed quotes
    confirmed_verified = _word_for_word_verify(llm_confirmed, source)
    missing = _missing_decisions(source_lower)

    llm_questions = llm_output.get("questions", [])
    fallback_questions = _score_questions(combined_unclear, missing)
    questions = llm_questions if llm_questions else fallback_questions

    # 4️⃣ Build highlight ranges from all quoted spans
    # We'll compute character positions of every confirmed & unclear quote in source
    def _find_quotes(text: str, quotes: List[str]) -> List[Any]:
        positions = []
        for q in quotes:
            if not q:
                continue
            start = 0
            while True:
                idx = text.lower().find(q.lower(), start)
                if idx == -1:
                    break
                positions.append((idx, idx + len(q)))
                start = idx + len(q)
        return positions

    confirmed_quotes = [c.get("quote", "") for c in confirmed_verified if c.get("quote")]
    unclear_quotes = [u.get("quote", "") for u in combined_unclear if u.get("quote")]

    if not confirmed_verified:
        sentences = [s.strip() for s in re.split(r"[.!?]+", source) if s.strip()]
        for sentence in sentences:
            if len(sentence) <= 240:
                confirmed_verified.append({
                    "quote": sentence,
                    "reason": "Exact source wording",
                })
        confirmed_quotes = [c.get("quote", "") for c in confirmed_verified if c.get("quote")]

    highlights = {
        "green": [[start, end] for start, end in _find_quotes(source, confirmed_quotes)],
        "amber": [[start, end] for start, end in _find_quotes(source, unclear_quotes)],
    }

    # 5️⃣ Return response
    result = {
        "confirmed": confirmed_verified,
        "unclear": combined_unclear,
        "missing_decision": missing,
        "questions": questions,
        "highlights": highlights,
        "fallback_mode": not bool(os.environ.get("GEMINI_API_KEY", "")),
    }
    return jsonify(result)