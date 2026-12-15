from __future__ import annotations

import re
from typing import Optional

import fitz  # PyMuPDF

from core.models import AmendmentItem, ChecklistItem, TenderClause

# Matches explicit clause/section/para headings at the start of a line
EXPLICIT_CLAUSE_RE = re.compile(
    r"^\s*(?P<label>(?:Sub-?[Cc]lause|Clause|Section|Para(?:graph)?|Article|Schedule|Annexure)"
    r"\s+[A-Za-z0-9]+(?:[.\-][A-Za-z0-9]+)*(?:\([a-zA-Z0-9]+\))*)"
    r"(?:\s*[:\-–—]\s*(?P<title>[^\n]{1,120}))?"
    r"(?:\s+(?P<rest>.*))?$"
)

# Matches numbered headings like "4.2(b) Performance Bank Guarantee" or "2.1.3 Technical"
NUMERIC_CLAUSE_RE = re.compile(
    r"^\s*(?P<num>\d+(?:\.\d+)+(?:\([a-zA-Z0-9]+\))?)"
    r"(?:\s*[:\-–—]?\s+(?P<title>[A-Z][^\n]{1,100}))?$"
)

# Matches ALL-CAPS section headers like "TECHNICAL SPECIFICATIONS:" or "FINANCIAL"
CAPS_HEADER_RE = re.compile(
    r"^\s*(?P<header>[A-Z][A-Z0-9 &/\-]{3,55}):?\s*$"
)

# Matches discrete amendment / corrigendum items
AMENDMENT_START_RE = re.compile(
    r"^\s*(?:"
    r"(?:Amendment|Corrigendum|Addendum|Clarification|Sl\.?\s*No\.?|Sr\.?\s*No\.?|Item)\s*#?\s*\d+(?:\.\d+)?"
    r"|\(\d+\)"
    r"|\d+[.)]"
    r")\s*[:\-–—.]?\s*(?P<rest>.*)$",
    re.IGNORECASE,
)

# Extracts an explicit clause/section/para reference anywhere inside an amendment text
CLAUSE_REF_HINT_RE = re.compile(
    r"\b(?P<ref>(?:Sub-?[Cc]lause|Clause|Section|Para(?:graph)?|Article|Schedule|Annexure)"
    r"\s+(?:[IVXLCDM]+|\d+(?:[.\-]\d+)*)(?:\([a-zA-Z0-9]+\))*)",
    re.IGNORECASE,
)


def extract_pages_from_pdf(pdf_bytes: bytes) -> list[tuple[int, str]]:
    """Extract (1-based page_number, text) pairs from PDF bytes using PyMuPDF."""
    pages: list[tuple[int, str]] = []
    with fitz.open(stream=pdf_bytes, filetype="pdf") as doc:
        for idx, page in enumerate(doc, start=1):
            text = page.get_text("text") or ""
            pages.append((idx, text))
    return pages


def _normalize_clause_id(raw_label: str) -> str:
    label = re.sub(r"\s+", " ", raw_label.strip())
    # Title-case the keyword prefix while preserving numbers/Roman numerals
    parts = label.split(" ", 1)
    if len(parts) == 2:
        prefix, ident = parts
        prefix_norm = prefix.capitalize() if prefix.lower() not in {"sub-clause", "subclause"} else "Sub-Clause"
        return f"{prefix_norm} {ident}"
    return label


