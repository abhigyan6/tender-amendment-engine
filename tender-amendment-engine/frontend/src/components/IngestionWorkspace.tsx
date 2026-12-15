import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowRight,
  Cpu,
  FilePlus2,
  FileText,
  FolderOpen,
  Play,
  Upload,
} from "lucide-react";

interface IngestionWorkspaceProps {
  activeTenderId: string | null;
  activeFilename: string | null;
  isBusy: boolean;
  busyLabel: string;
  onIngestTender: (file: File, customTenderId?: string) => Promise<void>;
  onAnalyzeAmendment: (file: File, useDenseModel: boolean) => Promise<void>;
  onLoadExistingTender: (tenderId: string) => Promise<void>;
  onRunOneClickDemo: (useDenseModel: boolean) => Promise<void>;
}

export function IngestionWorkspace({
  activeTenderId,
  activeFilename,
  isBusy,
  busyLabel,
  onIngestTender,
  onAnalyzeAmendment,
  onLoadExistingTender,
  onRunOneClickDemo,
}: IngestionWorkspaceProps) {
  const [tenderFile, setTenderFile] = useState<File | null>(null);
  const [customTenderId, setCustomTenderId] = useState("");
  const [amendmentFile, setAmendmentFile] = useState<File | null>(null);
  const [useDenseModel, setUseDenseModel] = useState(true);
  const [lookupId, setLookupId] = useState("");

  const handleTenderSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!tenderFile || isBusy) return;
    await onIngestTender(tenderFile, customTenderId.trim() || undefined);
    setTenderFile(null);
    setCustomTenderId("");
  };

  const handleAmendmentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!amendmentFile || !activeTenderId || isBusy) return;
    await onAnalyzeAmendment(amendmentFile, useDenseModel);
    setAmendmentFile(null);
  };

  const handleLookupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!lookupId.trim() || isBusy) return;
    await onLoadExistingTender(lookupId.trim());
    setLookupId("");
  };

  const onSelectTenderFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setTenderFile(file);
  };

  const onSelectAmendmentFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setAmendmentFile(file);
  };

  return (
    <section aria-label="Document ingestion and analysis" className="space-y-4">
      {/* Quick Demo + Existing Lookup Banner */}
      <div className="panel-frame brutal-shadow-sm flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h2 className="text-base font-bold tracking-tight text-[#141413]">
            Ingest Base Tender &amp; Run Corrigendum Impact Detection
          </h2>
          <p className="text-[13px] text-[#4a4945]">
            Upload a base RFP/Tender PDF to extract clauses and initialize a verified bid checklist,
            then analyze corrigendum PDFs to trace deltas and flag checklist items for re-review.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRunOneClickDemo(useDenseModel)}
            className="btn-industrial-primary inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold tracking-wide uppercase"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {isBusy ? busyLabel : "Run RRECL Demo PDFs"}
          </button>
        </div>
      </div>

      {/* Main 2-step operational grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Step A: Base Tender Ingestion */}
        <form onSubmit={handleTenderSubmit} className="panel-frame flex flex-col justify-between p-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#cfccc2] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center border border-[#141413] bg-[#eae8e0] font-mono-tech text-xs font-bold">
                  1
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#141413]">
                    Base Tender Ingestion
                  </h3>
                  <p className="font-mono-tech text-[11px] text-[#6c6a64]">
                    POST /tender/ingest
                  </p>
                </div>
              </div>
              <FileText className="h-4 w-4 text-[#4a4945]" aria-hidden="true" />
            </div>

            <div>
              <label
                htmlFor="tender-pdf-input"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#141413]"
              >
                Tender Document (PDF)
              </label>
              <label
                htmlFor="tender-pdf-input"
                className="flex cursor-pointer items-center justify-between gap-3 border border-dashed border-[#141413] bg-[#f9f8f5] px-3.5 py-3 hover:bg-[#eae8e0]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Upload className="h-4 w-4 shrink-0 text-[#14366b]" aria-hidden="true" />
                  <span className="truncate text-xs font-medium text-[#141413]">
                    {tenderFile ? tenderFile.name : "Choose base tender .pdf file…"}
                  </span>
                </div>
                {tenderFile ? (
                  <span className="font-mono-tech text-[11px] text-[#4a4945] shrink-0">
                    {(tenderFile.size / 1024).toFixed(1)} KB
                  </span>
                ) : (
                  <span className="border border-[#141413] bg-white px-2 py-0.5 font-mono-tech text-[11px]">
                    BROWSE
                  </span>
                )}
              </label>
              <input
                id="tender-pdf-input"
                type="file"
                accept="application/pdf,.pdf"
                onChange={onSelectTenderFile}
                className="sr-only"
              />
            </div>

            <div>
              <label
                htmlFor="custom-tender-id"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#141413]"
              >
                Custom Tender ID <span className="font-normal text-[#6c6a64]">(optional)</span>
              </label>
              <input
                id="custom-tender-id"
                type="text"
                value={customTenderId}
                onChange={(e) => setCustomTenderId(e.target.value)}
                placeholder="e.g. rrecl-bess-2026-014"
                className="w-full border border-[#141413] bg-white px-3 py-2 font-mono-tech text-xs text-[#141413] placeholder:text-[#6c6a64]"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-[#cfccc2] pt-4">
            <span className="text-xs text-[#4a4945]">
              Extracts clauses &amp; sets baseline checklist to VERIFIED.
            </span>
            <button
              type="submit"
              disabled={!tenderFile || isBusy}
              className="btn-industrial-primary inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold uppercase tracking-wide"
            >
              <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
              Ingest Tender
            </button>
          </div>
        </form>

        {/* Step B: Corrigendum Analysis */}
        <form onSubmit={handleAmendmentSubmit} className="panel-frame flex flex-col justify-between p-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#cfccc2] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center border border-[#141413] bg-[#eae8e0] font-mono-tech text-xs font-bold">
                  2
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#141413]">
                    Analyze Corrigendum / Addendum
                  </h3>
                  <p className="font-mono-tech text-[11px] text-[#6c6a64]">
                    POST /amendment/analyze/&#123;tender_id&#125;
                  </p>
                </div>
              </div>
              <Cpu className="h-4 w-4 text-[#4a4945]" aria-hidden="true" />
            </div>

            <div className="border border-[#cfccc2] bg-[#f9f8f5] px-3 py-2 text-xs">
              <span className="font-semibold text-[#4a4945]">Target Tender: </span>
              {activeTenderId ? (
                <span className="font-mono-tech font-semibold text-[#141413]">
                  {activeTenderId} ({activeFilename})
                </span>
              ) : (
                <span className="text-[#c82829]">
                  None selected — ingest or load a tender first.
                </span>
              )}
            </div>

            <div>
              <label
                htmlFor="amendment-pdf-input"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#141413]"
              >
                Corrigendum / Amendment (PDF)
              </label>
              <label
                htmlFor="amendment-pdf-input"
                className="flex cursor-pointer items-center justify-between gap-3 border border-dashed border-[#141413] bg-[#f9f8f5] px-3.5 py-3 hover:bg-[#eae8e0]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Upload className="h-4 w-4 shrink-0 text-[#14366b]" aria-hidden="true" />
                  <span className="truncate text-xs font-medium text-[#141413]">
                    {amendmentFile
                      ? amendmentFile.name
                      : "Choose corrigendum / addendum .pdf file…"}
                  </span>
                </div>
                {amendmentFile ? (
                  <span className="font-mono-tech text-[11px] text-[#4a4945] shrink-0">
                    {(amendmentFile.size / 1024).toFixed(1)} KB
                  </span>
                ) : (
                  <span className="border border-[#141413] bg-white px-2 py-0.5 font-mono-tech text-[11px]">
                    BROWSE
                  </span>
                )}
              </label>
              <input
                id="amendment-pdf-input"
                type="file"
                accept="application/pdf,.pdf"
                onChange={onSelectAmendmentFile}
                className="sr-only"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 border border-[#cfccc2] bg-white p-3">
              <input
                type="checkbox"
                checked={useDenseModel}
                onChange={(e) => setUseDenseModel(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#14366b]"
              />
              <span className="text-xs leading-snug text-[#141413]">
                <strong className="font-semibold">
                  Use Dense Embeddings (`all-MiniLM-L6-v2` + FAISS)
                </strong>
                <span className="block text-[#6c6a64]">
                  Recommended for implicit technical amendments without clause numbers. Uncheck for
                  fast deterministic n-gram + BM25 mode.
                </span>
              </span>
            </label>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-[#cfccc2] pt-4">
            <span className="text-xs text-[#4a4945]">
              Automatically transitions impacted checklist items to NEEDS_REREVIEW.
            </span>
            <button
              type="submit"
              disabled={!amendmentFile || !activeTenderId || isBusy}
              className="btn-industrial-primary inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold uppercase tracking-wide"
            >
              Analyze Impact
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>

      {/* Load existing tender by ID from SQLite */}
      <form
        onSubmit={handleLookupSubmit}
        className="panel-muted flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-center gap-2 text-xs font-medium text-[#4a4945]">
          <FolderOpen className="h-4 w-4 text-[#141413]" aria-hidden="true" />
          <span>Already ingested a tender via API or earlier session? Load it by ID:</span>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="lookup-tender-id" className="sr-only">
            Existing Tender ID
          </label>
          <input
            id="lookup-tender-id"
            type="text"
            value={lookupId}
            onChange={(e) => setLookupId(e.target.value)}
            placeholder="tender-xxxxxxxx"
            className="w-48 border border-[#141413] bg-white px-2.5 py-1.5 font-mono-tech text-xs text-[#141413]"
          />
          <button
            type="submit"
            disabled={!lookupId.trim() || isBusy}
            className="btn-industrial-secondary px-3 py-1.5 text-xs font-semibold uppercase tracking-wide"
          >
            Load ID
          </button>
        </div>
      </form>
    </section>
  );
}
