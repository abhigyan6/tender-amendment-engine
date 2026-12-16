import { CircleAlert, CircleCheck, CircleDashed, Info, Minus, PencilLine, Plus } from 'lucide-react'
import type { ChangeType, ChecklistItem, ChecklistStatus } from '../types'
import { CHANGE_LABEL, STATUS_LABEL, isReviewed, needsAttention } from '../lib/display'

const CHANGE_ICON = { MODIFIED: PencilLine, ADDED: Plus, DELETED: Minus, CLARIFIED: Info } satisfies Record<
  ChangeType,
  unknown
>

export function ChangeBadge({ type }: { type: ChangeType }) {
  const Icon = CHANGE_ICON[type]
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700">
      <Icon className="size-3.5 text-slate-500" aria-hidden />
      {CHANGE_LABEL[type]}
    </span>
  )
}

const STATUS_STYLE: Record<ChecklistStatus, { className: string; Icon: typeof CircleCheck }> = {
  NEEDS_REREVIEW: { className: 'bg-amber-50 text-amber-800 ring-amber-200', Icon: CircleAlert },
  PENDING: { className: 'bg-slate-50 text-slate-600 ring-slate-200', Icon: CircleDashed },
  VERIFIED: { className: 'bg-emerald-50 text-emerald-700 ring-emerald-200', Icon: CircleCheck },
}

export function StatusPill({ item, size = 'md' }: { item: ChecklistItem; size?: 'sm' | 'md' }) {
  const status = item.needs_human_review ? 'NEEDS_REREVIEW' : item.status
  if (!needsAttention(item) && !isReviewed(item)) {
    return <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600">No review requested</span>
  }
  const { className, Icon } = STATUS_STYLE[status]
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full font-medium ring-1 ring-inset ${className} ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
      }`}
    >
      <Icon className={size === 'sm' ? 'size-3' : 'size-3.5'} aria-hidden />
      {isReviewed(item) ? 'Reviewed' : STATUS_LABEL[status]}
    </span>
  )
}
