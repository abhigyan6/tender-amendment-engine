import { ArrowRight, TriangleAlert } from 'lucide-react'
import type { AmendmentImpact, ChecklistItem } from '../types'
import { clauseLabel } from '../lib/display'
import { ChangeBadge, StatusPill } from './Badges'

interface ChangeCardProps {
  impact: AmendmentImpact
  checklistById: Map<string, ChecklistItem>
  onOpenItem: (itemId: string) => void
}

function Excerpt({ label, page, text, tone }: { label: string; page: number; text: string; tone: 'before' | 'after' }) {
  return (
    <div
      className={`flex min-w-0 flex-col rounded-lg border p-4 ${
        tone === 'before' ? 'border-slate-200 bg-slate-50' : 'border-slate-300 bg-white'
      }`}
    >
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h4 className={`text-xs font-semibold ${tone === 'before' ? 'text-slate-500' : 'text-slate-900'}`}>{label}</h4>
        <span className="shrink-0 text-[11px] text-slate-400">Page {page}</span>
      </div>
      <p
        className={`text-sm leading-relaxed break-words whitespace-pre-line ${
          tone === 'before' ? 'text-slate-600' : 'text-slate-900'
        }`}
      >
        {text.trim() || <span className="text-slate-400 italic">No text</span>}
      </p>
    </div>
  )
}

export function ChangeCard({ impact, checklistById, onOpenItem }: ChangeCardProps) {
  const clause = impact.original_clause_ref
  const isAddition = impact.change_type === 'ADDED'
  const isRemoval = impact.change_type === 'DELETED'

  return (
    <article className="rounded-xl border border-slate-200 bg-white">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 pt-5 sm:px-6">
        <ChangeBadge type={impact.change_type} />
        <h3 className="text-sm font-semibold text-slate-900">{clauseLabel(clause.clause_id)}</h3>
        <span className="text-sm text-slate-500">Page {clause.page_number}</span>
      </header>

      <div className="space-y-5 px-5 pt-4 pb-5 sm:px-6">
        {impact.needs_human_review && (
          <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
            <div className="text-sm">
              <p className="font-semibold text-amber-900">Human review needed</p>
              <p className="mt-0.5 text-amber-800">
                {impact.review_reason || 'Please confirm this change against the original documents.'}
              </p>
            </div>
          </div>
        )}

        <section>
          <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">What changed</h4>
          <p className="mt-1.5 text-[15px] leading-relaxed text-slate-900">{impact.delta_summary}</p>
        </section>

        <div className="grid gap-3 md:grid-cols-2">
          <Excerpt
            label="Before (Original Tender)"
            page={clause.page_number}
            text={isAddition ? 'Not in the original tender.' : clause.excerpt}
            tone="before"
          />
          <Excerpt
            label="After (Corrigendum)"
            page={impact.amendment_ref.page_number}
            text={isRemoval && !impact.amendment_ref.excerpt.trim() ? 'Removed by the corrigendum.' : impact.amendment_ref.excerpt}
            tone="after"
          />
        </div>
      </div>

      <footer className="rounded-b-xl border-t border-slate-200 bg-slate-50/60 px-5 py-4 sm:px-6">
        <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Affected checklist action{impact.affected_checklist_items.length === 1 ? '' : 's'}
        </h4>
        {impact.affected_checklist_items.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No checklist items are affected by this change.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {impact.affected_checklist_items.map((action) => {
              const item = checklistById.get(action.item_id)
              return (
                <li
                  key={action.item_id}
                  className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-slate-900">{item?.title ?? 'Checklist item'}</p>
                      {item && <StatusPill status={item.status} size="sm" />}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{action.action_required}</p>
                  </div>
                  {item && (
                    <button
                      type="button"
                      onClick={() => onOpenItem(action.item_id)}
                      className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg px-2.5 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50 sm:self-center"
                    >
                      Open in checklist
                      <ArrowRight className="size-4" aria-hidden />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </footer>
    </article>
  )
}
