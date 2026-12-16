import { FileCheck2, RotateCcw } from 'lucide-react'
import type { HealthState } from '../useApiHealth'

const HEALTH = {
  checking: { dot: 'bg-slate-300', label: 'Connecting' },
  online: { dot: 'bg-emerald-500', label: 'Online' },
  offline: { dot: 'bg-red-500', label: 'Offline' },
} satisfies Record<HealthState, { dot: string; label: string }>

export function TopBar({ health, onReset }: { health: HealthState; onReset?: () => void }) {
  const { dot, label } = HEALTH[health]
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-teal-800 shadow-sm text-white">
          <FileCheck2 className="size-5" aria-hidden />
        </span>
        <span className="text-sm leading-tight sm:text-base font-semibold tracking-tight text-slate-900">
          Tender Amendment Checker
        </span>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <span
            className="inline-flex items-center gap-2 py-1 text-xs font-medium text-slate-600"
            title={health === 'offline' ? 'The checking service is not reachable' : undefined}
          >
            <span className={`size-2 rounded-full ring-4 ring-slate-100 ${dot}`} aria-hidden />
            <span className="max-sm:sr-only">{label}</span>
          </span>
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="size-4" aria-hidden />
              <span className="hidden sm:inline">New Tender</span>
              <span className="sm:hidden">New</span>
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
