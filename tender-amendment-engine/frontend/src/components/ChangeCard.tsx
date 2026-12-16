import { useState } from 'react'
import { ArrowRight, TriangleAlert } from 'lucide-react'
import type { AmendmentImpact, ChecklistItem } from '../types'
import { clauseLabel, needsAttention } from '../lib/display'
import { ChangeBadge, StatusPill } from './Badges'

interface ChangeCardProps {
  originalText?: string
  saving: boolean
  onReview: (itemId: string) => Promise<void>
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
        <span className="shrink-0 text-xs text-slate-600">Page {page}</span>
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

function Comparison({ summary }: { summary: string }) {
  // Only split the backend's explicit pairs. Preserve free-form summaries verbatim.
  const pairs = summary
    .trim()
    .replace(/\.$/, '')
    .split('; ')
    .map((part) => /^Changed from '([^']+)' to '([^']+)'$/.exec(part))
  if (pairs.some((pair) => !pair)) {
    return <p className="leading-relaxed text-slate-800">{summary}</p>
  }
  return (
    <table className="w-full table-fixed overflow-hidden rounded-lg text-left text-sm">
      <thead className="text-xs font-semibold">
        <tr>
          <th scope="col" className="bg-slate-100 px-4 py-2 text-slate-600">
            Original
          </th>
          <th scope="col" className="bg-teal-100 px-4 py-2 text-teal-900">
            Revised
          </th>
        </tr>
      </thead>
      <tbody>
        {pairs.map(
          (pair, index) =>
            pair && (
              <tr key={index} className="border-t border-white align-top">
                <td className="bg-slate-50 px-4 py-3 text-slate-600">{pair[1]}</td>
                <td className="bg-teal-50 px-4 py-3 font-semibold text-teal-950">{pair[2]}</td>
              </tr>
            ),
        )}
      </tbody>
    </table>
  )
}

export function ChangeCard({ impact, originalText, saving, onReview, checklistById, onOpenItem }: ChangeCardProps) {
  const [error, setError] = useState(false)
  const items = impact.affected_checklist_items.map((action) => checklistById.get(action.item_id))
  const resolved = items.length > 0 && items.every((item) => item && !needsAttention(item))
  const clause = impact.original_clause_ref
  const isAddition = impact.change_type === 'ADDED'
  const isRemoval = impact.change_type === 'DELETED'

  return (
    <article className="workspace rounded-2xl bg-white [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 pt-5 sm:px-6">
        <ChangeBadge type={impact.change_type} />
        <h3 className="text-sm font-semibold text-slate-900">{clauseLabel(clause.clause_id)}</h3>
        {items.length === 1 && items[0] && <StatusPill item={items[0]} />}
      </header>

      <div className="space-y-5 px-5 pt-4 pb-5 sm:px-6">
        {impact.needs_human_review && !resolved && (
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

        {items.length === 1 && items[0] && <h2 className="text-xl font-semibold tracking-tight">{items[0].title}</h2>}
        <Comparison summary={impact.delta_summary} />
        <details>
          <summary className="cursor-pointer text-sm font-medium text-teal-700">Source evidence</summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <Excerpt
              label="Before (Original Tender)"
              page={clause.page_number}
              text={isAddition ? 'Not in the original tender.' : originalText || clause.excerpt}
              tone="before"
            />
            <Excerpt
              label="Corrigendum excerpt"
              page={impact.amendment_ref.page_number}
              text={
                isRemoval && !impact.amendment_ref.excerpt.trim()
                  ? 'Removed by the corrigendum.'
                  : impact.amendment_ref.excerpt
              }
              tone="after"
            />
          </div>
          {impact.amendment_ref.excerpt.endsWith('...') && (
            <p className="mt-2 text-xs text-slate-600">
              Excerpt shortened. Check page {impact.amendment_ref.page_number} of the corrigendum for the full wording.
            </p>
          )}
        </details>
      </div>

      <footer className="rounded-b-xl border-t border-slate-200 bg-slate-50/60 px-5 py-4 sm:px-6">
        <h4 className="text-sm font-semibold text-slate-700">
          Checklist action{impact.affected_checklist_items.length === 1 ? '' : 's'}
        </h4>
        {impact.affected_checklist_items.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No checklist action linked. Check the source documents.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {impact.affected_checklist_items.map((action) => {
              const item = checklistById.get(action.item_id)
              return (
                <li
                  key={action.item_id}
                  className="flex flex-col gap-3 border-slate-200 [&:not(:first-child)]:border-t [&:not(:first-child)]:pt-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    {items.length > 1 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-slate-900">{item?.title ?? 'Checklist item'}</p>
                        {item && <StatusPill item={item} size="sm" />}
                      </div>
                    )}
                    <p className="mt-1 text-sm text-slate-600">{action.action_required}</p>
                  </div>
                  {item && needsAttention(item) && item.audit_trail.length === 1 && (
                    <button
                      disabled={saving}
                      className="primary shrink-0 rounded-lg px-4 py-2.5 text-sm font-semibold"
                      onClick={async () => {
                        setError(false)
                        try {
                          await onReview(item.item_id)
                        } catch {
                          setError(true)
                        }
                      }}
                    >
                      Mark reviewed
                    </button>
                  )}
                  {item && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onOpenItem(action.item_id)}
                      className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg px-2.5 py-1.5 text-sm font-medium text-teal-700 hover:bg-teal-50 sm:self-center"
                    >
                      Checklist
                      <ArrowRight className="size-4" aria-hidden />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            Couldn’t save this review. Try again.
          </p>
        )}
      </footer>
    </article>
  )
}
