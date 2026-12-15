import { FileText, UploadCloud, X } from 'lucide-react'
import { useId, useState, type DragEvent } from 'react'
import { formatBytes } from '../lib/display'

interface FileDropProps {
  step: number
  title: string
  hint: string
  file: File | null
  disabled?: boolean
  onChange: (file: File | null) => void
}

function isPdf(file: File) {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

export function FileDrop({ step, title, hint, file, disabled, onChange }: FileDropProps) {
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
    <div>
      <div className="mb-2.5 flex items-center gap-2.5">
        <span
          className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
            file ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {step}
        </span>
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      </div>

      <input
        id={inputId}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          accept(event.target.files?.[0])
          event.target.value = ''
        }}
      />

      {file ? (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <FileText className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{file.name}</p>
            <p className="text-xs text-slate-500">{formatBytes(file.size)}</p>
          </div>
          <label
            htmlFor={inputId}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 ${
              disabled ? 'pointer-events-none opacity-50' : 'cursor-pointer'
            }`}
          >
            Replace
          </label>
          <button
            type="button"
            onClick={() => onChange(null)}
            disabled={disabled}
            aria-label={`Remove ${file.name}`}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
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
          className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors ${
            dragging ? 'border-blue-500 bg-blue-50/60' : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50'
          } ${disabled ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}
        >
          <UploadCloud className={`size-6 ${dragging ? 'text-blue-600' : 'text-slate-400'}`} aria-hidden />
          <span className="text-sm text-slate-700">
            <span className="font-semibold text-blue-700">Choose a PDF</span> or drag it here
          </span>
          <span className="text-xs text-slate-500">{hint}</span>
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
