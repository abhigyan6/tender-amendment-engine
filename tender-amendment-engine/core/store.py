from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator, Optional

from core.models import (
    AmendmentImpact,
    AuditTrailEntry,
    ChecklistItem,
    TenderClause,
)

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "tender_engine.db"


def get_db_path() -> Path:
    env_path = os.environ.get("TENDER_DB_PATH")
    return Path(env_path) if env_path else DEFAULT_DB_PATH


@contextmanager
def _connect(db_path: Optional[Path] = None) -> Iterator[sqlite3.Connection]:
    path = db_path or get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


def init_db(db_path: Optional[Path] = None) -> None:
    with _connect(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS tenders (
                tender_id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                created_at TEXT NOT NULL,
                clauses_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS checklists (
                tender_id TEXT PRIMARY KEY,
                updated_at TEXT NOT NULL,
                items_json TEXT NOT NULL,
                FOREIGN KEY (tender_id) REFERENCES tenders(tender_id)
            );

            CREATE TABLE IF NOT EXISTS amendment_reports (
                report_id TEXT PRIMARY KEY,
                tender_id TEXT NOT NULL,
                filename TEXT NOT NULL,
                created_at TEXT NOT NULL,
                impacts_json TEXT NOT NULL,
                FOREIGN KEY (tender_id) REFERENCES tenders(tender_id)
            );
            """
        )
        conn.commit()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def save_tender(
    tender_id: str,
    filename: str,
    clauses: list[TenderClause],
    db_path: Optional[Path] = None,
) -> None:
    init_db(db_path)
    payload = json.dumps([c.model_dump() for c in clauses], ensure_ascii=False)
    with _connect(db_path) as conn:
        conn.execute(
            """
            INSERT INTO tenders (tender_id, filename, created_at, clauses_json)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(tender_id) DO UPDATE SET
                filename = excluded.filename,
                created_at = excluded.created_at,
                clauses_json = excluded.clauses_json
            """,
            (tender_id, filename, _utc_now(), payload),
        )
        conn.commit()


def get_tender(tender_id: str, db_path: Optional[Path] = None) -> Optional[dict[str, Any]]:
    init_db(db_path)
    with _connect(db_path) as conn:
        row = conn.execute(
            "SELECT tender_id, filename, created_at, clauses_json FROM tenders WHERE tender_id = ?",
            (tender_id,),
        ).fetchone()
    if row is None:
        return None
    clauses = [TenderClause(**item) for item in json.loads(row["clauses_json"])]
    return {
        "tender_id": row["tender_id"],
        "filename": row["filename"],
        "created_at": row["created_at"],
        "clauses": clauses,
    }


def save_checklist(
    tender_id: str,
    items: list[ChecklistItem],
    db_path: Optional[Path] = None,
) -> None:
    init_db(db_path)
    payload = json.dumps([i.model_dump() for i in items], ensure_ascii=False)
    with _connect(db_path) as conn:
        conn.execute(
            """
            INSERT INTO checklists (tender_id, updated_at, items_json)
            VALUES (?, ?, ?)
            ON CONFLICT(tender_id) DO UPDATE SET
                updated_at = excluded.updated_at,
                items_json = excluded.items_json
            """,
            (tender_id, _utc_now(), payload),
        )
        conn.commit()


def get_checklist(tender_id: str, db_path: Optional[Path] = None) -> list[ChecklistItem]:
    init_db(db_path)
    with _connect(db_path) as conn:
        row = conn.execute(
            "SELECT items_json FROM checklists WHERE tender_id = ?",
            (tender_id,),
        ).fetchone()
    if row is None:
        return []
    return [ChecklistItem(**item) for item in json.loads(row["items_json"])]


def save_amendment_report(
    report_id: str,
    tender_id: str,
    filename: str,
    impacts: list[AmendmentImpact],
    db_path: Optional[Path] = None,
) -> None:
    init_db(db_path)
    payload = json.dumps([imp.model_dump() for imp in impacts], ensure_ascii=False)
    with _connect(db_path) as conn:
        conn.execute(
            """
            INSERT INTO amendment_reports (report_id, tender_id, filename, created_at, impacts_json)
            VALUES (?, ?, ?, ?, ?)
            """,
            (report_id, tender_id, filename, _utc_now(), payload),
        )
        conn.commit()


def get_amendment_reports(tender_id: str, db_path: Optional[Path] = None) -> list[dict[str, Any]]:
    init_db(db_path)
    with _connect(db_path) as conn:
        rows = conn.execute(
            """
            SELECT report_id, tender_id, filename, created_at, impacts_json
            FROM amendment_reports
            WHERE tender_id = ?
            ORDER BY created_at DESC
            """,
            (tender_id,),
        ).fetchall()
    return [
        {
            "report_id": r["report_id"],
            "tender_id": r["tender_id"],
            "filename": r["filename"],
            "created_at": r["created_at"],
            "impacts": [AmendmentImpact(**imp) for imp in json.loads(r["impacts_json"])],
        }
        for r in rows
    ]


def apply_impacts_to_checklist(
    tender_id: str,
    impacts: list[AmendmentImpact],
    db_path: Optional[Path] = None,
) -> list[ChecklistItem]:
    """
    Mutate affected checklist items in SQLite:
    - Any VERIFIED affected item transitions to NEEDS_REREVIEW.
    - All affected items receive an AuditTrailEntry and propagate needs_human_review.
    """
    items = get_checklist(tender_id, db_path=db_path)
    items_by_id = {item.item_id: item for item in items}
    now = _utc_now()

    for impact in impacts:
        for action in impact.affected_checklist_items:
            item = items_by_id.get(action.item_id)
            if item is None:
                continue

            prev_status = item.status
            if item.status == "VERIFIED":
                item.status = "NEEDS_REREVIEW"
            if impact.needs_human_review:
                item.needs_human_review = True

            entry = AuditTrailEntry(
                timestamp=now,
                amendment_id=impact.amendment_ref.amendment_id,
                change_type=impact.change_type,
                previous_status=prev_status,
                new_status=item.status,
                delta_summary=impact.delta_summary,
                action_required=action.action_required,
                confidence_score=impact.confidence_score,
                needs_human_review=impact.needs_human_review,
                review_reason=impact.review_reason,
                original_clause_ref=impact.original_clause_ref,
                amendment_ref=impact.amendment_ref,
            )
            item.audit_trail.append(entry)

    save_checklist(tender_id, items, db_path=db_path)
    return items
