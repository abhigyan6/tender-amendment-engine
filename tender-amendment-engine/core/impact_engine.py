from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Optional

import requests
from pydantic import BaseModel, Field

from core.matcher import HybridClauseMatcher, MatchResult, _extract_core_identifier
from core.models import (
    AffectedChecklistAction,
    AmendmentImpact,
    AmendmentItem,
    AmendmentRef,
    ChangeType,
    ChecklistItem,
    ClauseRef,
    TenderClause,
)


def load_local_env() -> None:
    """Lightweight .env loader (no external dependency required)."""
    candidates = [
        Path(__file__).resolve().parent.parent / ".env",
        Path.cwd() / ".env",
    ]
    seen: set[Path] = set()
    for env_path in candidates:
        resolved = env_path.resolve()
        if resolved in seen or not resolved.is_file():
            continue
        seen.add(resolved)
        for raw_line in resolved.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key:
                os.environ.setdefault(key, val)


load_local_env()


class _LLMImpactOutput(BaseModel):
    change_type: ChangeType
    delta_summary: str
    affected_checklist_items: list[AffectedChecklistAction] = Field(default_factory=list)
    confidence_score: float = Field(ge=0.0, le=1.0)
    needs_human_review: Optional[bool] = None
    review_reason: Optional[str] = None
    is_ambiguous: bool = False


AMBIGUOUS_PHRASES = (
    "to be intimated",
    "subject to further",
    "as decided by",
    "may be revised",
    "tbd",
    "tentatively",
    "at the discretion",
    "clarification awaited",
    "will be notified later",
    "indicative only",
    "if deemed necessary",
    "subsequent addendum",
)


def _excerpt(text: str, limit: int = 240) -> str:
    clean = re.sub(r"\s+", " ", text).strip()
    return clean if len(clean) <= limit else clean[: limit - 3].rstrip() + "..."


def _detect_ambiguity(text: str) -> bool:
    lower = text.lower()
    return any(p in lower for p in AMBIGUOUS_PHRASES)


def _classify_change_type(text: str, has_matched_clause: bool) -> ChangeType:
    lower = text.lower()
    if any(k in lower for k in ("deleted", "omitted", "stands cancelled", "withdrawn", "removed", "waived")):
        return "DELETED"
    if any(k in lower for k in ("new clause", "added", "inserted", "addition of", "shall also submit")):
        return "ADDED"
    if any(k in lower for k in ("clarified", "clarification", "it is clarified", "for avoidance of doubt")):
        return "CLARIFIED"
    if not has_matched_clause:
        return "ADDED"
    return "MODIFIED"


def _find_candidate_checklist_items(
    matched_clause: Optional[TenderClause],
    amendment: AmendmentItem,
    checklist: list[ChecklistItem],
) -> list[ChecklistItem]:
    if not checklist:
        return []

    if matched_clause is not None:
        target_id = matched_clause.clause_id.lower().strip()
        target_core = _extract_core_identifier(matched_clause.clause_id)
        linked = [
            item
            for item in checklist
            if any(
                cid.lower().strip() == target_id
                or (target_core and _extract_core_identifier(cid) == target_core)
                for cid in item.linked_clause_ids
            )
        ]
        if linked:
            return linked

    # Fallback: lexical overlap between amendment text and checklist item title/description
    amd_tokens = set(re.findall(r"[a-z0-9]{3,}", amendment.raw_text.lower()))
    scored: list[tuple[int, ChecklistItem]] = []
    for item in checklist:
        item_tokens = set(re.findall(r"[a-z0-9]{3,}", f"{item.title} {item.description}".lower()))
        overlap = len(amd_tokens & item_tokens)
        if overlap >= 3:
            scored.append((overlap, item))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [item for _, item in scored[:2]]


