import { ArrowRight, CircleAlert, CircleCheck, FlaskConical, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { FileDrop } from './FileDrop'

export type Progress = 'reading' | 'comparing'
export interface FriendlyError {
  title: string
  detail?: string
}

interface UploadScreenProps {
  progress: Progress | null
  error: FriendlyError | null
  offline: boolean
  onCompare: (tender: File, corrigendum: File) => void
  onTrySample: () => void
}

const STEPS: { key: Progress; label: string }[] = [
  { key: 'reading', label: 'Reading the tender' },
  { key: 'comparing', label: 'Comparing the corrigendum' },
]

function ProgressPanel({ progress }: { progress: Progress }) {
  const current = STEPS.findIndex((s) => s.key === progress)
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      {STEPS.map((step, index) => {
        const done = index < current
        const active = index === current
        return (
          <div key={step.key} className="flex items-center gap-3 text-sm">
            {done ? (
              <CircleCheck className="size-5 text-emerald-600" aria-hidden />
            ) : active ? (
              <LoaderCircle className="size-5 animate-spin text-blue-600" aria-hidden />
            ) : (
              <span className="size-5 rounded-full border-2 border-slate-200" aria-hidden />
            )}
            <span className={active ? 'font-medium text-slate-900' : done ? 'text-slate-600' : 'text-slate-400'}>
              {step.label}
            </span>
          </div>
        )
      })}
      <p className="pt-1 text-xs text-slate-500">This usually takes under a minute. Please keep this page open.</p>
    </div>
  )
}

export function UploadScreen({ progress, error, offline, onCompare, onTrySample }: UploadScreenProps) {
  const [tender, setTender] = useState<File | null>(null)
  const [corrigendum, setCorrigendum] = useState<File | null>(null)
  const busy = progress !== null
  const ready = tender !== null && corrigendum !== null

  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-10 pb-16 sm:pt-16">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-balance text-slate-900 sm:text-3xl">
          See what a corrigendum changed
        </h1>
        <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-pretty text-slate-600">
          Upload the original tender and its corrigendum. We’ll list every change and the checklist items you need to
          re-check.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
        <div className="space-y-6 p-5 sm:p-7">
          <FileDrop
            step={1}
            title="Upload the base tender"
            hint="The original tender document (PDF)"
            file={tender}
            disabled={busy}
            onChange={setTender}
          />
          <FileDrop
            step={2}
            title="Upload the corrigendum"
            hint="The amendment or corrigendum (PDF)"
            file={corrigendum}
            disabled={busy}
            onChange={setCorrigendum}
          />
        </div>

        <div className="border-t border-slate-200 p-5 sm:p-7">
          {error && !busy && (
            <div role="alert" className="mb-5 flex gap-3 rounded-lg border border-red-200 bg-red-50 p-3.5">
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-600" aria-hidden />
              <div className="min-w-0 text-sm">
                <p className="font-medium text-red-800">{error.title}</p>
                {error.detail && <p className="mt-0.5 break-words text-red-700">{error.detail}</p>}
              </div>
            </div>
          )}

          {offline && !busy && !error && (
            <p className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
              The checking service isn’t reachable right now. Comparisons will work once it’s back online.
            </p>
          )}

          {busy ? (
            <ProgressPanel progress={progress} />
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                disabled={!ready}
                onClick={() => tender && corrigendum && onCompare(tender, corrigendum)}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-[15px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
              >
                Compare &amp; Find Changes
                <ArrowRight className="size-4" aria-hidden />
              </button>
              {!ready && (
                <p className="text-center text-xs text-slate-500">Add both PDFs to start the comparison.</p>
              )}

              <div className="flex items-center gap-3 py-1 text-xs text-slate-400" aria-hidden>
                <span className="h-px flex-1 bg-slate-200" />
                or
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                onClick={onTrySample}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-[15px] font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <FlaskConical className="size-4 text-blue-600" aria-hidden />
                Try with Sample RRECL Tender
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}
