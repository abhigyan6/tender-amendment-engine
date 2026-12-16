import { Check, ChevronDown, CircleAlert, LoaderCircle, PartyPopper } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ChecklistItem } from '../types'
import {
  CHANGE_LABEL,
  STATUS_LABEL,
  clauseLabel,
  formatTimestamp,
  isReviewed,
  needsAttention,
  requiredAction,
  sortChecklist,
} from '../lib/display'
import { StatusPill } from './Badges'

export interface FocusRequest {
  itemId: string
  nonce: number
}

interface ChecklistViewProps {
  items: ChecklistItem[]
  focus: FocusRequest | null
  onMarkDone: (itemId: string) => Promise<void>
}

function History({ item }: { item: ChecklistItem }) {
  if (item.audit_trail.length === 0) {
    return <p className="text-sm text-slate-500">No changes have affected this item yet.</p>
  }
  return (
    <ol className="space-y-4">
      {[...item.audit_trail].reverse().map((entry, index) => (
        <li key={`${entry.timestamp}-${entry.amendment_id}-${index}`} className="relative pl-5">
          <span className="absolute top-1.5 left-0 size-2 rounded-full bg-slate-300" aria-hidden />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <time dateTime={entry.timestamp}>{formatTimestamp(entry.timestamp)}</time>
            <span aria-hidden>·</span>
            <span>
              {entry.amendment_id === 'HUMAN-SIGNOFF'
                ? 'Human sign-off'
                : `${CHANGE_LABEL[entry.change_type]} in corrigendum, ${clauseLabel(entry.original_clause_ref.clause_id).toLowerCase()}`}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-900">{entry.delta_summary}</p>
          <p className="mt-1 text-sm text-slate-600">
            <span className="font-medium text-slate-700">Action:</span> {entry.action_required}
          </p>
          {entry.previous_status !== entry.new_status && (
            <p className="mt-1 text-xs text-slate-500">
              Status changed from {STATUS_LABEL[entry.previous_status]} to {STATUS_LABEL[entry.new_status]}
            </p>
          )}
          {entry.needs_human_review && entry.review_reason && (
            <p className="mt-1.5 text-xs text-amber-800">Review note: {entry.review_reason}</p>
          )}
        </li>
      ))}
    </ol>
  )
}

interface RowProps {
  item: ChecklistItem
  expanded: boolean
  flash: boolean
  saving: boolean
  savingAny: boolean
  error: string | null
  onToggle: () => void
  onMarkDone: () => void
}

function ChecklistRow({ item, expanded, flash, saving, savingAny, error, onToggle, onMarkDone }: RowProps) {
  const panelId = `history-${item.item_id}`
  const urgent = needsAttention(item)
  return (
    <li
      id={`checklist-${item.item_id}`}
      className={`scroll-mt-44 rounded-2xl border bg-white shadow-sm ${urgent ? 'border-slate-200' : 'border-slate-200/80'} ${
        flash ? 'focus-flash' : ''
      }`}
    >
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4 sm:p-5">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={panelId}
          className="group flex min-w-0 flex-1 gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600"
        >
          <ChevronDown
            className={`mt-0.5 size-5 shrink-0 text-slate-400 transition-transform group-hover:text-slate-600 ${
              expanded ? '' : '-rotate-90'
            }`}
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill item={item} />
              {item.linked_clause_ids.length > 0 && (
                <span className="text-xs text-slate-500">{item.linked_clause_ids.map(clauseLabel).join(', ')}</span>
              )}
            </div>
            <h3 className={`mt-2 text-[15px] font-semibold ${urgent ? 'text-slate-900' : 'text-slate-700'}`}>
              {item.title}
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              <span className="font-medium text-slate-700">
                {urgent ? 'Required action' : isReviewed(item) ? 'Reviewed action' : 'Requirement'} ·
              </span>{' '}
              {requiredAction(item)}
            </p>
          </div>
        </button>

        {urgent && (
          <div className="flex flex-col items-stretch gap-1.5 pl-8 sm:items-end sm:pl-0">
            <button
              type="button"
              onClick={onMarkDone}
              disabled={savingAny}
              className="inline-flex items-center justify-center gap-1.5 primary rounded-lg px-4 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-60"
            >
              {saving ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              ) : (
                <Check className="size-4" aria-hidden />
              )}
              {saving ? 'Saving…' : 'Mark reviewed'}
            </button>
            {error && (
              <p role="alert" className="text-xs text-red-600">
                {error}
              </p>
            )}
          </div>
        )}
      </div>

      {expanded && (
        <div id={panelId} className="rounded-b-xl border-t border-slate-200 bg-slate-50/60 px-4 py-4 sm:px-5 sm:pl-13">
          <h4 className="mb-3 text-sm font-semibold text-slate-700">Change history</h4>
          <History item={item} />
        </div>
      )}
    </li>
  )
}