def _extract_concrete_delta(old_text: str, new_text: str) -> tuple[str, str]:
    """
    Build a concrete old-vs-new delta summary and action string heuristically
    when no external LLM API key is configured.
    """
    clean_old = re.sub(r"\s+", " ", old_text).strip()
    clean_new = re.sub(r"\s+", " ", new_text).strip()

    from_to_matches = list(
        re.finditer(
            r"(?:increased|extended|reduced|revised|changed)?\s*\bfrom\s+"
            r"([A-Za-z0-9.,:/\-\s₹$%]{2,45}?)\s+\bto\s+"
            r"([A-Za-z0-9.,:/\-\s₹$%]{2,45}?)(?=\s+(?:from|instead|and\s+\w+\s+is|at\b)|[.;,](?:\s|$)|$)",
            clean_new,
            re.IGNORECASE,
        )
    )
    if from_to_matches:
        pairs = [(m.group(1).strip(), m.group(2).strip()) for m in from_to_matches]
        delta = "; ".join(f"Changed from '{o}' to '{n}'" for o, n in pairs) + "."
        action = "; ".join(f"Update from {o} to {n}" for o, n in pairs) + "."
        return delta, action

    m_instead = re.search(
        r"read\s+as\s+[\"']?([^\"'.;]{4,90})[\"']?\s+instead\s+of\s+[\"']?([^\"'.;]{4,90})[\"']?",
        clean_new,
        re.IGNORECASE,
    )
    if m_instead:
        new_val, old_val = m_instead.group(1).strip(), m_instead.group(2).strip()
        delta = f"Replaced '{old_val}' with '{new_val}'."
        action = f"Update requirement from '{old_val}' to '{new_val}'."
        return delta, action

    qty_re = re.compile(
        r"(?:INR|Rs\.?|USD|\$)\s*[\d,]+(?:\.\d+)?(?:\s*(?:Crore|Cr|Lakh|Million|M))?"
        r"|\b\d+(?:\.\d+)?\s*(?:%|percent|days|months|years|MW|MWh|cycles|hours)\b"
        r"|\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\b",
        re.IGNORECASE,
    )
    old_qtys = qty_re.findall(clean_old)
    new_qtys = qty_re.findall(clean_new)
    if old_qtys and new_qtys and old_qtys != new_qtys:
        old_str = ", ".join(dict.fromkeys(q.strip() for q in old_qtys[:3]))
        new_str = ", ".join(dict.fromkeys(q.strip() for q in new_qtys[:3]))
        delta = f"Original specified [{old_str}]; amendment specifies [{new_str}]."
        action = f"Revise compliance value(s) from {old_str} to {new_str}."
        return delta, action

    delta = f"Amendment states: {_excerpt(clean_new, 180)}"
    action = f"Review and align bid documents with amendment: {_excerpt(clean_new, 140)}"
    return delta, action


def _strip_json_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


def _build_llm_prompt(
    amendment: AmendmentItem,
    match_result: MatchResult,
    candidate_checklist: list[ChecklistItem],
) -> str:
    matched = match_result.best_clause
    clause_block = (
        f"Clause ID: {matched.clause_id} (Page {matched.page_number})\nText:\n{matched.text}"
        if matched is not None
        else "No existing clause matched (likely a newly added requirement)."
    )
    checklist_block = json.dumps(
        [
            {
                "item_id": c.item_id,
                "title": c.title,
                "description": c.description,
                "linked_clause_ids": c.linked_clause_ids,
                "status": c.status,
            }
            for c in candidate_checklist
        ],
        ensure_ascii=False,
        indent=2,
    )

    return f"""You are a senior tender compliance analyst. Analyze the amendment against the original tender clause and candidate bidder checklist items.
Return ONLY valid JSON matching this exact schema:
{{
  "change_type": "MODIFIED" | "ADDED" | "DELETED" | "CLARIFIED",
  "delta_summary": "Concrete side-by-side comparison of old vs. new requirement (exact dates, INR/USD thresholds, validity days, eligibility criteria).",
  "affected_checklist_items": [
    {{"item_id": "CHK-...", "action_required": "Specific action e.g. Update Bank Guarantee validity from 90 to 120 days"}}
  ],
  "confidence_score": 0.0 to 1.0,
  "needs_human_review": true or false,
  "review_reason": "Short explanation if needs_human_review is true, else null",
  "is_ambiguous": true or false
}}

Rules:
- Only reference item_id values present in Candidate Bid Checklist Items.
- Set needs_human_review=true and is_ambiguous=true if wording is vague, deferred ("to be notified", "subject to further review", "as decided by authority"), or creates uncertainty.
- For concrete numeric/date modifications, set confidence_score >= 0.85 and provide exact old vs. new figures in delta_summary and action_required.

Original Tender Clause:
{clause_block}

Amendment Item ({amendment.amendment_id}, Page {amendment.page_number}):
{amendment.raw_text}

Candidate Bid Checklist Items:
{checklist_block}
"""


