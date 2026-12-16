import type { ChangeType, ChecklistItem, ChecklistStatus } from '../types'

export const CHANGE_LABEL: Record<ChangeType, string> = {
  MODIFIED: 'Modified',
  ADDED: 'Added',
  DELETED: 'Removed',
  CLARIFIED: 'Clarified',
}

export const STATUS_LABEL: Record<ChecklistStatus, string> = {
  NEEDS_REREVIEW: 'Needs review',
  PENDING: 'Not checked',
  VERIFIED: 'Verified',
}

const STATUS_ORDER: Record<ChecklistStatus, number> = { NEEDS_REREVIEW: 0, PENDING: 1, VERIFIED: 2 }

/** Urgent items first; original checklist order is kept within each group. */
export function sortChecklist(items: ChecklistItem[]): ChecklistItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => STATUS_ORDER[a.item.status] - STATUS_ORDER[b.item.status] || a.index - b.index)
    .map(({ item }) => item)
}

export function needsAttention(item: ChecklistItem): boolean {
  return item.status !== 'VERIFIED' || item.needs_human_review
}

/** "4.2" -> "Clause 4.2"; labels that already read naturally are kept as-is. */
export function clauseLabel(clauseId: string): string {
  const id = clauseId.trim()
  return /^\d/.test(id) ? `Clause ${id}` : id
}

export function requiredAction(item: ChecklistItem): string {
  const latest = item.audit_trail.at(-1)
  return latest?.action_required || item.description
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatTimestamp(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function isReviewed(item: ChecklistItem): boolean {
  return !needsAttention(item) && item.audit_trail.at(-1)?.amendment_id === 'HUMAN-SIGNOFF'
}
