import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  History,
  Search,
  ShieldCheck,
} from "lucide-react";
import type { AuditTrailEntry, ChecklistItem, ChecklistStatus } from "../types";
import {
  ChangeTypeBadge,
  ChecklistStatusBadge,
  ConfidenceMeter,
  HumanReviewBadge,
} from "./StatusBadges";

interface ChecklistAuditViewProps {
  checklist: ChecklistItem[];
  selectedItemId: string | null;
  onSelectItem: (itemId: string) => void;
  onUpdateItemStatus: (
    itemId: string,
    nextStatus: ChecklistStatus,
    note: string,
  ) => Promise<void>;
  onInspectClause: (clauseId: string) => void;
  isSaving: boolean;
}

type StatusFilter = "ALL" | ChecklistStatus | "FLAGGED";

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function ChecklistAuditView({
  checklist,
  selectedItemId,
  onSelectItem,
  onUpdateItemStatus,
  onInspectClause,
  isSaving,
}: ChecklistAuditViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [reviewNote, setReviewNote] = useState("");

  const filteredItems = useMemo(() => {
    return checklist.filter((item) => {
      if (statusFilter === "FLAGGED" && !item.needs_human_review) return false;
      if (
        statusFilter !== "ALL" &&
        statusFilter !== "FLAGGED" &&
        item.status !== statusFilter
      ) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = [
          item.item_id,
          item.title,
          item.description,
          ...item.linked_clause_ids,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [checklist, statusFilter, searchQuery]);

  const activeItem = useMemo(() => {
    if (!checklist.length) return null;
    const found = checklist.find((c) => c.item_id === selectedItemId);
    return found ?? filteredItems[0] ?? checklist[0];
  }, [checklist, filteredItems, selectedItemId]);

  useEffect(() => {
    setReviewNote("");
  }, [activeItem?.item_id]);

  if (checklist.length === 0) {
    return (
      <div className="panel-frame p-8 text-center">
        <p className="text-sm font-bold text-[#141413]">No Bid Checklist Items</p>
        <p className="mt-1 text-xs text-[#4a4945]">
          Ingest a base tender PDF to generate the compliance checklist.
        </p>
      </div>
    );
  }

  const counts = {
    ALL: checklist.length,
    NEEDS_REREVIEW: checklist.filter((i) => i.status === "NEEDS_REREVIEW").length,
    VERIFIED: checklist.filter((i) => i.status === "VERIFIED").length,
    PENDING: checklist.filter((i) => i.status === "PENDING").length,
    FLAGGED: checklist.filter((i) => i.needs_human_review).length,
  };

  return (
    <section
      aria-label="Bid compliance checklist and audit trail"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12"
    >
      {/* Left/Main Table Column */}
      <div className="space-y-3 lg:col-span-7">
        {/* Filter Tabs + Search */}
        <div className="panel-frame p-3 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["ALL", `All (${counts.ALL})`],
                ["NEEDS_REREVIEW", `Needs Re-Review (${counts.NEEDS_REREVIEW})`],
                ["FLAGGED", `Flagged (${counts.FLAGGED})`],
                ["VERIFIED", `Verified (${counts.VERIFIED})`],
                ["PENDING", `Pending (${counts.PENDING})`],
              ] as const
            ).map(([key, label]) => {
              const active = statusFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`border px-2.5 py-1 font-mono-tech text-[11px] font-semibold uppercase transition-colors ${
                    active
                      ? "border-[#141413] bg-[#141413] text-white"
                      : "border-[#cfccc2] bg-[#f9f8f5] text-[#141413] hover:border-[#141413]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#6c6a64]"
              aria-hidden="true"
            />
            <label htmlFor="checklist-search" className="sr-only">
              Search checklist items
            </label>
            <input
              id="checklist-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by CHK ID, requirement title, or clause ID…"
              className="w-full border border-[#141413] bg-white py-1.5 pl-8 pr-3 text-xs text-[#141413]"
            />
          </div>
        </div>

        {/* Checklist Ledger Table */}
        <div className="panel-frame overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#141413] bg-[#eae8e0] font-mono-tech text-[11px] uppercase text-[#141413]">
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Requirement &amp; Clauses</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Trail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#cfccc2]">
                {filteredItems.map((item) => {
                  const isSelected = activeItem?.item_id === item.item_id;
                  return (
                    <tr
                      key={item.item_id}
                      onClick={() => onSelectItem(item.item_id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[#eef4ff]"
                          : "bg-white hover:bg-[#f9f8f5]"
                      }`}
                    >
                      <td className="px-3 py-2.5 align-top">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectItem(item.item_id);
                          }}
                          className={`border px-2 py-0.5 font-mono-tech text-xs font-semibold ${
                            isSelected
                              ? "border-[#14366b] bg-[#14366b] text-white"
                              : "border-[#141413] bg-[#f9f8f5] text-[#141413]"
                          }`}
                        >
                          {item.item_id}
                        </button>
                      </td>

                      <td className="px-3 py-2.5 align-top">
                        <div className="text-xs font-semibold text-[#141413]">
                          {item.title}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.linked_clause_ids.map((cid) => (
                            <span
                              key={cid}
                              className="border border-[#cfccc2] bg-[#f9f8f5] px-1.5 py-0.5 font-mono-tech text-[10px] text-[#4a4945]"
                            >
                              {cid}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 align-top">
                        <div className="flex flex-col items-start gap-1">
                          <ChecklistStatusBadge status={item.status} />
                          {item.needs_human_review ? (
                            <HumanReviewBadge compact />
                          ) : null}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 text-right align-top font-mono-tech text-xs text-[#4a4945]">
                        {item.audit_trail.length}
                      </td>
                    </tr>
                  );
                })}
                {filteredItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-6 text-center text-xs text-[#6c6a64]"
                    >
                      No checklist items match this filter.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right Sticky Inspector Panel */}
      <div className="lg:col-span-5">
        {activeItem ? (
          <aside
            aria-label="Checklist item inspector"
            className="panel-frame brutal-shadow-sm sticky top-4 space-y-4 p-4"
          >
            {/* Inspector Header */}
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#141413] pb-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="border border-[#141413] bg-[#141413] px-2 py-0.5 font-mono-tech text-xs font-semibold text-white">
                    {activeItem.item_id}
                  </span>
                  <ChecklistStatusBadge status={activeItem.status} />
                  {activeItem.needs_human_review ? <HumanReviewBadge /> : null}
                </div>
                <h3 className="pt-1 text-sm font-bold text-[#141413]">
                  {activeItem.title}
                </h3>
              </div>
            </div>

            {/* Description & Linked Clauses */}
            <div className="space-y-2.5 text-xs">
              <p className="leading-relaxed text-[#141413]">
                {activeItem.description}
              </p>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono-tech text-[11px] font-semibold uppercase text-[#4a4945]">
                  Linked Clauses:
                </span>
                {activeItem.linked_clause_ids.map((cid) => (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => onInspectClause(cid)}
                    className="inline-flex items-center gap-1 border border-[#141413] bg-[#f9f8f5] px-2 py-0.5 font-mono-tech text-[11px] font-medium text-[#141413] hover:bg-[#eae8e0]"
                  >
                    {cid}
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>

            {/* Sign-Off / Status Transition Action Box */}
            <div className="border border-[#141413] bg-[#f9f8f5] p-3 space-y-2.5">
              <label
                htmlFor="reviewer-signoff-note"
                className="block font-mono-tech text-[11px] font-semibold uppercase tracking-wide text-[#141413]"
              >
                Reviewer Action &amp; Sign-Off Note
              </label>
              <input
                id="reviewer-signoff-note"
                type="text"
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="e.g. Updated BG draft to INR 8 Cr / 150 days"
                className="w-full border border-[#141413] bg-white px-2.5 py-1.5 text-xs text-[#141413]"
              />
              <div className="flex flex-wrap items-center gap-2">
                {activeItem.status !== "VERIFIED" || activeItem.needs_human_review ? (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() =>
                      onUpdateItemStatus(
                        activeItem.item_id,
                        "VERIFIED",
                        reviewNote.trim() ||
                          "Verified and aligned bid compliance documents with amendment.",
                      )
                    }
                    className="btn-industrial-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark Re-Verified
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() =>
                      onUpdateItemStatus(
                        activeItem.item_id,
                        "NEEDS_REREVIEW",
                        reviewNote.trim() ||
                          "Manually flagged by reviewer for compliance re-check.",
                      )
                    }
                    className="btn-industrial-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 text-[#c82829]" aria-hidden="true" />
                    Flag for Re-Review
                  </button>
                )}

                {activeItem.status === "VERIFIED" && !activeItem.needs_human_review ? (
                  <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-[#0f6b46]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Current &amp; Signed Off
                  </span>
                ) : null}
              </div>
            </div>

            {/* Chronological Audit Trail */}
            <div className="space-y-2.5 border-t border-[#cfccc2] pt-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wide text-[#141413]">
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  Audit Trail ({activeItem.audit_trail.length})
                </span>
              </div>

              {activeItem.audit_trail.length === 0 ? (
                <p className="border border-[#cfccc2] bg-[#f9f8f5] p-3 text-xs text-[#6c6a64]">
                  No amendment mutations recorded on this item yet.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {[...activeItem.audit_trail]
                    .reverse()
                    .map((entry: AuditTrailEntry, idx: number) => (
                      <div
                        key={`${entry.timestamp}-${entry.amendment_id}-${idx}`}
                        className="border border-[#141413] bg-white p-3 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cfccc2] pb-2">
                          <div className="flex items-center gap-1.5">
                            <span className="border border-[#141413] bg-[#eae8e0] px-1.5 py-0.5 font-mono-tech text-[11px] font-semibold">
                              {entry.amendment_id}
                            </span>
                            <ChangeTypeBadge type={entry.change_type} />
                          </div>
                          <ConfidenceMeter score={entry.confidence_score} />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 font-mono-tech text-[11px]">
                          <span className="border border-[#cfccc2] bg-[#f9f8f5] px-1.5 py-0.5 text-[#4a4945]">
                            {entry.previous_status}
                          </span>
                          <ArrowRight className="h-3 w-3 text-[#141413]" aria-hidden="true" />
                          <span
                            className={`border px-1.5 py-0.5 font-semibold ${
                              entry.new_status === "VERIFIED"
                                ? "border-[#0f6b46] bg-[#e7f4ee] text-[#0f6b46]"
                                : "border-[#c82829] bg-[#fdecec] text-[#c82829]"
                            }`}
                          >
                            {entry.new_status}
                          </span>
                          <span className="ml-auto text-[10px] text-[#6c6a64]">
                            {formatTimestamp(entry.timestamp)}
                          </span>
                        </div>

                        <p className="text-[#141413]">
                          <strong className="font-semibold">Delta:</strong>{" "}
                          {entry.delta_summary}
                        </p>
                        <p className="text-[#14366b]">
                          <strong className="font-semibold">Action:</strong>{" "}
                          {entry.action_required}
                        </p>
                        {entry.review_reason ? (
                          <p className="border border-[#c82829] bg-[#fdecec] px-2 py-1 text-[11px] text-[#8f1819]">
                            <strong>Review Flag:</strong> {entry.review_reason}
                          </p>
                        ) : null}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </aside>
        ) : null}
      </div>
    </section>
  );
}
