import { useMemo, useState } from "react";
import {
  AlertOctagon,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Filter,
  Search,
} from "lucide-react";
import type { AmendmentImpact, AmendmentReportRecord, ChangeType } from "../types";
import {
  ChangeTypeBadge,
  ConfidenceMeter,
  HumanReviewBadge,
  MatchMethodBadge,
  ProviderBadge,
} from "./StatusBadges";

interface ImpactDiffViewProps {
  reports: AmendmentReportRecord[];
  onInspectChecklistItem: (itemId: string) => void;
  onInspectClause: (clauseId: string) => void;
}

export function ImpactDiffView({
  reports,
  onInspectChecklistItem,
  onInspectClause,
}: ImpactDiffViewProps) {
  const [selectedReportId, setSelectedReportId] = useState<string>("ALL");
  const [changeFilter, setChangeFilter] = useState<ChangeType | "ALL">("ALL");
  const [methodFilter, setMethodFilter] = useState<string>("ALL");
  const [humanReviewOnly, setHumanReviewOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [openDiagnostics, setOpenDiagnostics] = useState<Record<string, boolean>>({});

  const visibleImpacts = useMemo(() => {
    const sourceReports =
      selectedReportId === "ALL"
        ? reports
        : reports.filter((r) => r.report_id === selectedReportId);

    const rows: Array<{
      reportId: string;
      reportFilename: string;
      createdAt: string;
      impact: AmendmentImpact;
      key: string;
    }> = [];

    sourceReports.forEach((rep) => {
      rep.impacts.forEach((impact, idx) => {
        if (changeFilter !== "ALL" && impact.change_type !== changeFilter) return;
        if (methodFilter !== "ALL" && (impact.match_method ?? "none") !== methodFilter) {
          return;
        }
        if (humanReviewOnly && !impact.needs_human_review) return;

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const haystack = [
            impact.amendment_ref.amendment_id,
            impact.original_clause_ref.clause_id,
            impact.delta_summary,
            impact.amendment_ref.excerpt,
            impact.original_clause_ref.excerpt,
            impact.review_reason ?? "",
          ]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(q)) return;
        }

        rows.push({
          reportId: rep.report_id,
          reportFilename: rep.filename,
          createdAt: rep.created_at,
          impact,
          key: `${rep.report_id}-${impact.amendment_ref.amendment_id}-${idx}`,
        });
      });
    });

    return rows;
  }, [reports, selectedReportId, changeFilter, methodFilter, humanReviewOnly, searchQuery]);

  if (reports.length === 0) {
    return (
      <div className="panel-frame p-8 text-center">
        <p className="text-sm font-bold text-[#141413]">
          No Corrigendum Analysis Reports Yet
        </p>
        <p className="mx-auto mt-1 max-w-lg text-xs text-[#4a4945]">
          Upload a Corrigendum / Addendum PDF in the Ingestion tab (or click{" "}
          <strong>Run RRECL Demo PDFs</strong>) to inspect clause-level old-vs-new diffs,
          matching confidence, and human-review flags.
        </p>
      </div>
    );
  }

  return (
    <section aria-label="Amendment impact comparison" className="space-y-4">
      {/* Filter & Controls Bar */}
      <div className="panel-frame p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] font-semibold uppercase text-[#4a4945]">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Filters
            </span>

            <label className="sr-only" htmlFor="report-select">
              Select Report
            </label>
            <select
              id="report-select"
              value={selectedReportId}
              onChange={(e) => setSelectedReportId(e.target.value)}
              className="border border-[#141413] bg-white px-2.5 py-1.5 font-mono-tech text-xs text-[#141413]"
            >
              <option value="ALL">All Reports ({reports.length})</option>
              {reports.map((r) => (
                <option key={r.report_id} value={r.report_id}>
                  {r.filename} ({r.impacts.length} impacts)
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor="change-type-filter">
              Change Type
            </label>
            <select
              id="change-type-filter"
              value={changeFilter}
              onChange={(e) => setChangeFilter(e.target.value as ChangeType | "ALL")}
              className="border border-[#141413] bg-white px-2.5 py-1.5 font-mono-tech text-xs text-[#141413]"
            >
              <option value="ALL">All Change Types</option>
              <option value="MODIFIED">MODIFIED</option>
              <option value="ADDED">ADDED</option>
              <option value="DELETED">DELETED</option>
              <option value="CLARIFIED">CLARIFIED</option>
            </select>

            <label className="sr-only" htmlFor="match-method-filter">
              Match Stage
            </label>
            <select
              id="match-method-filter"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="border border-[#141413] bg-white px-2.5 py-1.5 font-mono-tech text-xs text-[#141413]"
            >
              <option value="ALL">All Match Stages</option>
              <option value="stage1_exact">Stage 1 · Exact Ref</option>
              <option value="stage2_hybrid">Stage 2 · BM25 + Dense</option>
              <option value="none">Unmatched</option>
            </select>

            <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#141413] bg-[#f9f8f5] px-2.5 py-1.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={humanReviewOnly}
                onChange={(e) => setHumanReviewOnly(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#c82829]"
              />
              <span>Human Review Only</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#6c6a64]"
                aria-hidden="true"
              />
              <label htmlFor="impact-search" className="sr-only">
                Search amendment impacts
              </label>
              <input
                id="impact-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search clause, delta, text…"
                className="w-56 border border-[#141413] bg-white py-1.5 pl-8 pr-2.5 text-xs text-[#141413]"
              />
            </div>
            <span className="font-mono-tech text-xs text-[#4a4945]">
              {visibleImpacts.length} shown
            </span>
          </div>
        </div>
      </div>

      {/* Impact Dossier Cards */}
      {visibleImpacts.length === 0 ? (
        <div className="panel-muted p-6 text-center text-xs text-[#4a4945]">
          No amendment impacts match the active filter criteria.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleImpacts.map(({ impact, reportFilename, key }) => {
            const diagOpen = Boolean(openDiagnostics[key]);
            const candidates = impact.match_details?.top_candidates ?? [];

            return (
              <article
                key={key}
                className={`panel-frame ${impact.needs_human_review ? "brutal-shadow-sm" : ""}`}
              >
                {/* Header Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141413] bg-[#eae8e0] px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="border border-[#141413] bg-[#141413] px-2 py-0.5 font-mono-tech text-xs font-semibold text-white">
                      {impact.amendment_ref.amendment_id}
                    </span>
                    <ChangeTypeBadge type={impact.change_type} />
                    <MatchMethodBadge method={impact.match_method} />
                    {impact.needs_human_review ? <HumanReviewBadge /> : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono-tech text-[11px] text-[#4a4945]">
                      {reportFilename}
                    </span>
                    <ProviderBadge provider={impact.llm_provider_used} />
                    <ConfidenceMeter score={impact.confidence_score} />
                  </div>
                </div>

                {/* Human Review Alert Banner */}
                {impact.needs_human_review && impact.review_reason ? (
                  <div className="flex items-start gap-2.5 border-b border-[#c82829] bg-[#fdecec] px-4 py-2.5 text-xs text-[#8f1819]">
                    <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-[#c82829]" aria-hidden="true" />
                    <div>
                      <strong className="font-semibold uppercase tracking-wide">
                        Human Sign-Off Required:
                      </strong>{" "}
                      <span>{impact.review_reason}</span>
                    </div>
                  </div>
                ) : null}

                {/* Side-by-Side Original Clause vs Corrigendum Comparison */}
                <div className="grid grid-cols-1 divide-y divide-[#cfccc2] md:grid-cols-2 md:divide-x md:divide-y-0">
                  {/* Original Tender Clause */}
                  <div className="p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-wide text-[#4a4945]">
                          Original Tender Clause
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onInspectClause(impact.original_clause_ref.clause_id)
                          }
                          disabled={
                            impact.original_clause_ref.clause_id === "UNMATCHED / NEW"
                          }
                          className="inline-flex items-center gap-1 border border-[#141413] bg-[#f9f8f5] px-2 py-0.5 font-mono-tech text-xs font-semibold text-[#141413] hover:bg-[#eae8e0] disabled:cursor-default disabled:opacity-70"
                        >
                          {impact.original_clause_ref.clause_id}
                          {impact.original_clause_ref.clause_id !== "UNMATCHED / NEW" ? (
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          ) : null}
                        </button>
                      </div>
                      <span className="font-mono-tech text-[11px] text-[#6c6a64]">
                        {impact.original_clause_ref.page_number > 0
                          ? `PAGE ${impact.original_clause_ref.page_number}`
                          : "NO PAGE"}
                      </span>
                    </div>
                    <p className="text-[13px] leading-relaxed text-[#141413]">
                      {impact.original_clause_ref.excerpt}
                    </p>
                  </div>

                  {/* Corrigendum / Amendment Item */}
                  <div className="bg-[#f9f8f5] p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-wide text-[#14366b]">
                        Corrigendum Amendment ({impact.amendment_ref.amendment_id})
                      </span>
                      <span className="font-mono-tech text-[11px] text-[#6c6a64]">
                        PAGE {impact.amendment_ref.page_number}
                      </span>
                    </div>
                    <p className="text-[13px] leading-relaxed text-[#141413]">
                      {impact.amendment_ref.excerpt}
                    </p>
                  </div>
                </div>

                {/* Delta Summary */}
                <div className="border-t border-[#cfccc2] bg-[#eef4ff] px-4 py-3">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-3">
                    <span className="shrink-0 font-mono-tech text-[11px] font-bold uppercase tracking-wide text-[#14366b]">
                      Delta Summary
                    </span>
                    <p className="text-[13px] font-medium text-[#141413]">
                      {impact.delta_summary}
                    </p>
                  </div>
                </div>

                {/* Affected Checklist Items + Match Diagnostics Footer */}
                <div className="border-t border-[#cfccc2] px-4 py-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-wide text-[#4a4945]">
                      Affected Checklist Items ({impact.affected_checklist_items.length})
                    </span>

                    {candidates.length > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenDiagnostics((prev) => ({
                            ...prev,
                            [key]: !prev[key],
                          }))
                        }
                        aria-expanded={diagOpen}
                        className="inline-flex items-center gap-1 border border-[#cfccc2] bg-[#f9f8f5] px-2 py-1 font-mono-tech text-[11px] font-medium text-[#141413] hover:border-[#141413]"
                      >
                        {diagOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Match Diagnostics ({candidates.length})
                      </button>
                    ) : null}
                  </div>

                  {impact.affected_checklist_items.length > 0 ? (
                    <div className="space-y-1.5">
                      {impact.affected_checklist_items.map((act) => (
                        <div
                          key={act.item_id}
                          className="flex flex-col justify-between gap-2 border border-[#cfccc2] bg-white px-3 py-2 sm:flex-row sm:items-center"
                        >
                          <div className="flex items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() => onInspectChecklistItem(act.item_id)}
                              className="shrink-0 border border-[#141413] bg-[#eae8e0] px-2 py-0.5 font-mono-tech text-xs font-semibold text-[#141413] hover:bg-[#141413] hover:text-white"
                            >
                              {act.item_id}
                            </button>
                            <span className="text-xs text-[#141413]">
                              {act.action_required}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onInspectChecklistItem(act.item_id)}
                            className="inline-flex shrink-0 items-center gap-1 font-mono-tech text-[11px] font-semibold text-[#14366b] hover:underline"
                          >
                            Inspect Trail
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6c6a64]">
                      No existing checklist item automatically linked — verify manually in Checklist tab.
                    </p>
                  )}

                  {/* Expandable Hybrid Retrieval Score Breakdown */}
                  {diagOpen && candidates.length > 0 ? (
                    <div className="overflow-x-auto border border-[#141413] bg-[#f9f8f5]">
                      <table className="w-full border-collapse text-left font-mono-tech text-[11px]">
                        <thead>
                          <tr className="border-b border-[#141413] bg-[#eae8e0] text-[#141413]">
                            <th className="px-2.5 py-1.5">Candidate Clause</th>
                            <th className="px-2.5 py-1.5">Page</th>
                            <th className="px-2.5 py-1.5">Combined</th>
                            <th className="px-2.5 py-1.5">BM25</th>
                            <th className="px-2.5 py-1.5">Dense Cosine</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#cfccc2]">
                          {candidates.map((cand) => (
                            <tr key={`${cand.clause_id}-${cand.page_number}`}>
                              <td className="px-2.5 py-1.5 font-semibold text-[#141413]">
                                {cand.clause_id}
                              </td>
                              <td className="px-2.5 py-1.5 text-[#4a4945]">
                                p.{cand.page_number}
                              </td>
                              <td className="px-2.5 py-1.5 font-semibold text-[#14366b]">
                                {cand.score.toFixed(4)}
                              </td>
                              <td className="px-2.5 py-1.5 text-[#4a4945]">
                                {cand.bm25_score.toFixed(4)}
                              </td>
                              <td className="px-2.5 py-1.5 text-[#4a4945]">
                                {cand.dense_score.toFixed(4)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
