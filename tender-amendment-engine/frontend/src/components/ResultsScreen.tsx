import { CircleCheck, FileText } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { AmendmentImpact, ChecklistItem } from '../types'
import { needsAttention } from '../lib/display'
import { ChangeCard } from './ChangeCard'
import { ChecklistView, type FocusRequest } from './ChecklistView'

type View = 'changes' | 'checklist'

interface ResultsScreenProps {
  tenderName: string
  corrigendumName: string | null
  impacts: AmendmentImpact[]
  checklist: ChecklistItem[]
  onMarkDone: (itemId: string) => Promise<void>
}

function Stat({ value, label, tone }: { value: number; label: string; tone: 'neutral' | 'amber' | 'green' }) {
  const color = tone === 'amber' && value > 0 ? 'text-amber-600' : tone === 'green' ? 'text-emerald-600' : 'text-slate-900'
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <p className={`text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl ${color}`}>{value}</p>
      <p className="mt-1 text-xs leading-snug font-medium text-slate-600 sm:text-sm">{label}</p>
    </div>
  )
}

export function ResultsScreen({ tenderName, corrigendumName, impacts, checklist, onMarkDone }: ResultsScreenProps) {
  const [view, setView] = useState<View>('changes')
  const [focus, setFocus] = useState<FocusRequest | null>(null)

  const checklistById = useMemo(() => new Map(checklist.map((item) => [item.item_id, item])), [checklist])
  const reviewCount = checklist.filter(needsAttention).length
  const readyCount = checklist.length - reviewCount

  function openItem(itemId: string) {
    setView('checklist')
    setFocus({ itemId, nonce: Date.now() })
  }

  const tabs: { key: View; label: string; count: number }[] = [
    { key: 'changes', label: 'What Changed', count: impacts.length },
    { key: 'checklist', label: 'Checklist To-Do', count: reviewCount },
  ]

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pt-8 pb-16 sm:px-6 sm:pt-10">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Comparison results</h1>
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

      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <Stat value={impacts.length} label="Changes Found" tone="neutral" />
        <Stat value={reviewCount} label="Items Needing Review" tone="amber" />
        <Stat value={readyCount} label="Checklist Items Ready" tone="green" />
      </div>

      <div className="sticky top-14 z-10 -mx-4 mt-8 mb-5 bg-[#F8FAFC]/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="grid grid-cols-2 rounded-lg bg-slate-200/70 p-1 sm:inline-grid sm:w-auto" role="group" aria-label="Results view">
          {tabs.map((tab) => {
            const active = view === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                onClick={() => setView(tab.key)}
                className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors sm:px-4 ${
                  active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
                <span
                  className={`rounded-full px-1.5 text-xs tabular-nums ${
                    active ? 'bg-slate-100 text-slate-700' : 'bg-slate-300/60 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {view === 'changes' ? (
        impacts.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
            <CircleCheck className="size-8 text-emerald-600" aria-hidden />
            <p className="mt-3 font-semibold text-slate-900">No changes found</p>
            <p className="mt-1 text-sm text-slate-600">The corrigendum doesn’t appear to change any tender clauses.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {impacts.map((impact, index) => (
              <ChangeCard
                key={`${impact.amendment_ref.amendment_id}-${index}`}
                impact={impact}
                checklistById={checklistById}
                onOpenItem={openItem}
              />
            ))}
          </div>
        )
      ) : (
        <ChecklistView items={checklist} focus={focus} onMarkDone={onMarkDone} />
      )}
    </main>
  )
}
