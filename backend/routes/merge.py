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
from typing import List, Dict, Any
from flask import Blueprint, request, jsonify

bp = Blueprint("merge", __name__)

# Categories that can be resolved from client reply
RESOLVABLE_CATEGORIES = {"pages", "features", "content_owner", "deadline", "definition_of_done"}

def _find_resolved_in_reply(reply: str, missing_items: List[Dict]) -> Dict[str, str]:
    """Simple heuristic: find if reply addresses a missing decision category.
    Returns mapping category -> new quote from reply."""
    resolved = {}
    reply_lower = reply.lower()
    for item in missing_items:
        cat = item.get("category", "")
        if cat not in RESOLVABLE_CATEGORIES:
            continue
        # Very simple keyword match — real use would be LLM, but offline fallback keeps it deterministic
        keywords = {
            "pages": ["page", "screen"],
            "features": ["feature", "function", "integration", "payment", "login", "dashboard"],
            "content_owner": ["content", "copy", "text", "writer", "provide", "i will", "we have"],
            "deadline": ["deadline", "by ", "due", "friday", "monday", "week", "month", "date"],
            "definition_of_done": ["done", "complete", "finished", "acceptance", "ready"],
        }
        kws = keywords.get(cat, [])
        if any(kw in reply_lower for kw in kws):
            quote = reply.strip()
            import re
            parts = re.split(r"(?<=[.!?])\s+", reply.strip())
            for part in parts:
                if any(kw in part.lower() for kw in kws):
                    quote = part.strip()
                    break
            resolved[cat] = quote[:240]
    return resolved

def _merge_brief(v1: Dict, reply: str) -> Dict:
    """Merge client reply into v1 brief, upgrading TBC items."""
    import copy
    v2 = copy.deepcopy(v1)

    missing = v2.get("missing_decision", [])
    if not missing:
        return v2  # nothing to merge

    resolved = _find_resolved_in_reply(reply, missing)

    # Build new confirmed list
    new_confirmed = list(v2.get("confirmed", []))
    new_unclear = list(v2.get("unclear", []))
    new_missing = []

    for item in missing:
        cat = item.get("category", "")
        if cat in resolved:
            # Upgrade to confirmed
            new_confirmed.append({
                "quote": resolved[cat],
                "reason": f"Resolved from client reply ({cat})"
            })
        else:
            new_missing.append(item)

    v2["confirmed"] = new_confirmed
    v2["unclear"] = new_unclear
    v2["missing_decision"] = new_missing
    v2["version"] = v2.get("version", 1) + 1
    return v2

def _compute_diff(v1: Dict, v2: Dict) -> List[Dict]:
    """Generate 'What Changed' summary."""
    diff = []
    # Compare confirmed lists
    v1_conf = {c.get("quote", "") for c in v1.get("confirmed", [])}
    v2_conf = {c.get("quote", "") for c in v2.get("confirmed", [])}
    for q in v2_conf - v1_conf:
        diff.append({"field": "confirmed", "item": q[:80], "old": "(new)", "new": q})

    # Compare missing lists
    v1_miss = {f"{m.get('category')}:{m.get('prompt','')}" for m in v1.get("missing_decision", [])}
    v2_miss = {f"{m.get('category')}:{m.get('prompt','')}" for m in v2.get("missing_decision", [])}
    for m in v1_miss - v2_miss:
        diff.append({"field": "missing_decision", "item": m[:80], "old": m, "new": "(resolved)"})

    return diff

@bp.route("/merge", methods=["POST"])
def merge():
    data = request.get_json(silent=True)
    if not data or "v1_brief" not in data or "client_reply" not in data:
        return jsonify({"error": "Missing 'v1_brief' or 'client_reply' in payload"}), 400

    v1 = data["v1_brief"]
    reply = data["client_reply"]

    v2 = _merge_brief(v1, reply)
    diff = _compute_diff(v1, v2)

    return jsonify({"v2_brief": v2, "diff": diff})