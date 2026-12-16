import { LoaderCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ApiError, analyzeAmendment, getChecklist, getReport, ingestTender, saveChecklist } from './api'
import { Footer } from './components/Footer'
import { ResultsScreen } from './components/ResultsScreen'
import { TopBar } from './components/TopBar'
import { UploadScreen, type FriendlyError, type Progress } from './components/UploadScreen'
import type { AmendmentImpact, AuditTrailEntry, ChecklistItem, TenderClause } from './types'
import { useApiHealth } from './useApiHealth'

interface Results {
  tenderId: string
  tenderName: string
  corrigendumName: string | null
  clauses: TenderClause[]
  impacts: AmendmentImpact[]
  checklist: ChecklistItem[]
}

interface SavedSession {
  tenderId: string
  corrigendumName: string | null
}

// Remembers the open tender so a page refresh returns to the same results.
const SESSION_KEY = 'tender-amendment-checker:session'

function readSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as SavedSession) : null
  } catch {
    return null
  }
}

function toFriendlyError(stage: Progress, error: unknown): FriendlyError {
  if (error instanceof ApiError && (error.status === 0 || error.status >= 500)) {
    return {
      title: 'Couldn’t reach the checking service.',
      detail: 'Make sure it’s running, then try again.',
    }
  }
  const detail = error instanceof Error ? error.message : undefined
  return stage === 'reading'
    ? { title: 'We couldn’t read the tender PDF.', detail }
    : { title: 'We couldn’t compare the corrigendum.', detail }
}

async function loadSample(name: string): Promise<File> {
  const response = await fetch(`/demo/${name}`)
  if (!response.ok) throw new Error('The sample files are missing.')
  return new File([await response.blob()], name, { type: 'application/pdf' })
}

export default function App() {
  const health = useApiHealth()
  const [results, setResults] = useState<Results | null>(null)
  const [restoring, setRestoring] = useState(() => readSession() !== null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [error, setError] = useState<FriendlyError | null>(null)
  const [restoreFailed, setRestoreFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const runId = useRef(0)

  useEffect(() => {
    const saved = readSession()
    if (!saved) {
      setRestoring(false)
      return
    }
    const controller = new AbortController()
    Promise.all([getReport(saved.tenderId, controller.signal), getChecklist(saved.tenderId, controller.signal)])
      .then(([report, state]) => {
        setResults({
          tenderId: saved.tenderId,
          tenderName: state.filename,
          corrigendumName: saved.corrigendumName,
          clauses: state.clauses,
          impacts: report.impacts,
          checklist: state.checklist,
        })
      })
      .catch(() => {
        if (!controller.signal.aborted) setRestoreFailed(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setRestoring(false)
      })
    return () => controller.abort()
  }, [attempt])

  async function compare(getFiles: () => Promise<[File, File]>) {
    const id = ++runId.current
    setError(null)
    setProgress('reading')
    let stage: Progress = 'reading'
    try {
      const [tenderFile, corrigendumFile] = await getFiles()
      const tender = await ingestTender(tenderFile)
      if (id !== runId.current) return
      stage = 'comparing'
      setProgress('comparing')
      const analysis = await analyzeAmendment(tender.tender_id, corrigendumFile)
      if (id !== runId.current) return
      try {
        localStorage.setItem(
          SESSION_KEY,
          JSON.stringify({ tenderId: tender.tender_id, corrigendumName: analysis.filename } satisfies SavedSession),
        )
      } catch {
        // Storage restrictions should not prevent viewing a successful comparison.
      }
      setResults({
        tenderId: tender.tender_id,
        tenderName: tender.filename,
        corrigendumName: analysis.filename,
        clauses: tender.clauses,
        impacts: analysis.impacts,
        checklist: analysis.updated_checklist,
      })
      window.scrollTo({ top: 0 })
    } catch (err) {
      if (id === runId.current) setError(toFriendlyError(stage, err))
    } finally {
      if (id === runId.current) setProgress(null)
    }
  }

  async function markDone(itemId: string) {
    if (!results) return
    const now = new Date().toISOString()
    const next = results.checklist.map((item) => {
      if (item.item_id !== itemId) return item
      const previous = item.audit_trail.at(-1)
      const clause = results.clauses.find((entry) => entry.clause_id === item.linked_clause_ids[0])
      const signoffEntry: AuditTrailEntry = {
        timestamp: now,
        amendment_id: 'HUMAN-SIGNOFF',
        change_type: 'CLARIFIED',
        previous_status: item.status,
        new_status: 'VERIFIED',
        delta_summary: 'Reviewed and marked verified after addressing corrigendum changes.',
        action_required: previous?.action_required || item.description,
        confidence_score: 1.0,
        needs_human_review: false,
        review_reason: null,
        original_clause_ref: previous?.original_clause_ref ?? {
          clause_id: item.linked_clause_ids[0] ?? 'MANUAL',
          page_number: clause?.page_number ?? 0,
          excerpt: item.description.slice(0, 200),
        },
        amendment_ref: {
          amendment_id: 'HUMAN-SIGNOFF',
          page_number: previous?.amendment_ref.page_number ?? 0,
          excerpt: 'Signed off in Tender Amendment Checker.',
        },
      }
      return {
        ...item,
        status: 'VERIFIED' as const,
        needs_human_review: false,
        audit_trail: [...item.audit_trail, signoffEntry],
      }
    })
    const saved = await saveChecklist(results.tenderId, next)
    setResults((current) =>
      current && current.tenderId === results.tenderId ? { ...current, checklist: saved } : current,
    )
  }

  function reset() {
    runId.current++
    setRestoreFailed(false)
    try {
      localStorage.removeItem(SESSION_KEY)
    } catch {
      // The current tab can still start over without persistent storage.
    }
    setResults(null)
    setProgress(null)
    setError(null)
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar health={health} onReset={results ? reset : undefined} />
      {restoring ? (
        <div className="flex justify-center pt-24 text-slate-400" role="status" aria-label="Loading your results">
          <LoaderCircle className="size-6 animate-spin" aria-hidden />
        </div>
      ) : restoreFailed ? (
        <main className="mx-auto max-w-xl p-8">
          <h1 className="text-xl font-semibold">Couldn’t reopen your comparison</h1>
          <p role="alert" className="my-4 text-slate-600">
            Check the connection and try again, or start a new tender.
          </p>
          <button
            className="rounded-lg bg-teal-700 px-4 py-2 text-white"
            onClick={() => {
              setRestoreFailed(false)
              setRestoring(true)
              setAttempt(attempt + 1)
            }}
          >
            Retry
          </button>
          <button className="ml-4 text-teal-700" onClick={reset}>
            New tender
          </button>
        </main>
      ) : results ? (
        <ResultsScreen
          key={results.tenderId}
          tenderId={results.tenderId}
          clauses={results.clauses}
          tenderName={results.tenderName}
          corrigendumName={results.corrigendumName}
          impacts={results.impacts}
          checklist={results.checklist}
          onMarkDone={markDone}
        />
      ) : (
        <UploadScreen
          progress={progress}
          error={error}
          offline={health === 'offline'}
          onCompare={(tender, corrigendum) => void compare(async () => [tender, corrigendum])}
          onTrySample={() =>
            void compare(() => Promise.all([loadSample('sample_tender.pdf'), loadSample('sample_corrigendum.pdf')]))
          }
        />
      )}
      <Footer />
    </div>
  )
}