def _call_gemini(prompt: str, api_key: str) -> Optional[_LLMImpactOutput]:
    model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    try:
        resp = requests.post(
            url,
            headers={"Content-Type": "application/json"},
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "temperature": 0.1,
                },
            },
            timeout=30,
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        return _LLMImpactOutput.model_validate_json(_strip_json_fences(text))
    except Exception:
        return None


def _call_openai_compat(prompt: str, url: str, api_key: str, model: str) -> Optional[_LLMImpactOutput]:
    try:
        resp = requests.post(
            url,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "messages": [{"role": "user", "content": prompt}],
                "response_format": {"type": "json_object"},
                "temperature": 0.1,
                "max_tokens": 700,
            },
            timeout=25,
        )
        if resp.status_code != 200:
            return None
        content = resp.json()["choices"][0]["message"]["content"]
        return _LLMImpactOutput.model_validate_json(_strip_json_fences(content))
    except Exception:
        return None


def _call_llm_structured(
    amendment: AmendmentItem,
    match_result: MatchResult,
    candidate_checklist: list[ChecklistItem],
) -> tuple[Optional[_LLMImpactOutput], str]:
    """
    Prioritize Gemini REST API, then Groq, then OpenAI, returning (output, provider_used).
    Falls back to (None, "heuristic") if no provider succeeds.
    """
    load_local_env()
    prompt = _build_llm_prompt(amendment, match_result, candidate_checklist)

    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if gemini_key:
        out = _call_gemini(prompt, gemini_key)
        if out is not None:
            return out, "gemini"

    groq_key = os.environ.get("GROQ_API_KEY", "").strip()
    if groq_key:
        out = _call_openai_compat(
            prompt,
            "https://api.groq.com/openai/v1/chat/completions",
            groq_key,
            os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b"),
        )
        if out is not None:
            return out, "groq"

    openai_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if openai_key:
        out = _call_openai_compat(
            prompt,
            "https://api.openai.com/v1/chat/completions",
            openai_key,
            os.environ.get("OPENAI_MODEL", "gpt-4o-mini"),
        )
        if out is not None:
            return out, "openai"

    return None, "heuristic"


