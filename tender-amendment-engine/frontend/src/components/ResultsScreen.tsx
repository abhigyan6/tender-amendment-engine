import { CircleCheck, FileText } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { AmendmentImpact, ChecklistItem, TenderClause } from '../types'
import { isReviewed, needsAttention } from '../lib/display'
import { ChangeCard } from './ChangeCard'
import { ChecklistView, type FocusRequest } from './ChecklistView'

type View = 'changes' | 'checklist'

interface ResultsScreenProps {
  tenderId: string
  clauses: TenderClause[]
  tenderName: string
  corrigendumName: string | null
  impacts: AmendmentImpact[]
  checklist: ChecklistItem[]
  onMarkDone: (itemId: string) => Promise<void>
}

export function ResultsScreen({
  tenderId,
  clauses,
  tenderName,
  corrigendumName,
  impacts,
  checklist,
  onMarkDone,
}: ResultsScreenProps) {
  const [view, setView] = useState<View>(() => {
    try {
      return sessionStorage.getItem('checklist-tender') === tenderId ? 'checklist' : 'changes'
    } catch {
      return 'changes'
    }
  })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [focus, setFocus] = useState<FocusRequest | null>(null)

  const checklistById = useMemo(() => new Map(checklist.map((item) => [item.item_id, item])), [checklist])
  const reviewCount = checklist.filter(needsAttention).length
  const reviewedCount = checklist.filter(isReviewed).length
  const clauseText = useMemo(() => new Map(clauses.map((c) => [c.clause_id, c.text])), [clauses])

  function selectView(next: View) {
    setView(next)
    setFocus(null)
    setMessage('')
    try {
      sessionStorage.setItem('checklist-tender', next === 'checklist' ? tenderId : '')
    } catch {
      // View switching also works when storage is unavailable.
    }
  }

  async function review(itemId: string) {
    setMessage('')
    setSaving(true)
    try {
      await onMarkDone(itemId)
      setMessage(`Review saved · ${checklistById.get(itemId)?.title ?? 'Checklist item'}`)
    } finally {
      setSaving(false)
    }
  }

  function openItem(itemId: string) {
    selectView('checklist')
    setFocus({ itemId, nonce: Date.now() })
  }

  const tabs: { key: View; label: string; count: number }[] = [
    { key: 'changes', label: 'Changes', count: impacts.length },
    { key: 'checklist', label: 'Checklist', count: reviewCount },
  ]

  return (
    <main className="mx-auto w-full max-w-4xl px-4 pt-8 pb-16 sm:px-6 sm:pt-10">
      <div className="mb-6">
        <h1 className="display-title">Comparison results</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <FileText className="size-4 shrink-0 text-slate-400" aria-hidden />
            <span className="truncate">{tenderName}</span>
          </span>
          {corrigendumName && (
            <>
              <span className="text-slate-400">compared with</span>
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <FileText className="size-4 shrink-0 text-slate-400" aria-hidden />
                <span className="truncate">{corrigendumName}</span>
              </span>
            </>
          )}
        </p>
      </div>

      <div className="sticky top-16 z-10 mb-4 flex flex-wrap items-center justify-between gap-2 bg-slate-50/95 py-2 backdrop-blur">
        <div
          className="inline-flex gap-1 rounded-xl border border-slate-200 bg-white p-1"
          role="group"
          aria-label="Results view"
        >
          {tabs.map(({ key, label, count }) => (
            <button
              key={key}
              disabled={saving}
              aria-pressed={view === key}
              onClick={() => selectView(key)}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 aria-pressed:bg-teal-800 aria-pressed:text-white"
            >
              {label} <span className="ml-1 tabular-nums">{count}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          {reviewedCount + reviewCount > 0 && (
            <progress
              className="h-2 w-24 accent-emerald-600"
              aria-label="Checklist review progress"
              value={reviewedCount}
              max={reviewedCount + reviewCount}
            />
          )}
          {reviewedCount + reviewCount > 0
            ? `${reviewedCount} of ${reviewedCount + reviewCount} actions reviewed`
            : 'No checklist actions due'}
        </div>
      </div>
      <p role="status" className="mb-3 text-sm font-medium text-emerald-800 empty:hidden">
        {message}
      </p>

      {view === 'changes' ? (
        impacts.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
            <CircleCheck className="size-8 text-emerald-600" aria-hidden />
            <p className="mt-3 font-semibold text-slate-900">No changes found</p>
            <p className="mt-1 text-sm text-slate-600">The corrigendum doesn’t appear to change any tender clauses.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {impacts.map((impact, index) => (
              <ChangeCard
                key={`${impact.amendment_ref.amendment_id}-${index}`}
                impact={impact}
                originalText={clauseText.get(impact.original_clause_ref.clause_id)}
                saving={saving}
                onReview={review}
                checklistById={checklistById}
                onOpenItem={openItem}
              />
            ))}
          </div>
        )
      ) : (
        <ChecklistView items={checklist} focus={focus} onMarkDone={review} />
      )}
    </main>
  )
}
