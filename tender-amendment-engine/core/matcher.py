from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Optional

import numpy as np
from rank_bm25 import BM25Okapi

from core.models import AmendmentItem, TenderClause

try:
    import faiss  # type: ignore

    HAS_FAISS = True
except Exception:
    HAS_FAISS = False


_EMBEDDER = None
_EMBEDDER_TRIED = False


def get_embedder():
    """Lazily load sentence-transformers all-MiniLM-L6-v2 (reusing repo's model choice)."""
    global _EMBEDDER, _EMBEDDER_TRIED
    if _EMBEDDER_TRIED:
        return _EMBEDDER
    _EMBEDDER_TRIED = True
    try:
        from sentence_transformers import SentenceTransformer

        _EMBEDDER = SentenceTransformer("all-MiniLM-L6-v2")
    except Exception:
        _EMBEDDER = None
    return _EMBEDDER


def _tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


def _normalize_ref(ref: str) -> str:
    ref = ref.lower().strip()
    ref = re.sub(r"\s+", " ", ref)
    return ref


def _extract_core_identifier(label: str) -> str:
    """Extract e.g. '4.2(b)' from 'Clause 4.2(b)' or 'iii' from 'Section III - Eligibility'."""
    s = label.lower().strip()
    s = re.sub(
        r"^(?:sub-?clause|clause|section|para(?:graph)?|article|schedule|annexure)\s+",
        "",
        s,
    )
    # Stop before ' - Title' if present
    s = re.split(r"\s+[-–—:]\s+", s, maxsplit=1)[0].strip()
    return s


def _extract_all_refs(item: AmendmentItem) -> list[str]:
    refs: list[str] = []
    if item.referenced_clause_hint:
        refs.append(item.referenced_clause_hint)
    pattern = re.compile(
        r"\b(?:Sub-?[Cc]lause|Clause|Section|Para(?:graph)?|Article|Schedule|Annexure)"
        r"\s+(?:[IVXLCDM]+|\d+(?:[.\-]\d+)*)(?:\([a-zA-Z0-9]+\))*",
        re.IGNORECASE,
    )
    for m in pattern.finditer(item.raw_text):
        val = re.sub(r"\s+", " ", m.group(0).strip())
        if val not in refs:
            refs.append(val)
    return refs


def _char_ngram_vectors(texts: list[str], vocab: Optional[dict[str, int]] = None):
    """Deterministic lightweight fallback embeddings if sentence-transformers cannot load."""
    def ngrams(t: str) -> list[str]:
        clean = re.sub(r"[^a-z0-9 ]+", " ", t.lower())
        words = clean.split()
        grams = list(words)
        for w in words:
            for i in range(max(0, len(w) - 2)):
                grams.append(w[i : i + 3])
        return grams

    if vocab is None:
        vocab = {}
        for t in texts:
            for g in ngrams(t):
                if g not in vocab:
                    vocab[g] = len(vocab)
    dim = max(len(vocab), 1)
    mat = np.zeros((len(texts), dim), dtype=np.float32)
    for row_idx, t in enumerate(texts):
        for g in ngrams(t):
            idx = vocab.get(g)
            if idx is not None:
                mat[row_idx, idx] += 1.0
        norm = np.linalg.norm(mat[row_idx])
        if norm > 0:
            mat[row_idx] /= norm
    return mat, vocab


@dataclass
class MatchCandidate:
    clause: TenderClause
    score: float
    bm25_score: float
    dense_score: float
    stage: str


@dataclass
class MatchResult:
    best_clause: Optional[TenderClause]
    candidates: list[MatchCandidate]
    match_method: str  # "stage1_exact" | "stage2_hybrid" | "none"
    confidence: float
    is_tie: bool


