import { AlertTriangle, CheckCircle2, Clock, FileWarning, Sparkles } from "lucide-react";
import type { ChangeType, ChecklistStatus } from "../types";

export function ChecklistStatusBadge({ status }: { status: ChecklistStatus }) {
  if (status === "VERIFIED") {
    return (
      <span className="inline-flex items-center gap-1.5 border border-[#0f6b46] bg-[#e7f4ee] px-2 py-0.5 font-mono-tech text-[11px] font-semibold tracking-wide text-[#0f6b46] uppercase">
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        VERIFIED
      </span>
    );
  }
  if (status === "NEEDS_REREVIEW") {
    return (
      <span className="inline-flex items-center gap-1.5 border border-[#c82829] bg-[#fdecec] px-2 py-0.5 font-mono-tech text-[11px] font-semibold tracking-wide text-[#c82829] uppercase">
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
        NEEDS RE-REVIEW
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 border border-[#6c6a64] bg-[#eae8e0] px-2 py-0.5 font-mono-tech text-[11px] font-semibold tracking-wide text-[#4a4945] uppercase">
      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
      PENDING
    </span>
  );
}

export function ChangeTypeBadge({ type }: { type: ChangeType }) {
  const styles: Record<ChangeType, string> = {
    MODIFIED: "border-[#1d4ed8] bg-[#eef4ff] text-[#1d4ed8]",
    ADDED: "border-[#0f6b46] bg-[#e7f4ee] text-[#0f6b46]",
    DELETED: "border-[#c82829] bg-[#fdecec] text-[#c82829]",
    CLARIFIED: "border-[#9a5b00] bg-[#fef6e6] text-[#9a5b00]",
  };

  return (
    <span
      className={`inline-flex items-center border px-2 py-0.5 font-mono-tech text-[11px] font-semibold tracking-wide uppercase ${styles[type]}`}
    >
      {type}
    </span>
  );
}

export function MatchMethodBadge({ method }: { method: string | null }) {
  if (method === "stage1_exact") {
    return (
      <span className="inline-flex items-center border border-[#141413] bg-[#ffffff] px-2 py-0.5 font-mono-tech text-[11px] font-medium text-[#141413]">
        STAGE 1 · EXACT REF
      </span>
    );
  }
  if (method === "stage2_hybrid") {
    return (
      <span className="inline-flex items-center border border-[#14366b] bg-[#eef4ff] px-2 py-0.5 font-mono-tech text-[11px] font-medium text-[#14366b]">
        STAGE 2 · BM25 + DENSE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center border border-[#c82829] bg-[#fdecec] px-2 py-0.5 font-mono-tech text-[11px] font-medium text-[#c82829]">
      UNMATCHED
    </span>
  );
}

export function HumanReviewBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 border border-[#c82829] bg-[#c82829] px-2 py-0.5 font-mono-tech text-[11px] font-semibold tracking-wide text-white uppercase">
      <FileWarning className="h-3 w-3 shrink-0" aria-hidden="true" />
      {compact ? "REVIEW" : "HUMAN REVIEW"}
    </span>
  );
}

export function ProviderBadge({ provider }: { provider: string }) {
  const isLlm = provider && provider !== "heuristic";
  return (
    <span
      className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono-tech text-[11px] uppercase ${
        isLlm
          ? "border-[#141413] bg-[#eae8e0] text-[#141413]"
          : "border-[#cfccc2] bg-[#f9f8f5] text-[#4a4945]"
      }`}
    >
      {isLlm ? <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" /> : null}
      {provider || "heuristic"}
    </span>
  );
}

export function ConfidenceMeter({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const barColor =
    score >= 0.85
      ? "bg-[#0f6b46]"
      : score >= 0.75
        ? "bg-[#14366b]"
        : "bg-[#c82829]";

  return (
    <div className="inline-flex items-center gap-2" title={`Confidence score: ${score.toFixed(3)}`}>
      <div className="h-2 w-16 border border-[#141413] bg-[#eae8e0]">
        <div className={`h-full ${barColor}`} style={{ width: `${Math.max(4, pct)}%` }} />
      </div>
      <span className="font-mono-tech text-[11px] font-semibold text-[#141413]">
        {pct}%
      </span>
    </div>
  );
}
