from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

ChecklistStatus = Literal["VERIFIED", "PENDING", "NEEDS_REREVIEW"]
ChangeType = Literal["MODIFIED", "ADDED", "DELETED", "CLARIFIED"]


class TenderClause(BaseModel):
    clause_id: str
    title: str = ""
    text: str
    page_number: int = 1


class AmendmentItem(BaseModel):
    amendment_id: str
    raw_text: str
    referenced_clause_hint: Optional[str] = None
    page_number: int = 1


class ClauseRef(BaseModel):
    clause_id: str
    page_number: int
    excerpt: str


class AmendmentRef(BaseModel):
    amendment_id: str
    page_number: int
    excerpt: str


class AffectedChecklistAction(BaseModel):
    item_id: str
    action_required: str


class AmendmentImpact(BaseModel):
    change_type: ChangeType
    original_clause_ref: ClauseRef
    amendment_ref: AmendmentRef
    delta_summary: str
    affected_checklist_items: list[AffectedChecklistAction] = Field(default_factory=list)
    confidence_score: float = Field(ge=0.0, le=1.0)
    needs_human_review: bool
    review_reason: Optional[str] = None
    llm_provider_used: str = "heuristic"
    match_method: Optional[str] = None
    match_details: Optional[dict[str, Any]] = None


class AuditTrailEntry(BaseModel):
    timestamp: str
    amendment_id: str
    change_type: ChangeType
    previous_status: ChecklistStatus
    new_status: ChecklistStatus
    delta_summary: str
    action_required: str
    confidence_score: float
    needs_human_review: bool
    review_reason: Optional[str] = None
    original_clause_ref: ClauseRef
    amendment_ref: AmendmentRef


class ChecklistItem(BaseModel):
    item_id: str
    title: str
    description: str
    linked_clause_ids: list[str] = Field(default_factory=list)
    status: ChecklistStatus = "VERIFIED"
    needs_human_review: bool = False
    audit_trail: list[AuditTrailEntry] = Field(default_factory=list)


class ChecklistUpsertRequest(BaseModel):
    items: list[ChecklistItem]


class TenderIngestResponse(BaseModel):
    tender_id: str
    filename: str
    clauses_extracted: int
    clauses: list[TenderClause]
    checklist: list[ChecklistItem]


class AmendmentAnalysisResponse(BaseModel):
    report_id: str
    tender_id: str
    filename: str
    amendments_parsed: int
    impacts: list[AmendmentImpact]
    updated_checklist: list[ChecklistItem]


class ChecklistStateResponse(BaseModel):
    tender_id: str
    filename: str
    clauses: list[TenderClause]
    checklist: list[ChecklistItem]
    amendment_reports: list[dict[str, Any]]


class ExecutiveReportResponse(BaseModel):
    tender_id: str
    filename: str
    total_clauses: int
    total_checklist_items: int
    amendments_analyzed: int
    items_needing_rereview: int
    human_review_flags: int
    checklist_status_breakdown: dict[str, int]
    llm_providers_used: list[str]
    impacts: list[AmendmentImpact]
    linked_audit_trail: list[dict[str, Any]]