export function ChecklistView({ items, focus, onMarkDone }: ChecklistViewProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [flashId, setFlashId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const lastFocus = useRef<number | null>(null)

  const sorted = sortChecklist(items)
  const urgent = sorted.filter(needsAttention)
  const reviewed = sorted.filter(isReviewed)
  const unaffected = sorted.filter((item) => !needsAttention(item) && !isReviewed(item))

  useEffect(() => {
    if (!focus || lastFocus.current === focus.nonce) return
    lastFocus.current = focus.nonce
    setExpanded((prev) => new Set(prev).add(focus.itemId))
    setFlashId(focus.itemId)
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => {
      const row = document.getElementById(`checklist-${focus.itemId}`)
      row?.querySelector('button')?.focus({ preventScroll: true })
      row?.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' })
    })
    const timer = window.setTimeout(() => setFlashId(null), 2600)
    return () => window.clearTimeout(timer)
  }, [focus])

  function toggle(itemId: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(itemId)) next.delete(itemId)
      else next.add(itemId)
      return next
    })
  }

  async function markDone(itemId: string) {
    setSavingId(itemId)
    setErrors(({ [itemId]: _cleared, ...rest }) => rest)
    try {
      await onMarkDone(itemId)
    } catch (error) {
      setErrors((prev) => ({
        ...prev,
        [itemId]: error instanceof Error ? `Couldn’t save: ${error.message}` : 'Couldn’t save. Please try again.',
      }))
    } finally {
      setSavingId(null)
    }
  }

  const renderRow = (item: ChecklistItem) => (
    <ChecklistRow
      key={item.item_id}
      item={item}
      expanded={expanded.has(item.item_id)}
      flash={flashId === item.item_id}
      saving={savingId === item.item_id}
      savingAny={savingId !== null}
      error={errors[item.item_id] ?? null}
      onToggle={() => toggle(item.item_id)}
      onMarkDone={() => void markDone(item.item_id)}
    />
  )

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
        This tender has no checklist items.
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex items-center gap-2">
          <CircleAlert className="size-4 text-amber-600" aria-hidden />
          <h2 className="text-base font-semibold tracking-tight text-slate-900">Needs your review</h2>
          <span className="text-sm text-slate-500">{urgent.length}</span>
        </div>
        {urgent.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-800">
            <PartyPopper className="size-5 shrink-0 text-emerald-600" aria-hidden />
            No pending checklist actions.
          </div>
        ) : (
          <ul className="space-y-3">{urgent.map(renderRow)}</ul>
        )}
      </section>

      {[
        { title: 'Reviewed', rows: reviewed },
        { title: 'No review requested', rows: unaffected },
      ].map(
        ({ title, rows }) =>
          rows.length > 0 && (
            <section key={title}>
              <div className="mb-3 flex items-center gap-2">
                {rows === reviewed && <Check className="size-4 text-emerald-600" aria-hidden />}
                <h2 className="text-base font-semibold tracking-tight text-slate-900">{title}</h2>
                <span className="text-sm text-slate-500">{rows.length}</span>
              </div>
              <ul className="space-y-3">{rows.map(renderRow)}</ul>
            </section>
          ),
      )}
    </div>
  )
}
