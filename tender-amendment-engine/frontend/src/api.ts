import type {
  AmendmentAnalysisResponse,
  ChecklistItem,
  ChecklistStateResponse,
  ExecutiveReportResponse,
  TenderIngestResponse,
} from './types'

const BASE = '/api'

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function readDetail(body: unknown): string | null {
  if (!body || typeof body !== 'object' || !('detail' in body)) return null
  const { detail } = body as { detail: unknown }
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((d) => (d && typeof d === 'object' && 'msg' in d ? String(d.msg) : ''))
      .filter(Boolean)
      .join('; ')
  }
  return null
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, init)
  } catch {
    throw new ApiError('The checking service could not be reached.', 0)
  }

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)
    const detail = readDetail(body)
    // The dev proxy answers with an empty 5xx when the backend is down.
    throw new ApiError(
      detail ?? (response.status >= 500 ? 'The checking service is not responding.' : `Request failed (${response.status}).`),
      response.status,
    )
  }

  return (await response.json()) as T
}

function pdfForm(file: File): FormData {
  const form = new FormData()
  form.append('file', file, file.name)
  return form
}

export async function checkHealth(signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(`${BASE}/health`, { signal, cache: 'no-store' })
    if (!response.ok) return false
    const body = (await response.json()) as { status?: string }
    return body.status === 'ok'
  } catch {
    return false
  }
}

export function ingestTender(file: File): Promise<TenderIngestResponse> {
  return request('/tender/ingest', { method: 'POST', body: pdfForm(file) })
}

export function analyzeAmendment(tenderId: string, file: File): Promise<AmendmentAnalysisResponse> {
  return request(`/amendment/analyze/${encodeURIComponent(tenderId)}?use_dense_model=true`, {
    method: 'POST',
    body: pdfForm(file),
  })
}

export function getChecklist(tenderId: string, signal?: AbortSignal): Promise<ChecklistStateResponse> {
  return request(`/checklist/${encodeURIComponent(tenderId)}`, { signal })
}

export function saveChecklist(tenderId: string, items: ChecklistItem[]): Promise<ChecklistItem[]> {
  return request(`/checklist/${encodeURIComponent(tenderId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(items),
  })
}

export function getReport(tenderId: string, signal?: AbortSignal): Promise<ExecutiveReportResponse> {
  return request(`/report/${encodeURIComponent(tenderId)}`, { signal })
}