class HybridClauseMatcher:
    """
    2-stage hybrid matcher:
      - Stage 1: Exact / regex match on explicit clause or section references.
      - Stage 2: Hybrid retrieval (BM25 + dense vector similarity via FAISS/numpy).
    """

    def __init__(self, clauses: list[TenderClause], use_dense_model: bool = True) -> None:
        self.clauses = clauses
        self.clause_texts = [f"{c.clause_id} {c.title}\n{c.text}".strip() for c in clauses]
        self.tokenized_corpus = [_tokenize(t) for t in self.clause_texts]
        self.bm25 = BM25Okapi(self.tokenized_corpus) if clauses else None

        self.embedder = get_embedder() if use_dense_model else None
        self.vocab: Optional[dict[str, int]] = None
        self.faiss_index = None
        self.embeddings = np.zeros((0, 1), dtype=np.float32)

        if clauses:
            if self.embedder is not None:
                embs = self.embedder.encode(self.clause_texts, normalize_embeddings=True)
                self.embeddings = np.asarray(embs, dtype=np.float32)
            else:
                self.embeddings, self.vocab = _char_ngram_vectors(self.clause_texts)

            if HAS_FAISS and self.embeddings.shape[0] > 0:
                dim = self.embeddings.shape[1]
                self.faiss_index = faiss.IndexFlatIP(dim)
                self.faiss_index.add(self.embeddings)

    def _dense_scores(self, query: str) -> np.ndarray:
        if not self.clauses:
            return np.zeros(0, dtype=np.float32)
        if self.embedder is not None:
            q_emb = self.embedder.encode([query], normalize_embeddings=True)
            q_vec = np.asarray(q_emb, dtype=np.float32)
        else:
            q_vec, _ = _char_ngram_vectors([query], vocab=self.vocab)

        if self.faiss_index is not None:
            # Search all clauses to keep alignment with BM25 scores
            scores, idxs = self.faiss_index.search(q_vec, len(self.clauses))
            out = np.zeros(len(self.clauses), dtype=np.float32)
            for s, idx in zip(scores[0], idxs[0]):
                if idx >= 0:
                    out[idx] = float(s)
            return out

        return (self.embeddings @ q_vec[0]).astype(np.float32)

    def _hybrid_rank(self, query: str, subset_indices: Optional[list[int]] = None) -> list[MatchCandidate]:
        if not self.clauses or self.bm25 is None:
            return []

        q_tokens = _tokenize(query)
        bm25_raw = np.asarray(self.bm25.get_scores(q_tokens), dtype=np.float32)
        dense_raw = self._dense_scores(query)

        bm25_max = float(np.max(bm25_raw)) if bm25_raw.size else 0.0
        bm25_norm = bm25_raw / bm25_max if bm25_max > 0 else np.zeros_like(bm25_raw)
        dense_norm = np.clip(dense_raw, 0.0, 1.0)

        w_dense = 0.55 if self.embedder is not None else 0.40
        w_bm25 = 1.0 - w_dense
        combined = w_bm25 * bm25_norm + w_dense * dense_norm

        indices = subset_indices if subset_indices is not None else list(range(len(self.clauses)))
        ranked = sorted(indices, key=lambda i: float(combined[i]), reverse=True)

        return [
            MatchCandidate(
                clause=self.clauses[i],
                score=float(combined[i]),
                bm25_score=float(bm25_norm[i]),
                dense_score=float(dense_norm[i]),
                stage="stage2_hybrid",
            )
            for i in ranked
        ]

    def match(self, amendment: AmendmentItem, top_k: int = 3) -> MatchResult:
        if not self.clauses:
            return MatchResult(
                best_clause=None,
                candidates=[],
                match_method="none",
                confidence=0.0,
                is_tie=False,
            )

        # ── Stage 1: Exact / Regex Reference Match ──────────────────────────────
        refs = _extract_all_refs(amendment)
        exact_indices: list[int] = []
        prefix_indices: list[int] = []

        for ref in refs:
            ref_norm = _normalize_ref(ref)
            ref_core = _extract_core_identifier(ref)
            for idx, clause in enumerate(self.clauses):
                cid_norm = _normalize_ref(clause.clause_id)
                cid_core = _extract_core_identifier(clause.clause_id)

                if cid_norm == ref_norm or (ref_core and cid_core == ref_core):
                    if idx not in exact_indices:
                        exact_indices.append(idx)
                elif ref_core and cid_core.startswith(ref_core) and (
                    len(cid_core) == len(ref_core) or cid_core[len(ref_core)] in ".("
                ):
                    if idx not in prefix_indices:
                        prefix_indices.append(idx)

        if len(exact_indices) == 1:
            c = self.clauses[exact_indices[0]]
            cand = MatchCandidate(
                clause=c, score=0.98, bm25_score=1.0, dense_score=1.0, stage="stage1_exact"
            )
            return MatchResult(
                best_clause=c,
                candidates=[cand],
                match_method="stage1_exact",
                confidence=0.98,
                is_tie=False,
            )

        stage1_pool = exact_indices or prefix_indices
        if stage1_pool:
            if len(stage1_pool) == 1:
                c = self.clauses[stage1_pool[0]]
                cand = MatchCandidate(
                    clause=c, score=0.94, bm25_score=1.0, dense_score=1.0, stage="stage1_exact"
                )
                return MatchResult(
                    best_clause=c,
                    candidates=[cand],
                    match_method="stage1_exact",
                    confidence=0.94,
                    is_tie=False,
                )
            # Multiple sub-clauses match the explicit prefix; use Stage 2 to disambiguate
            ranked = self._hybrid_rank(amendment.raw_text, subset_indices=stage1_pool)
            top = ranked[:top_k]
            is_tie = len(top) >= 2 and (top[0].score - top[1].score) < 0.05
            conf = 0.70 if is_tie else 0.90
            return MatchResult(
                best_clause=top[0].clause,
                candidates=top,
                match_method="stage1_exact",
                confidence=conf,
                is_tie=is_tie,
            )

        # ── Stage 2: Implicit Reference Hybrid Retrieval (BM25 + Dense) ─────────
        ranked = self._hybrid_rank(amendment.raw_text)
        top = ranked[:top_k]
        if not top or top[0].score < 0.15:
            return MatchResult(
                best_clause=top[0].clause if top else None,
                candidates=top,
                match_method="none",
                confidence=round(top[0].score, 3) if top else 0.0,
                is_tie=False,
            )

        is_tie = len(top) >= 2 and (top[0].score - top[1].score) < 0.04 and top[1].score > 0.30
        # Calibrate confidence in [0.45, 0.92] from hybrid retrieval score
        conf = round(min(0.92, max(0.45, 0.35 + 0.65 * top[0].score)), 3)
        if is_tie:
            conf = min(conf, 0.70)

        return MatchResult(
            best_clause=top[0].clause,
            candidates=top,
            match_method="stage2_hybrid",
            confidence=conf,
            is_tie=is_tie,
        )
