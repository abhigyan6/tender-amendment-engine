import type {
  AmendmentAnalysisResponse,
  ChecklistItem,
  ChecklistStateResponse,
  ExecutiveReportResponse,
  SavedTenderEntry,
  TenderIngestResponse,
} from "../types";

const API_BASE = "/api";
const REGISTRY_STORAGE_KEY = "tae.tenderRegistry.v1";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed with HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { detail?: string };
      if (data?.detail) {
        detail = data.detail;
      }
    } catch {
      const text = await res.text();
      if (text) detail = text;
    }
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as T;
}

export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/health`);
    if (!res.ok) return false;
    const data = (await res.json()) as { status?: string };
    return data.status === "ok";
  } catch {
    return false;
  }
}

export async function ingestTenderPdf(
  file: File,
  tenderId?: string,
): Promise<TenderIngestResponse> {
  const form = new FormData();
  form.append("file", file);
  const query = tenderId?.trim()
    ? `?tender_id=${encodeURIComponent(tenderId.trim())}`
    : "";
  const res = await fetch(`${API_BASE}/tender/ingest${query}`, {
    method: "POST",
    body: form,
  });
  return parseResponse<TenderIngestResponse>(res);
}

export async function analyzeAmendmentPdf(
  tenderId: string,
  file: File,
  useDenseModel: boolean,
): Promise<AmendmentAnalysisResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(
    `${API_BASE}/amendment/analyze/${encodeURIComponent(tenderId)}?use_dense_model=${useDenseModel}`,
    {
      method: "POST",
      body: form,
    },
  );
  return parseResponse<AmendmentAnalysisResponse>(res);
}

export async function getChecklistState(
  tenderId: string,
): Promise<ChecklistStateResponse> {
  const res = await fetch(
    `${API_BASE}/checklist/${encodeURIComponent(tenderId)}`,
  );
  return parseResponse<ChecklistStateResponse>(res);
}

export async function saveChecklistItems(
  tenderId: string,
  items: ChecklistItem[],
): Promise<ChecklistItem[]> {
  const res = await fetch(
    `${API_BASE}/checklist/${encodeURIComponent(tenderId)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(items),
    },
  );
  return parseResponse<ChecklistItem[]>(res);
}

export async function getExecutiveReport(
  tenderId: string,
): Promise<ExecutiveReportResponse> {
  const res = await fetch(
    `${API_BASE}/report/${encodeURIComponent(tenderId)}`,
  );
  return parseResponse<ExecutiveReportResponse>(res);
}

export async function fetchDemoPdfFile(
  filename: "sample_tender.pdf" | "sample_corrigendum.pdf",
): Promise<File> {
  const res = await fetch(`/demo/${filename}`);
  if (!res.ok) {
    throw new Error(`Could not load demo asset /demo/${filename}`);
  }
  const blob = await res.blob();
  return new File([blob], filename, { type: "application/pdf" });
}

export function loadTenderRegistry(): SavedTenderEntry[] {
  try {
    const raw = localStorage.getItem(REGISTRY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SavedTenderEntry =>
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as SavedTenderEntry).tender_id === "string" &&
        typeof (entry as SavedTenderEntry).filename === "string",
    );
  } catch {
    return [];
  }
}

export function upsertTenderRegistry(entry: SavedTenderEntry): SavedTenderEntry[] {
  const existing = loadTenderRegistry().filter(
    (item) => item.tender_id !== entry.tender_id,
  );
  const next = [entry, ...existing].slice(0, 15);
  try {
    localStorage.setItem(REGISTRY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeFromTenderRegistry(tenderId: string): SavedTenderEntry[] {
  const next = loadTenderRegistry().filter(
    (item) => item.tender_id !== tenderId,
  );
  try {
    localStorage.setItem(REGISTRY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
