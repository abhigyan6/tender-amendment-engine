import { Check, FileText, PenLine, X } from 'lucide-react'
import { useId, useState, type DragEvent } from 'react'
import { formatBytes } from '../lib/display'

interface FileDropProps {
  amendment?: boolean
  title: string
  file: File | null
  disabled?: boolean
  onChange: (file: File | null) => void
}

function isPdf(file: File) {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

export function FileDrop({ amendment, title, file, disabled, onChange }: FileDropProps) {
  const inputId = useId()
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function accept(candidate: File | undefined) {
    if (!candidate) return
    if (!isPdf(candidate)) {
      setError('Please choose a PDF file.')
      return
    }
    setError(null)
    onChange(candidate)
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setDragging(false)
    if (!disabled) accept(event.dataTransfer.files[0])
  }

  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        {file ? (
          <span className="flex items-center gap-1 text-xs font-medium text-teal-800">
            <Check className="size-4" aria-hidden /> Added
          </span>
        ) : (
          <span className="text-xs font-medium text-slate-500">PDF</span>
        )}
      </div>

      <input
        id={inputId}
        type="file"
        accept="application/pdf,.pdf"
        className="peer sr-only"
        aria-label={file ? `Replace ${title}` : `Upload ${title}`}
        disabled={disabled}
        onChange={(event) => {
          accept(event.target.files?.[0])
          event.target.value = ''
        }}
      />

      {file ? (
        <div className="drop-area relative flex flex-col items-center justify-center gap-2 rounded-2xl border border-teal-200 bg-teal-50/50 px-6 text-center peer-focus-visible:ring-2 peer-focus-visible:ring-teal-700">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
            <FileText className="size-5" aria-hidden />
          </span>
          <div className="w-full min-w-0">
            <p className="truncate text-sm font-medium text-slate-900">{file.name}</p>
            <p className="text-xs text-slate-500">{formatBytes(file.size)}</p>
          </div>
          <label
            htmlFor={inputId}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-50 ${
              disabled ? 'pointer-events-none opacity-50' : 'cursor-pointer'
            }`}
          >
            Replace
          </label>
          <button
            type="button"
            onClick={() => {
              setError(null)
              onChange(null)
            }}
            disabled={disabled}
            aria-label={`Remove ${file.name}`}
            className="absolute top-2 right-2 rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          onDragOver={(event) => {
            event.preventDefault()
            if (!disabled) setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`drop-area group flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-3 text-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-teal-700 ${
            dragging
              ? 'border-teal-700 bg-teal-50'
              : 'border-slate-300 bg-slate-50 hover:border-teal-600 hover:bg-teal-50/60'
          } ${disabled ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}
        >
          <span className={`paper ${amendment ? 'amended' : ''}`} aria-hidden>
            <span className="paper-lines" />
            {amendment && <PenLine className="absolute -right-3 bottom-0 size-6 fill-white text-teal-800" />}
          </span>
          <span className="text-sm text-slate-600">
            <span className="font-semibold text-teal-800 underline decoration-teal-700/30 underline-offset-4">
              Choose a PDF
            </span>{' '}
            or drop it here
          </span>
        </label>
      )}

      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}
