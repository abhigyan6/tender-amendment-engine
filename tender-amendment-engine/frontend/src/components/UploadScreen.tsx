import { ArrowRight, CircleAlert, CircleCheck, CirclePlay, LoaderCircle } from 'lucide-react'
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
              <LoaderCircle className="size-5 animate-spin text-teal-600" aria-hidden />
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
    <main className="mx-auto w-full my-auto max-w-4xl px-4 py-9 sm:px-8 sm:py-14">
      <div className="mb-6">
        <h1 className="display-title">Compare tender documents</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-pretty text-slate-600 sm:text-base">
          Upload the original tender and its corrigendum to review changes clause by clause.
        </p>
      </div>

      <section className="workspace rounded-3xl bg-white p-4 sm:p-7">
        <div className="grid gap-5 sm:grid-cols-2 sm:gap-6">
          <FileDrop
            title="Original tender"

            file={tender}
            disabled={busy}
            onChange={setTender}
          />
          <FileDrop
            amendment
            title="Corrigendum"

            file={corrigendum}
            disabled={busy}
            onChange={setCorrigendum}
          />
        </div>

        <div className="mt-5 sm:mt-7">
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
            <button
              type="button"
              disabled={!ready || offline}
              onClick={() => tender && corrigendum && onCompare(tender, corrigendum)}
              className="primary flex min-h-13 w-full items-center justify-center gap-3 rounded-xl text-[15px] font-semibold"
            >
              Compare documents
              <ArrowRight className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </section>
      {!busy && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2 text-sm text-slate-600">
          <span>No PDFs handy?</span>
          <button
            type="button"
            disabled={offline}
            onClick={onTrySample}
            className="inline-flex items-center gap-1.5 rounded-md py-2 font-semibold text-teal-800 hover:underline underline-offset-4 disabled:opacity-50"
          >
            <CirclePlay className="size-4" aria-hidden />
            Try the sample tender
          </button>
        </div>
      )}
    </main>
  )
}
