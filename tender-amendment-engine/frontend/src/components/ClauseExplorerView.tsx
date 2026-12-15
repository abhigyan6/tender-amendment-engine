import { useMemo, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import type { AmendmentReportRecord, ChecklistItem, TenderClause } from "../types";
import { ChangeTypeBadge, ChecklistStatusBadge } from "./StatusBadges";

interface ClauseExplorerViewProps {
  clauses: TenderClause[];
  checklist: ChecklistItem[];
  reports: AmendmentReportRecord[];
  highlightedClauseId: string | null;
  onInspectChecklistItem: (itemId: string) => void;
}

export function ClauseExplorerView({
  clauses,
  checklist,
  reports,
  highlightedClauseId,
  onInspectChecklistItem,
}: ClauseExplorerViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [impactedOnly, setImpactedOnly] = useState(false);

  const impactsByClause = useMemo(() => {
    const map = new Map<string, Array<{ amdId: string; changeType: "MODIFIED" | "ADDED" | "DELETED" | "CLARIFIED"; delta: string }>>();
    for (const rep of reports) {
      for (const imp of rep.impacts) {
        const cid = imp.original_clause_ref.clause_id;
        const arr = map.get(cid) ?? [];
        arr.push({
          amdId: imp.amendment_ref.amendment_id,
          changeType: imp.change_type,
          delta: imp.delta_summary,
        });
        map.set(cid, arr);
      }
    }
    return map;
  }, [reports]);

  const checklistByClause = useMemo(() => {
    const map = new Map<string, ChecklistItem[]>();
    for (const item of checklist) {
      for (const cid of item.linked_clause_ids) {
        const arr = map.get(cid) ?? [];
        arr.push(item);
        map.set(cid, arr);
      }
    }
    return map;
  }, [checklist]);

  const visibleClauses = useMemo(() => {
    return clauses.filter((c) => {
      const impList = impactsByClause.get(c.clause_id) ?? [];
      if (impactedOnly && impList.length === 0) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${c.clause_id} ${c.title} ${c.text}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [clauses, impactsByClause, impactedOnly, searchQuery]);

  if (clauses.length === 0) {
    return (
      <div className="panel-frame p-8 text-center text-xs text-[#4a4945]">
        No extracted clauses loaded yet.
      </div>
    );
  }

  return (
    <section aria-label="Extracted tender clauses" className="space-y-4">
      <div className="panel-frame flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#6c6a64]"
              aria-hidden="true"
            />
            <label htmlFor="clause-search" className="sr-only">
              Search tender clauses
            </label>
            <input
              id="clause-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Clause ID, title, or specification…"
              className="w-72 border border-[#141413] bg-white py-1.5 pl-8 pr-3 text-xs text-[#141413]"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#141413] bg-[#f9f8f5] px-2.5 py-1.5 text-xs font-medium">
            <input
              type="checkbox"
              checked={impactedOnly}
              onChange={(e) => setImpactedOnly(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#c82829]"
            />
            <span>Amended Clauses Only</span>
          </label>
        </div>

        <span className="font-mono-tech text-xs text-[#4a4945]">
          {visibleClauses.length} / {clauses.length} clauses
        </span>
      </div>

      <div className="space-y-3">
        {visibleClauses.map((clause) => {
          const clauseImpacts = impactsByClause.get(clause.clause_id) ?? [];
          const linkedChecklist = checklistByClause.get(clause.clause_id) ?? [];
          const isHighlighted = highlightedClauseId === clause.clause_id;

          return (
            <article
              key={`${clause.clause_id}-${clause.page_number}`}
              className={`panel-frame p-4 ${
                isHighlighted
                  ? "brutal-shadow-md ring-2 ring-[#14366b]"
                  : clauseImpacts.length > 0
                    ? "brutal-shadow-sm"
                    : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cfccc2] pb-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="border border-[#141413] bg-[#eae8e0] px-2 py-0.5 font-mono-tech text-xs font-bold text-[#141413]">
                    {clause.clause_id}
                  </span>
                  {clause.title ? (
                    <h3 className="text-sm font-bold text-[#141413]">
                      {clause.title}
                    </h3>
                  ) : null}
                  {clauseImpacts.map((imp, i) => (
                    <span key={`${imp.amdId}-${i}`} className="inline-flex items-center gap-1">
                      <ChangeTypeBadge type={imp.changeType} />
                      <span className="font-mono-tech text-[11px] font-semibold text-[#c82829]">
                        {imp.amdId}
                      </span>
                    </span>
                  ))}
                </div>

                <span className="font-mono-tech text-[11px] text-[#6c6a64]">
                  PAGE {clause.page_number}
                </span>
              </div>

              <pre className="mt-3 whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-[#141413]">
                {clause.text}
              </pre>

              {clauseImpacts.length > 0 ? (
                <div className="mt-3 border border-[#cfccc2] bg-[#eef4ff] px-3 py-2 text-xs text-[#141413]">
                  {clauseImpacts.map((imp, idx) => (
                    <div key={`${imp.amdId}-${idx}`}>
                      <strong className="font-mono-tech text-[#14366b]">
                        {imp.amdId}:
                      </strong>{" "}
                      {imp.delta}
                    </div>
                  ))}
                </div>
              ) : null}

              {linkedChecklist.length > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#cfccc2] pt-2.5">
                  <span className="font-mono-tech text-[11px] font-semibold uppercase text-[#4a4945]">
                    Linked Checklist:
                  </span>
                  {linkedChecklist.map((chk) => (
                    <button
                      key={chk.item_id}
                      type="button"
                      onClick={() => onInspectChecklistItem(chk.item_id)}
                      className="inline-flex items-center gap-1.5 border border-[#141413] bg-[#f9f8f5] px-2 py-1 text-xs hover:bg-[#eae8e0]"
                    >
                      <span className="font-mono-tech font-semibold">
                        {chk.item_id}
                      </span>
                      <ChecklistStatusBadge status={chk.status} />
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
