import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  FileCode2,
  FileDiff,
  FileSpreadsheet,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import {
  analyzeAmendmentPdf,
  checkHealth,
  fetchDemoPdfFile,
  getChecklistState,
  getExecutiveReport,
  ingestTenderPdf,
  loadTenderRegistry,
  removeFromTenderRegistry,
  saveChecklistItems,
  upsertTenderRegistry,
} from "./api/client";
import { ChecklistAuditView } from "./components/ChecklistAuditView";
import { ClauseExplorerView } from "./components/ClauseExplorerView";
import { ExecutiveReportView } from "./components/ExecutiveReportView";
import { ImpactDiffView } from "./components/ImpactDiffView";
import { IngestionWorkspace } from "./components/IngestionWorkspace";
import type {
  AuditTrailEntry,
  ChecklistItem,
  ChecklistStateResponse,
  ChecklistStatus,
  ExecutiveReportResponse,
  SavedTenderEntry,
} from "./types";

type ActiveTab = "ingest" | "impacts" | "checklist" | "clauses" | "report";

export function App() {
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [registry, setRegistry] = useState<SavedTenderEntry[]>(() =>
    loadTenderRegistry(),
  );
  const [activeTenderId, setActiveTenderId] = useState<string | null>(null);
  const [tenderState, setTenderState] = useState<ChecklistStateResponse | null>(
    null,
  );
  const [executiveReport, setExecutiveReport] =
    useState<ExecutiveReportResponse | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>("ingest");
  const [selectedChecklistId, setSelectedChecklistId] = useState<string | null>(
    null,
  );
  const [highlightedClauseId, setHighlightedClauseId] = useState<string | null>(
    null,
  );

  const [isBusy, setIsBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [isReportLoading, setIsReportLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  const refreshHealth = useCallback(async () => {
    const ok = await checkHealth();
    setApiOnline(ok);
    return ok;
  }, []);

  const loadTenderData = useCallback(async (tenderId: string) => {
    setErrorBanner(null);
    setIsReportLoading(true);
    try {
      const [stateRes, reportRes] = await Promise.all([
        getChecklistState(tenderId),
        getExecutiveReport(tenderId),
      ]);
      setTenderState(stateRes);
      setExecutiveReport(reportRes);
      setActiveTenderId(tenderId);
      setRegistry(
        upsertTenderRegistry({
          tender_id: stateRes.tender_id,
          filename: stateRes.filename,
          added_at: new Date().toISOString(),
        }),
      );
      setSelectedChecklistId((prev) =>
        prev && stateRes.checklist.some((c) => c.item_id === prev)
          ? prev
          : stateRes.checklist[0]?.item_id ?? null,
      );
      return stateRes;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load tender data.";
      setErrorBanner(msg);
      throw err;
    } finally {
      setIsReportLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ok = await refreshHealth();
      if (cancelled || !ok) return;
      const saved = loadTenderRegistry();
      if (saved.length > 0) {
        try {
          await loadTenderData(saved[0].tender_id);
        } catch {
          // Stale localStorage entry (e.g., DB reset) — silently stay on ingest
          setRegistry(removeFromTenderRegistry(saved[0].tender_id));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshHealth, loadTenderData]);

  const handleIngestTender = async (file: File, customTenderId?: string) => {
    setIsBusy(true);
    setBusyLabel("Parsing tender PDF…");
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const res = await ingestTenderPdf(file, customTenderId);
      await loadTenderData(res.tender_id);
      setNoticeBanner(
        `Ingested "${res.filename}" as ${res.tender_id} (${res.clauses_extracted} clauses, ${res.checklist.length} checklist items).`,
      );
      setActiveTab("checklist");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Ingestion failed.");
    } finally {
      setIsBusy(false);
      setBusyLabel("");
    }
  };

  const handleAnalyzeAmendment = async (file: File, useDenseModel: boolean) => {
    if (!activeTenderId) return;
    setIsBusy(true);
    setBusyLabel("Matching clauses & analyzing impact…");
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const res = await analyzeAmendmentPdf(activeTenderId, file, useDenseModel);
      await loadTenderData(activeTenderId);
      setNoticeBanner(
        `Analyzed "${res.filename}" (${res.amendments_parsed} amendments parsed, report ${res.report_id}).`,
      );
      setActiveTab("impacts");
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Amendment analysis failed.",
      );
    } finally {
      setIsBusy(false);
      setBusyLabel("");
    }
  };

  const handleRunOneClickDemo = async (useDenseModel: boolean) => {
    setIsBusy(true);
    setBusyLabel("Loading RRECL demo PDFs…");
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const [tenderFile, corrigendumFile] = await Promise.all([
        fetchDemoPdfFile("sample_tender.pdf"),
        fetchDemoPdfFile("sample_corrigendum.pdf"),
      ]);
      const demoId = `rrecl-demo-${Date.now().toString(36).slice(-4)}`;
      setBusyLabel("Ingesting sample_tender.pdf…");
      const ingestRes = await ingestTenderPdf(tenderFile, demoId);

      setBusyLabel("Analyzing sample_corrigendum.pdf…");
      const amdRes = await analyzeAmendmentPdf(
        ingestRes.tender_id,
        corrigendumFile,
        useDenseModel,
      );

      await loadTenderData(ingestRes.tender_id);
      setNoticeBanner(
        `Demo ready (${ingestRes.tender_id}): ${ingestRes.clauses_extracted} clauses parsed, ${amdRes.amendments_parsed} corrigendum amendments analyzed.`,
      );
      setActiveTab("impacts");
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to run RRECL demo.",
      );
    } finally {
      setIsBusy(false);
      setBusyLabel("");
    }
  };

  const handleLoadExistingTender = async (tenderId: string) => {
    setIsBusy(true);
    setBusyLabel(`Loading ${tenderId}…`);
    setNoticeBanner(null);
    try {
      await loadTenderData(tenderId);
      setNoticeBanner(`Loaded tender "${tenderId}" from SQLite.`);
      setActiveTab("impacts");
    } catch {
      // errorBanner handled in loadTenderData
    } finally {
      setIsBusy(false);
      setBusyLabel("");
    }
  };

  const handleUpdateChecklistStatus = async (
    itemId: string,
    nextStatus: ChecklistStatus,
    note: string,
  ) => {
    if (!tenderState) return;
    setIsBusy(true);
    setBusyLabel("Saving checklist sign-off…");
    setErrorBanner(null);
    try {
      const now = new Date().toISOString();
      const updatedItems: ChecklistItem[] = tenderState.checklist.map((item) => {
        if (item.item_id !== itemId) return item;
        const primaryClause = item.linked_clause_ids[0] ?? "MANUAL";
        const signoffEntry: AuditTrailEntry = {
          timestamp: now,
          amendment_id: "HUMAN-SIGNOFF",
          change_type: "CLARIFIED",
          previous_status: item.status,
          new_status: nextStatus,
          delta_summary: `Reviewer status transition: ${item.status} -> ${nextStatus}`,
          action_required: note,
          confidence_score: 1.0,
          needs_human_review: nextStatus !== "VERIFIED",
          review_reason: nextStatus === "VERIFIED" ? null : note,
          original_clause_ref: {
            clause_id: primaryClause,
            page_number: 1,
            excerpt: item.description.slice(0, 200),
          },
          amendment_ref: {
            amendment_id: "HUMAN-SIGNOFF",
            page_number: 1,
            excerpt: note,
          },
        };
        return {
          ...item,
          status: nextStatus,
          needs_human_review: nextStatus !== "VERIFIED",
          audit_trail: [...item.audit_trail, signoffEntry],
        };
      });

      const saved = await saveChecklistItems(tenderState.tender_id, updatedItems);
      const reportRes = await getExecutiveReport(tenderState.tender_id);
      setTenderState((prev) => (prev ? { ...prev, checklist: saved } : prev));
      setExecutiveReport(reportRes);
      setNoticeBanner(`Updated ${itemId} status to ${nextStatus}.`);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to update checklist item.",
      );
    } finally {
      setIsBusy(false);
      setBusyLabel("");
    }
  };

  const handleInspectChecklistItem = (itemId: string) => {
    setSelectedChecklistId(itemId);
    setActiveTab("checklist");
  };

  const handleInspectClause = (clauseId: string) => {
    setHighlightedClauseId(clauseId);
    setActiveTab("clauses");
  };

  const handleForgetTender = (tenderId: string) => {
    const next = removeFromTenderRegistry(tenderId);
    setRegistry(next);
    if (activeTenderId === tenderId) {
      setActiveTenderId(null);
      setTenderState(null);
      setExecutiveReport(null);
      setActiveTab("ingest");
    }
  };

  const metrics = useMemo(() => {
    const checklist = tenderState?.checklist ?? [];
    const reports = tenderState?.amendment_reports ?? [];
    const totalImpacts = reports.reduce((acc, r) => acc + r.impacts.length, 0);
    const verified = checklist.filter((i) => i.status === "VERIFIED").length;
    const rereview = checklist.filter(
      (i) => i.status === "NEEDS_REREVIEW",
    ).length;
    const humanFlags = reports.reduce(
      (acc, r) => acc + r.impacts.filter((imp) => imp.needs_human_review).length,
      0,
    );
    return {
      clauses: tenderState?.clauses.length ?? 0,
      checklistTotal: checklist.length,
      verified,
      rereview,
      totalImpacts,
      humanFlags,
    };
  }, [tenderState]);

  const navTabs: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof UploadCloud;
    badge?: number;
    badgeAlert?: boolean;
    requiresTender?: boolean;
  }> = [
    { id: "ingest", label: "Ingest & Analyze", icon: UploadCloud },
    {
      id: "impacts",
      label: "Amendment Impacts",
      icon: FileDiff,
      badge: metrics.totalImpacts,
      requiresTender: true,
    },
    {
      id: "checklist",
      label: "Bid Checklist",
      icon: ClipboardCheck,
      badge: metrics.rereview > 0 ? metrics.rereview : metrics.checklistTotal,
      badgeAlert: metrics.rereview > 0,
      requiresTender: true,
    },
    {
      id: "clauses",
      label: "Tender Clauses",
      icon: FileCode2,
      badge: metrics.clauses,
      requiresTender: true,
    },
    {
      id: "report",
      label: "Executive Report",
      icon: FileSpreadsheet,
      requiresTender: true,
    },
  ];

  return (
    <div className="min-h-screen bg-[#f4f3ee] text-[#141413]">
      {/* Top Swiss Industrial Header */}
      <header className="no-print border-b-[1.5px] border-[#141413] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center border-[1.5px] border-[#141413] bg-[#141413] font-mono-tech text-xs font-bold tracking-tight text-white">
              TAE
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[#141413]">
                Tender Amendment Impact Engine
              </h1>
              <p className="font-mono-tech text-[11px] text-[#4a4945]">
                CLAUSE MATCHING · CORRIGENDUM DELTA · CHECKLIST AUDIT TRAIL
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Saved Tenders Switcher */}
            {registry.length > 0 ? (
              <div className="flex items-center gap-1.5">
                <label htmlFor="tender-switcher" className="sr-only">
                  Active Tender
                </label>
                <select
                  id="tender-switcher"
                  value={activeTenderId ?? ""}
                  onChange={(e) => {
                    if (e.target.value) {
                      void handleLoadExistingTender(e.target.value);
                    }
                  }}
                  className="max-w-[230px] border border-[#141413] bg-[#f9f8f5] px-2.5 py-1.5 font-mono-tech text-xs text-[#141413]"
                >
                  <option value="" disabled>
                    Select tender…
                  </option>
                  {registry.map((item) => (
                    <option key={item.tender_id} value={item.tender_id}>
                      {item.tender_id} — {item.filename}
                    </option>
                  ))}
                </select>
                {activeTenderId ? (
                  <button
                    type="button"
                    onClick={() => handleForgetTender(activeTenderId)}
                    title="Remove from recent switcher"
                    aria-label="Remove tender from recent switcher"
                    className="border border-[#cfccc2] bg-white p-1.5 text-[#4a4945] hover:border-[#c82829] hover:text-[#c82829]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => setActiveTab("ingest")}
              className="btn-industrial-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold uppercase"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New / Demo
            </button>

            {/* Backend Connection Indicator */}
            <button
              type="button"
              onClick={() => void refreshHealth()}
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 font-mono-tech text-[11px] font-semibold uppercase ${
                apiOnline === true
                  ? "border-[#0f6b46] bg-[#e7f4ee] text-[#0f6b46]"
                  : apiOnline === false
                    ? "border-[#c82829] bg-[#fdecec] text-[#c82829]"
                    : "border-[#cfccc2] bg-[#f9f8f5] text-[#4a4945]"
              }`}
              title="Click to re-check FastAPI /health"
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              {apiOnline === true
                ? "API ONLINE"
                : apiOnline === false
                  ? "API OFFLINE"
                  : "CHECKING API"}
            </button>
          </div>
        </div>

        {/* Active Tender Telemetry Strip */}
        {tenderState ? (
          <div className="border-t border-[#cfccc2] bg-[#eae8e0]">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 font-mono-tech text-xs sm:px-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#141413]">
                  {tenderState.tender_id}
                </span>
                <span className="text-[#4a4945]">({tenderState.filename})</span>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <span>
                  CLAUSES: <strong>{metrics.clauses}</strong>
                </span>
                <span>
                  IMPACTS: <strong>{metrics.totalImpacts}</strong>
                </span>
                <span className="text-[#0f6b46]">
                  VERIFIED:{" "}
                  <strong>
                    {metrics.verified}/{metrics.checklistTotal}
                  </strong>
                </span>
                <span
                  className={
                    metrics.rereview > 0
                      ? "font-bold text-[#c82829]"
                      : "text-[#4a4945]"
                  }
                >
                  NEEDS RE-REVIEW: <strong>{metrics.rereview}</strong>
                </span>
                <span
                  className={
                    metrics.humanFlags > 0
                      ? "font-bold text-[#c82829]"
                      : "text-[#4a4945]"
                  }
                >
                  HUMAN FLAGS: <strong>{metrics.humanFlags}</strong>
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {/* Navigation Tabs */}
        <nav
          aria-label="Workbench sections"
          className="border-t border-[#141413] bg-[#f4f3ee]"
        >
          <div className="mx-auto flex max-w-7xl overflow-x-auto px-4 sm:px-6">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const disabled = Boolean(tab.requiresTender && !tenderState);
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-[3px] px-4 py-2.5 text-xs font-semibold uppercase tracking-wide transition-colors ${
                    isActive
                      ? "border-[#141413] bg-white text-[#141413]"
                      : "border-transparent text-[#4a4945] hover:bg-[#eae8e0] hover:text-[#141413]"
                  } disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === "number" && !disabled ? (
                    <span
                      className={`px-1.5 py-0.5 font-mono-tech text-[10px] font-bold ${
                        tab.badgeAlert
                          ? "bg-[#c82829] text-white"
                          : "border border-[#cfccc2] bg-[#eae8e0] text-[#141413]"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-4 px-4 py-5 sm:px-6">
        {/* Offline Helper Alert */}
        {apiOnline === false ? (
          <div
            role="alert"
            className="panel-frame flex items-start justify-between gap-3 border-[#c82829] bg-[#fdecec] p-3.5 text-xs text-[#8f1819]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#c82829]" aria-hidden="true" />
              <div>
                <strong className="font-bold uppercase">
                  FastAPI Backend Unreachable on Port 8000
                </strong>
                <p className="mt-0.5">
                  Start the backend in{" "}
                  <code className="border border-[#c82829] bg-white px-1 py-0.5 font-mono-tech text-[11px]">
                    tender-amendment-engine/
                  </code>{" "}
                  with:{" "}
                  <code className="border border-[#c82829] bg-white px-1.5 py-0.5 font-mono-tech text-[11px]">
                    python3 -m uvicorn api:app --reload --port 8000
                  </code>
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {/* Error & Success Banners */}
        {errorBanner ? (
          <div
            role="alert"
            className="panel-frame flex items-center justify-between gap-3 border-[#c82829] bg-[#fdecec] px-4 py-2.5 text-xs text-[#8f1819]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#c82829]" aria-hidden="true" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              aria-label="Dismiss error"
              className="p-1 hover:bg-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {noticeBanner ? (
          <div
            role="status"
            className="panel-frame flex items-center justify-between gap-3 border-[#0f6b46] bg-[#e7f4ee] px-4 py-2.5 text-xs text-[#0a4d32]"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0f6b46]" aria-hidden="true" />
              <span>{noticeBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setNoticeBanner(null)}
              aria-label="Dismiss notice"
              className="p-1 hover:bg-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {/* Active Tab View */}
        {activeTab === "ingest" ? (
          <IngestionWorkspace
            activeTenderId={tenderState?.tender_id ?? null}
            activeFilename={tenderState?.filename ?? null}
            isBusy={isBusy}
            busyLabel={busyLabel}
            onIngestTender={handleIngestTender}
            onAnalyzeAmendment={handleAnalyzeAmendment}
            onLoadExistingTender={handleLoadExistingTender}
            onRunOneClickDemo={handleRunOneClickDemo}
          />
        ) : null}

        {activeTab === "impacts" && tenderState ? (
          <ImpactDiffView
            reports={tenderState.amendment_reports}
            onInspectChecklistItem={handleInspectChecklistItem}
            onInspectClause={handleInspectClause}
          />
        ) : null}

        {activeTab === "checklist" && tenderState ? (
          <ChecklistAuditView
            checklist={tenderState.checklist}
            selectedItemId={selectedChecklistId}
            onSelectItem={setSelectedChecklistId}
            onUpdateItemStatus={handleUpdateChecklistStatus}
            onInspectClause={handleInspectClause}
            isSaving={isBusy}
          />
        ) : null}

        {activeTab === "clauses" && tenderState ? (
          <ClauseExplorerView
            clauses={tenderState.clauses}
            checklist={tenderState.checklist}
            reports={tenderState.amendment_reports}
            highlightedClauseId={highlightedClauseId}
            onInspectChecklistItem={handleInspectChecklistItem}
          />
        ) : null}

        {activeTab === "report" && tenderState ? (
          <ExecutiveReportView
            report={executiveReport}
            isLoading={isReportLoading}
            onRefresh={async () => {
              if (tenderState) {
                await loadTenderData(tenderState.tender_id);
              }
            }}
            onInspectChecklistItem={handleInspectChecklistItem}
          />
        ) : null}
      </main>
    </div>
  );
}

export default App;
