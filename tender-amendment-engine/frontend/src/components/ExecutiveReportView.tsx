import { Download, Printer, RefreshCw } from "lucide-react";
import type { ExecutiveReportResponse } from "../types";
import { ChangeTypeBadge, ChecklistStatusBadge, HumanReviewBadge } from "./StatusBadges";

interface ExecutiveReportViewProps {
  report: ExecutiveReportResponse | null;
  isLoading: boolean;
  onRefresh: () => Promise<void>;
  onInspectChecklistItem: (itemId: string) => void;
}

export function ExecutiveReportView({
  report,
  isLoading,
  onRefresh,
  onInspectChecklistItem,
}: ExecutiveReportViewProps) {
  if (!report) {
    return (
      <div className="panel-frame p-8 text-center text-xs text-[#4a4945]">
        {isLoading ? "Loading executive report…" : "Select or ingest a tender to view its executive compliance report."}
      </div>
    );
  }

  const verifiedCount = report.checklist_status_breakdown.VERIFIED ?? 0;
  const rereviewCount = report.checklist_status_breakdown.NEEDS_REREVIEW ?? 0;
  const pendingCount = report.checklist_status_breakdown.PENDING ?? 0;
  const totalChecklist = Math.max(report.total_checklist_items, 1);

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.tender_id}-executive-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-label="Executive compliance report" className="space-y-4">
      {/* Header & Export Actions */}
      <div className="panel-frame flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-base font-bold text-[#141413]">
            Executive Compliance Dossier —{" "}
            <span className="font-mono-tech">{report.tender_id}</span>
          </h2>
          <p className="font-mono-tech text-xs text-[#4a4945]">
            SOURCE: {report.filename} · PROVIDERS:{" "}
            {report.llm_providers_used.length > 0
              ? report.llm_providers_used.join(", ").toUpperCase()
              : "NONE YET"}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={onRefresh}
            className="btn-industrial-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="btn-industrial-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-industrial-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print Dossier
          </button>
        </div>
      </div>

      {/* Swiss Ledger KPI Strip */}
      <div className="grid grid-cols-2 gap-px border-[1.5px] border-[#141413] bg-[#141413] sm:grid-cols-5">
        {[
          { label: "Extracted Clauses", value: report.total_clauses, tone: "text-[#141413]" },
          { label: "Checklist Items", value: report.total_checklist_items, tone: "text-[#141413]" },
          { label: "Amendments Analyzed", value: report.amendments_analyzed, tone: "text-[#14366b]" },
          {
            label: "Needs Re-Review",
            value: report.items_needing_rereview,
            tone: report.items_needing_rereview > 0 ? "text-[#c82829]" : "text-[#0f6b46]",
          },
          {
            label: "Human Review Flags",
            value: report.human_review_flags,
            tone: report.human_review_flags > 0 ? "text-[#c82829]" : "text-[#0f6b46]",
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white p-4">
            <div className="font-mono-tech text-[11px] uppercase tracking-wide text-[#4a4945]">
              {kpi.label}
            </div>
            <div className={`mt-1 font-mono-tech text-2xl font-bold ${kpi.tone}`}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Checklist Status Distribution Bar */}
      <div className="panel-frame p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono-tech text-xs font-bold uppercase text-[#141413]">
            Bid Readiness Distribution
          </span>
          <div className="flex flex-wrap items-center gap-4 font-mono-tech text-xs">
            <span className="text-[#0f6b46]">
              VERIFIED: <strong>{verifiedCount}</strong>
            </span>
            <span className="text-[#c82829]">
              NEEDS RE-REVIEW: <strong>{rereviewCount}</strong>
            </span>
            <span className="text-[#4a4945]">
              PENDING: <strong>{pendingCount}</strong>
            </span>
          </div>
        </div>

        <div className="flex h-4 w-full overflow-hidden border border-[#141413] bg-[#eae8e0]">
          {verifiedCount > 0 ? (
            <div
              className="bg-[#0f6b46]"
              style={{ width: `${(verifiedCount / totalChecklist) * 100}%` }}
              title={`Verified: ${verifiedCount}`}
            />
          ) : null}
          {rereviewCount > 0 ? (
            <div
              className="bg-[#c82829]"
              style={{ width: `${(rereviewCount / totalChecklist) * 100}%` }}
              title={`Needs Re-Review: ${rereviewCount}`}
            />
          ) : null}
          {pendingCount > 0 ? (
            <div
              className="bg-[#6c6a64]"
              style={{ width: `${(pendingCount / totalChecklist) * 100}%` }}
              title={`Pending: ${pendingCount}`}
            />
          ) : null}
        </div>
      </div>

      {/* Linked Audit Trail Summary Table */}
      <div className="panel-frame overflow-hidden">
        <div className="border-b border-[#141413] bg-[#eae8e0] px-4 py-2.5 font-mono-tech text-xs font-bold uppercase text-[#141413]">
          Linked Audit Trail Ledger ({report.linked_audit_trail.length} Affected Items)
        </div>

        {report.linked_audit_trail.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#6c6a64]">
            No checklist mutations logged yet. Analyze a corrigendum PDF to populate the audit ledger.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#141413] bg-[#f9f8f5] font-mono-tech text-[11px] uppercase text-[#4a4945]">
                  <th className="px-3 py-2">Checklist Item</th>
                  <th className="px-3 py-2">Current Status</th>
                  <th className="px-3 py-2">Amendments &amp; Deltas</th>
                  <th className="px-3 py-2">Action Required</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#cfccc2]">
                {report.linked_audit_trail.map((row) => {
                  const latest = row.audit_entries[row.audit_entries.length - 1];
                  return (
                    <tr key={row.item_id} className="bg-white align-top">
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => onInspectChecklistItem(row.item_id)}
                          className="border border-[#141413] bg-[#eae8e0] px-2 py-0.5 font-mono-tech text-xs font-semibold text-[#141413] hover:bg-[#141413] hover:text-white"
                        >
                          {row.item_id}
                        </button>
                        <div className="mt-1 text-xs font-semibold text-[#141413]">
                          {row.title}
                        </div>
                      </td>

                      <td className="px-3 py-2.5">
                        <div className="flex flex-col items-start gap-1">
                          <ChecklistStatusBadge status={row.current_status} />
                          {row.needs_human_review ? <HumanReviewBadge compact /> : null}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 text-xs">
                        {latest ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-tech font-semibold text-[#14366b]">
                                {latest.amendment_id}
                              </span>
                              <ChangeTypeBadge type={latest.change_type} />
                            </div>
                            <p className="text-[#141413]">{latest.delta_summary}</p>
                          </div>
                        ) : null}
                      </td>

                      <td className="px-3 py-2.5 text-xs text-[#141413]">
                        {latest?.action_required ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
