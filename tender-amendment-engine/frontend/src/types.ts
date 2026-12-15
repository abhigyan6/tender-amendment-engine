// Mirrors core/models.py exactly. Keep in sync with the FastAPI backend.

export type ChecklistStatus = 'VERIFIED' | 'PENDING' | 'NEEDS_REREVIEW'
export type ChangeType = 'MODIFIED' | 'ADDED' | 'DELETED' | 'CLARIFIED'

export interface TenderClause {
  clause_id: string
  title: string
  text: string
  page_number: number
}

export interface ClauseRef {
  clause_id: string
  page_number: number
  excerpt: string
}

export interface AmendmentRef {
  amendment_id: string
  page_number: number
  excerpt: string
}

export interface AffectedChecklistAction {
  item_id: string
  action_required: string
}

export interface AmendmentImpact {
  change_type: ChangeType
  original_clause_ref: ClauseRef
  amendment_ref: AmendmentRef
  delta_summary: string
  affected_checklist_items: AffectedChecklistAction[]
  confidence_score: number
  needs_human_review: boolean
  review_reason: string | null
  llm_provider_used: string
  match_method: string | null
  match_details: Record<string, unknown> | null
}

export interface AuditTrailEntry {
  timestamp: string
  amendment_id: string
  change_type: ChangeType
  previous_status: ChecklistStatus
  new_status: ChecklistStatus
  delta_summary: string
  action_required: string
  confidence_score: number
  needs_human_review: boolean
  review_reason: string | null
  original_clause_ref: ClauseRef
  amendment_ref: AmendmentRef
}

export interface ChecklistItem {
  item_id: string
  title: string
  description: string
  linked_clause_ids: string[]
  status: ChecklistStatus
  needs_human_review: boolean
  audit_trail: AuditTrailEntry[]
}

export interface TenderIngestResponse {
  tender_id: string
  filename: string
  clauses_extracted: number
  clauses: TenderClause[]
  checklist: ChecklistItem[]
}

export interface AmendmentAnalysisResponse {
  report_id: string
  tender_id: string
  filename: string
  amendments_parsed: number
  impacts: AmendmentImpact[]
  updated_checklist: ChecklistItem[]
}

export interface ChecklistStateResponse {
  tender_id: string
  filename: string
  clauses: TenderClause[]
  checklist: ChecklistItem[]
  amendment_reports: Record<string, unknown>[]
}

export interface ExecutiveReportResponse {
  tender_id: string
  filename: string
  total_clauses: number
  total_checklist_items: number
  amendments_analyzed: number
  items_needing_rereview: number
  human_review_flags: number
  checklist_status_breakdown: Record<string, number>
  llm_providers_used: string[]
  impacts: AmendmentImpact[]
  linked_audit_trail: Record<string, unknown>[]
}