def analyze_amendments(
    clauses: list[TenderClause],
    amendments: list[AmendmentItem],
    checklist: list[ChecklistItem],
    use_dense_model: bool = True,
) -> list[AmendmentImpact]:
    """Run 2-stage matching + structured delta & impact analysis across all amendment items."""
    matcher = HybridClauseMatcher(clauses, use_dense_model=use_dense_model)
    valid_chk_ids = {c.item_id for c in checklist}
    impacts: list[AmendmentImpact] = []

    for amd in amendments:
        match_res = matcher.match(amd)
        matched_clause = match_res.best_clause
        candidates_chk = _find_candidate_checklist_items(matched_clause, amd, checklist)
        heuristic_ambiguous = _detect_ambiguity(amd.raw_text)

        llm_out, provider_used = _call_llm_structured(amd, match_res, candidates_chk)

        if llm_out is not None:
            change_type = llm_out.change_type
            delta_summary = llm_out.delta_summary
            affected_actions = [
                act for act in llm_out.affected_checklist_items if act.item_id in valid_chk_ids
            ]
            if not affected_actions and candidates_chk:
                affected_actions = [
                    AffectedChecklistAction(
                        item_id=chk.item_id,
                        action_required=f"Review amendment {amd.amendment_id}: {delta_summary}",
                    )
                    for chk in candidates_chk
                ]
            confidence = round(min(llm_out.confidence_score, max(match_res.confidence, 0.5)), 3)
            is_ambiguous = heuristic_ambiguous or llm_out.is_ambiguous
            llm_review_flag = bool(llm_out.needs_human_review)
            llm_review_reason = llm_out.review_reason
        else:
            change_type = _classify_change_type(amd.raw_text, matched_clause is not None)
            old_text = matched_clause.text if matched_clause else ""
            delta_summary, default_action = _extract_concrete_delta(old_text, amd.raw_text)
            if change_type == "DELETED":
                default_action = (
                    f"Remove/waive requirement linked to "
                    f"{matched_clause.clause_id if matched_clause else 'this amendment'}."
                )
            elif change_type == "CLARIFIED":
                default_action = (
                    f"Note clarification for "
                    f"{matched_clause.clause_id if matched_clause else 'bid submission'}: "
                    f"{_excerpt(amd.raw_text, 120)}"
                )

            affected_actions = [
                AffectedChecklistAction(item_id=chk.item_id, action_required=default_action)
                for chk in candidates_chk
            ]
            is_ambiguous = heuristic_ambiguous
            confidence = match_res.confidence
            if is_ambiguous:
                confidence = min(confidence, 0.65)
            if change_type == "ADDED" and matched_clause is None:
                confidence = max(confidence, 0.72)
            llm_review_flag = False
            llm_review_reason = None

        reasons: list[str] = []
        if llm_review_reason:
            reasons.append(llm_review_reason)
        if confidence < 0.75:
            reasons.append(f"Low confidence score ({confidence:.2f} < 0.75)")
        if match_res.is_tie:
            reasons.append("Multiple candidate clauses tied during matching")
        if is_ambiguous:
            reasons.append("Ambiguous or deferred wording detected in amendment")
        if matched_clause is None:
            reasons.append("No matching original clause found in tender")

        needs_human_review = bool(
            confidence < 0.75
            or match_res.is_tie
            or is_ambiguous
            or matched_clause is None
            or llm_review_flag
        )
        review_reason = "; ".join(dict.fromkeys(r for r in reasons if r)) if needs_human_review else None

        orig_ref = ClauseRef(
            clause_id=matched_clause.clause_id if matched_clause else "UNMATCHED / NEW",
            page_number=matched_clause.page_number if matched_clause else 0,
            excerpt=_excerpt(matched_clause.text) if matched_clause else "No matching original clause found.",
        )
        amd_ref = AmendmentRef(
            amendment_id=amd.amendment_id,
            page_number=amd.page_number,
            excerpt=_excerpt(amd.raw_text),
        )

        match_details = {
            "llm_provider_used": provider_used,
            "is_tie": match_res.is_tie,
            "is_ambiguous": is_ambiguous,
            "top_candidates": [
                {
                    "clause_id": c.clause.clause_id,
                    "page_number": c.clause.page_number,
                    "score": round(c.score, 4),
                    "bm25_score": round(c.bm25_score, 4),
                    "dense_score": round(c.dense_score, 4),
                }
                for c in match_res.candidates
            ],
        }

        impact = AmendmentImpact(
            change_type=change_type,
            original_clause_ref=orig_ref,
            amendment_ref=amd_ref,
            delta_summary=delta_summary,
            affected_checklist_items=affected_actions,
            confidence_score=round(float(confidence), 3),
            needs_human_review=needs_human_review,
            review_reason=review_reason,
            llm_provider_used=provider_used,
            match_method=match_res.match_method,
            match_details=match_details,
        )
        impacts.append(impact)

    return impacts
