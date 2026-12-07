"""
POST /api/merge
Payload:
{
  "v1_brief": {...},          // the original brief from /extract
  "client_reply": "..."       // the client's response text
}
Response:
{
  "v2_brief": {...},          // updated brief with TBC items resolved
  "diff": [                   // "What Changed" summary
    {"field": "confirmed", "item": "page count", "old": "...", "new": "..."},
    ...
  ]
}
"""
import copy
import re
from typing import List, Dict, Any, Set
from flask import Blueprint, request, jsonify

bp = Blueprint("merge", __name__)

# Categories that can be resolved from client reply
RESOLVABLE_CATEGORIES = {"pages", "features", "content_owner", "deadline", "definition_of_done"}

def _find_resolved_in_reply(reply: str, missing_items: List[Dict]) -> List[Dict]:
    """Suggest exact reply excerpts that may answer missing decisions."""
    suggestions = []
    suggested_categories = set()
    reply_lower = reply.lower()
    for item in missing_items:
        cat = item.get("category", "")
        if cat not in RESOLVABLE_CATEGORIES or cat in suggested_categories:
            continue
        keywords = {
            "pages": ["page", "screen"],
            "features": ["feature", "function", "integration", "payment", "login", "dashboard"],
            "content_owner": ["content", "copy", "text", "writer", "provide", "i will", "we have"],
            "deadline": [
                "deadline", "due", "monday", "tuesday", "wednesday", "thursday",
                "friday", "saturday", "sunday", "week", "month", "date",
            ],
            "definition_of_done": ["done", "complete", "finished", "acceptance", "ready"],
        }
        kws = keywords.get(cat, [])
        if any(kw in reply_lower for kw in kws):
            quote = reply.strip()
            parts = re.split(r"(?<=[.!?])\s+", reply.strip())
            for part in parts:
                if any(kw in part.lower() for kw in kws):
                    quote = part.strip()
                    break
            suggestions.append({
                "category": cat,
                "prompt": item.get("prompt", ""),
                "quote": quote[:240],
            })
            suggested_categories.add(cat)
    return suggestions

def _merge_brief(v1: Dict, suggestions: List[Dict], approved_categories: Set[str]) -> Dict:
    """Merge only user-approved reply excerpts into the brief."""
    v2 = copy.deepcopy(v1)
    missing = v2.get("missing_decision", [])
    resolved = {
        item["category"]: item
        for item in suggestions
        if item.get("category") in approved_categories
    }

    new_confirmed = list(v2.get("confirmed", []))
    new_missing = []
    for item in missing:
        cat = item.get("category", "")
        if cat in resolved:
            suggestion = resolved[cat]
            new_confirmed.append({
                "quote": suggestion["quote"],
                "reason": f"Approved from client reply ({cat})",
                "source": "client_reply",
            })
        else:
            new_missing.append(item)

    if len(new_missing) == len(missing):
        return v2

    v2["confirmed"] = new_confirmed
    v2["missing_decision"] = new_missing
    resolved_prompts = {
        item.get("prompt")
        for item in suggestions
        if item.get("category") in approved_categories
    }
    v2["questions"] = [
        question for question in v2.get("questions", [])
        if not isinstance(question, dict)
        or question.get("question") not in resolved_prompts
    ]
    v2["version"] = v2.get("version", 1) + 1
    return v2

def _compute_diff(v1: Dict, v2: Dict) -> List[Dict]:
    """Generate 'What Changed' summary."""
    diff = []
    # Compare confirmed lists
    v1_conf = {c.get("quote", "") for c in v1.get("confirmed", [])}
    v2_conf = {c.get("quote", "") for c in v2.get("confirmed", [])}
    for q in sorted(v2_conf - v1_conf):
        diff.append({"field": "confirmed", "item": q[:80], "old": "(new)", "new": q})

    # Compare missing lists
    v1_miss = {f"{m.get('category')}:{m.get('prompt','')}" for m in v1.get("missing_decision", [])}
    v2_miss = {f"{m.get('category')}:{m.get('prompt','')}" for m in v2.get("missing_decision", [])}
    for m in sorted(v1_miss - v2_miss):
        diff.append({"field": "missing_decision", "item": m[:80], "old": m, "new": "(resolved)"})

    return diff

@bp.route("/merge", methods=["POST"])
def merge():
    data = request.get_json(silent=True)
    if (
        not isinstance(data, dict)
        or not isinstance(data.get("v1_brief"), dict)
        or not isinstance(data.get("client_reply"), str)
        or not data["client_reply"].strip()
    ):
        return jsonify({"error": "Missing 'v1_brief' or 'client_reply' in payload"}), 400

    v1 = data["v1_brief"]
    for field in ("confirmed", "unclear", "missing_decision", "questions"):
        items = v1.get(field, [])
        if not isinstance(items, list) or any(not isinstance(item, dict) for item in items):
            return jsonify({"error": f"'v1_brief.{field}' must be a list of objects"}), 400

    suggestions = _find_resolved_in_reply(
        data["client_reply"].strip(),
        v1.get("missing_decision", []),
    )
    approved_categories = data.get("approved_categories")
    if approved_categories is None:
        return jsonify({
            "v2_brief": v1,
            "suggestions": suggestions,
            "diff": [],
        })
    if (
        not isinstance(approved_categories, list)
        or any(
            not isinstance(category, str)
            or category not in RESOLVABLE_CATEGORIES
            for category in approved_categories
        )
    ):
        return jsonify({"error": "'approved_categories' must be a list of valid categories"}), 400

    v2 = _merge_brief(v1, suggestions, set(approved_categories))
    diff = _compute_diff(v1, v2)
    return jsonify({"v2_brief": v2, "suggestions": suggestions, "diff": diff})