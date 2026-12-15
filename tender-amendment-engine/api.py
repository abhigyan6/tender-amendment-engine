from __future__ import annotations

import uuid
from typing import Optional, Union

from fastapi import Body, FastAPI, File, HTTPException, Query, UploadFile

from core.clause_parser import (
    generate_initial_checklist,
    parse_amendment_pdf,
    parse_tender_pdf,
)
from core.impact_engine import analyze_amendments, load_local_env
from core.models import (
    AmendmentAnalysisResponse,
    ChecklistItem,
    ChecklistStateResponse,
    ChecklistUpsertRequest,
    ExecutiveReportResponse,
    TenderIngestResponse,
)
from core.store import (
    apply_impacts_to_checklist,
    get_amendment_reports,
    get_checklist,
    get_tender,
    init_db,
    save_amendment_report,
    save_checklist,
    save_tender,
)

app = FastAPI(
    title="AI Tender Amendment Impact Detection Engine",
    description="Backend API for clause-level tender parsing, 2-stage hybrid amendment matching, and bid checklist impact tracking.",
    version="0.1.0",
)


@app.on_event("startup")
def on_startup() -> None:
    load_local_env()
    init_db()


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/tender/ingest", response_model=TenderIngestResponse)
async def ingest_tender(
    file: UploadFile = File(...),
    tender_id: Optional[str] = Query(default=None, description="Optional custom tender ID"),
) -> TenderIngestResponse:
    pdf_bytes = await file.read()
    if not pdf_bytes:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")

    try:
        clauses = parse_tender_pdf(pdf_bytes)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse tender PDF: {exc}") from exc

    if not clauses:
        raise HTTPException(status_code=422, detail="No text/clauses could be extracted from tender PDF.")

    tid = tender_id or f"tender-{uuid.uuid4().hex[:8]}"
    filename = file.filename or "tender.pdf"
    checklist = generate_initial_checklist(clauses)

    save_tender(tid, filename, clauses)
    save_checklist(tid, checklist)

    return TenderIngestResponse(
        tender_id=tid,
        filename=filename,
        clauses_extracted=len(clauses),
        clauses=clauses,
        checklist=checklist,
    )


@app.post("/checklist/{tender_id}", response_model=list[ChecklistItem])
def upsert_checklist(
    tender_id: str,
    payload: Union[list[ChecklistItem], ChecklistUpsertRequest, None] = Body(default=None),
) -> list[ChecklistItem]:
    tender = get_tender(tender_id)
    if tender is None:
        raise HTTPException(status_code=404, detail=f"Tender '{tender_id}' not found.")

    if payload is None:
        items = get_checklist(tender_id) or generate_initial_checklist(tender["clauses"])
    elif isinstance(payload, ChecklistUpsertRequest):
        items = payload.items
    else:
        items = payload

    save_checklist(tender_id, items)
    return items


@app.post("/amendment/analyze/{tender_id}", response_model=AmendmentAnalysisResponse)
async def analyze_amendment(
    tender_id: str,
    file: UploadFile = File(...),
    use_dense_model: bool = Query(default=True, description="Use sentence-transformers dense retrieval"),
) -> AmendmentAnalysisResponse:
    tender = get_tender(tender_id)
    if tender is None:
        raise HTTPException(status_code=404, detail=f"Tender '{tender_id}' not found.")

    pdf_bytes = await file.read()
    if not pdf_bytes:
        raise HTTPException(status_code=400, detail="Uploaded amendment PDF file is empty.")

    try:
        amendments = parse_amendment_pdf(pdf_bytes)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse amendment PDF: {exc}") from exc

    if not amendments:
        raise HTTPException(status_code=422, detail="No amendment items could be extracted from PDF.")

    checklist = get_checklist(tender_id)
    impacts = analyze_amendments(
        clauses=tender["clauses"],
        amendments=amendments,
        checklist=checklist,
        use_dense_model=use_dense_model,
    )

    updated_checklist = apply_impacts_to_checklist(tender_id, impacts)
    report_id = f"rep-{uuid.uuid4().hex[:8]}"
    filename = file.filename or "amendment.pdf"
    save_amendment_report(report_id, tender_id, filename, impacts)

    return AmendmentAnalysisResponse(
        report_id=report_id,
        tender_id=tender_id,
        filename=filename,
        amendments_parsed=len(amendments),
        impacts=impacts,
        updated_checklist=updated_checklist,
    )


@app.get("/checklist/{tender_id}", response_model=ChecklistStateResponse)
def get_checklist_state(tender_id: str) -> ChecklistStateResponse:
    tender = get_tender(tender_id)
    if tender is None:
        raise HTTPException(status_code=404, detail=f"Tender '{tender_id}' not found.")

    checklist = get_checklist(tender_id)
    reports = get_amendment_reports(tender_id)

    return ChecklistStateResponse(
        tender_id=tender_id,
        filename=tender["filename"],
        clauses=tender["clauses"],
        checklist=checklist,
        amendment_reports=reports,
    )


@app.get("/report/{tender_id}", response_model=ExecutiveReportResponse)
def get_executive_report(tender_id: str) -> ExecutiveReportResponse:
    tender = get_tender(tender_id)
    if tender is None:
        raise HTTPException(status_code=404, detail=f"Tender '{tender_id}' not found.")

    checklist = get_checklist(tender_id)
    reports = get_amendment_reports(tender_id)

    all_impacts = [imp for rep in reports for imp in rep["impacts"]]
    status_counts: dict[str, int] = {"VERIFIED": 0, "PENDING": 0, "NEEDS_REREVIEW": 0}
    for item in checklist:
        status_counts[item.status] = status_counts.get(item.status, 0) + 1

    providers = sorted({imp.llm_provider_used for imp in all_impacts if imp.llm_provider_used})
    human_review_flags = sum(1 for imp in all_impacts if imp.needs_human_review)

    linked_audit_trail = []
    for item in checklist:
        if not item.audit_trail:
            continue
        linked_audit_trail.append(
            {
                "item_id": item.item_id,
                "title": item.title,
                "current_status": item.status,
                "needs_human_review": item.needs_human_review,
                "linked_clause_ids": item.linked_clause_ids,
                "audit_entries": [entry.model_dump() for entry in item.audit_trail],
            }
        )

    return ExecutiveReportResponse(
        tender_id=tender_id,
        filename=tender["filename"],
        total_clauses=len(tender["clauses"]),
        total_checklist_items=len(checklist),
        amendments_analyzed=len(all_impacts),
        items_needing_rereview=status_counts.get("NEEDS_REREVIEW", 0),
        human_review_flags=human_review_flags,
        checklist_status_breakdown=status_counts,
        llm_providers_used=providers,
        impacts=all_impacts,
        linked_audit_trail=linked_audit_trail,
    )