def parse_tender_clauses_from_pages(pages: list[tuple[int, str]]) -> list[TenderClause]:
    """Parse (page_number, text) pages into structured clause-level TenderClause objects."""
    clauses: list[TenderClause] = []
    current_id: Optional[str] = None
    current_title: str = ""
    current_page: int = 1
    current_lines: list[str] = []

    def flush() -> None:
        nonlocal current_id, current_title, current_lines
        body = "\n".join(line for line in current_lines).strip()
        if current_id and body:
            clauses.append(
                TenderClause(
                    clause_id=current_id,
                    title=current_title.strip(),
                    text=body,
                    page_number=current_page,
                )
            )
        current_lines = []

    for page_num, page_text in pages:
        for raw_line in page_text.splitlines():
            line = raw_line.strip()
            if not line:
                continue

            m_exp = EXPLICIT_CLAUSE_RE.match(line)
            if m_exp:
                flush()
                raw_label = m_exp.group("label")
                title = (m_exp.group("title") or "").strip()
                rest = (m_exp.group("rest") or "").strip()
                if title and len(title) > 70 and "." in title:
                    # Sentence on the same line after colon — keep short title & full text
                    current_title = title.split(".", 1)[0][:70]
                    body_start = f"{title} {rest}".strip()
                else:
                    current_title = title
                    body_start = rest
                current_id = _normalize_clause_id(raw_label)
                if current_title and raw_label.lower().startswith("section"):
                    # Keep e.g. "Section III - Eligibility" when concise
                    if len(current_title) <= 45 and not body_start:
                        current_id = f"{current_id} - {current_title}"
                current_page = page_num
                current_lines = [line] if not body_start else [f"{current_id}: {current_title}".strip(": "), body_start]
                current_lines = [l for l in current_lines if l]
                continue

            m_num = NUMERIC_CLAUSE_RE.match(line)
            if m_num:
                flush()
                num = m_num.group("num")
                title = (m_num.group("title") or "").strip()
                current_id = f"Clause {num}"
                current_title = title[:80] if len(title) <= 80 else title.split(".", 1)[0][:80]
                current_page = page_num
                current_lines = [line]
                continue

            m_caps = CAPS_HEADER_RE.match(line)
            if m_caps and len(line.split()) <= 6:
                flush()
                header = m_caps.group("header").title()
                current_id = f"Section - {header}"
                current_title = header
                current_page = page_num
                current_lines = [line]
                continue

            if current_id is None:
                current_id = f"Section - Page {page_num} Preamble"
                current_title = "Preamble"
                current_page = page_num
            current_lines.append(line)

    flush()

    # Deduplicate clause_ids if repeated across pages (e.g., header repetition)
    seen_counts: dict[str, int] = {}
    for c in clauses:
        count = seen_counts.get(c.clause_id, 0) + 1
        seen_counts[c.clause_id] = count
        if count > 1:
            c.clause_id = f"{c.clause_id} (Part {count})"

    return clauses


def parse_tender_pdf(pdf_bytes: bytes) -> list[TenderClause]:
    pages = extract_pages_from_pdf(pdf_bytes)
    return parse_tender_clauses_from_pages(pages)


def parse_amendment_items_from_pages(pages: list[tuple[int, str]]) -> list[AmendmentItem]:
    """Parse (page_number, text) pages of an Amendment/Corrigendum PDF into discrete items."""
    items: list[AmendmentItem] = []
    current_lines: list[str] = []
    current_page: int = 1
    item_counter = 0

    def flush() -> None:
        nonlocal item_counter, current_lines
        text = "\n".join(current_lines).strip()
        if len(text) < 15:
            current_lines = []
            return
        item_counter += 1
        hint_match = CLAUSE_REF_HINT_RE.search(text)
        hint = _normalize_clause_id(hint_match.group("ref")) if hint_match else None
        items.append(
            AmendmentItem(
                amendment_id=f"AMD-{item_counter}",
                raw_text=text,
                referenced_clause_hint=hint,
                page_number=current_page,
            )
        )
        current_lines = []

    for page_num, page_text in pages:
        lines = page_text.splitlines()
        for raw_line in lines:
            line = raw_line.strip()
            if not line:
                # Blank line can separate items if no explicit numbering was found
                if current_lines and not any(AMENDMENT_START_RE.match(l) for l in current_lines):
                    flush()
                continue

            # Skip generic document title lines before first item
            if not current_lines and re.match(
                r"^(?:CORRIGENDUM|AMENDMENT|ADDENDUM|GOVERNMENT OF|TENDER NO|DATE[:\s])",
                line,
                re.IGNORECASE,
            ) and not AMENDMENT_START_RE.match(line):
                continue

            if AMENDMENT_START_RE.match(line):
                flush()
                current_page = page_num
                current_lines = [line]
            else:
                if not current_lines:
                    current_page = page_num
                current_lines.append(line)

    flush()
    return items


def parse_amendment_pdf(pdf_bytes: bytes) -> list[AmendmentItem]:
    pages = extract_pages_from_pdf(pdf_bytes)
    return parse_amendment_items_from_pages(pages)


def generate_initial_checklist(clauses: list[TenderClause]) -> list[ChecklistItem]:
    """
    Auto-generate an initial bidder checklist from extracted tender clauses.
    Defaults status to VERIFIED so amendment analysis can immediately demonstrate
    VERIFIED -> NEEDS_REREVIEW state transitions in end-to-end testing.
    """
    items: list[ChecklistItem] = []
    idx = 0
    for clause in clauses:
        if "Preamble" in clause.clause_id and len(clause.text) < 80:
            continue
        idx += 1
        clean_desc = re.sub(r"\s+", " ", clause.text).strip()
        if len(clean_desc) > 260:
            clean_desc = clean_desc[:257].rstrip() + "..."

        title = clause.title or clause.clause_id
        if title == clause.clause_id:
            first_sentence = clean_desc.split(".", 1)[0][:70]
            title = f"{clause.clause_id}: {first_sentence}" if first_sentence else clause.clause_id

        items.append(
            ChecklistItem(
                item_id=f"CHK-{idx:03d}",
                title=title,
                description=clean_desc,
                linked_clause_ids=[clause.clause_id],
                status="VERIFIED",
            )
        )
    return items
