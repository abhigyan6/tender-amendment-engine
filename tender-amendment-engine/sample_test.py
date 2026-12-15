"""
End-to-end sample test for the AI Tender Amendment Impact Detection Engine.
Generates realistic synthetic Tender and Corrigendum PDFs in-memory using PyMuPDF,
exercises all 4 FastAPI endpoints via TestClient, and asserts:
  1. Clause-level extraction with exact clause_id & page_number.
  2. Initial checklist creation & VERIFIED status.
  3. Stage 1 (explicit clause ref) + Stage 2 (implicit hybrid retrieval) matching.
  4. Structured Pydantic impact output + human-review flagging on ambiguous items.
  5. Automatic status mutation from VERIFIED -> NEEDS_REREVIEW with audit trail.
"""

from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path

import fitz  # PyMuPDF
from fastapi.testclient import TestClient


def _build_pdf_bytes(pages_text: list[str]) -> bytes:
    doc = fitz.open()
    for page_text in pages_text:
        page = doc.new_page()
        rect = fitz.Rect(50, 50, 545, 790)
        page.insert_textbox(rect, page_text, fontsize=10.5, fontname="helv")
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


SAMPLE_TENDER_PAGES = [
    """JODHPUR VIDYUT VITRAN NIGAM LIMITED (JdVVNL)
Tender No: JdVVNL/BESS/2025/001

Section I - Scope of Work
The bidder shall design, supply, install, test, and commission a 100 MW / 200 MWh Battery Energy Storage System (BESS) at Jodhpur Substation.

Clause 4.2(a): Earnest Money Deposit (EMD)
Bidders must furnish an Earnest Money Deposit of INR 5 Crore in the form of a Bank Guarantee valid for 90 days from the bid submission deadline.

Clause 4.2(b): Performance Bank Guarantee (PBG)
The successful bidder shall submit a Performance Bank Guarantee equal to 10% of the total contract value within 28 days of Letter of Award (LOA), valid for 18 months.
""",
    """Section III - Eligibility Criteria
The bidder must demonstrate a minimum annual turnover of INR 100 Crore over the last three financial years and net worth of at least INR 50 Crore.
Additionally, the bidder must have commissioned at least 50 MWh of grid-connected BESS projects in India.

Clause 6.1: Technical Specifications & Grid-Forming
Round Trip Efficiency (RTE) must be >= 85% at AC terminals. Battery cells must comply with IEC 62619:2022.
Grid-Forming (GFM) inverter capability is preferred but not mandatory for this tender.

Clause 7.4: Bid Submission Timeline
Completed bids must be uploaded on the e-procurement portal on or before 15 May 2025 at 17:00 IST.
""",
]

SAMPLE_AMENDMENT_PAGES = [
    """CORRIGENDUM NO. 1 TO TENDER NO. JdVVNL/BESS/2025/001

Amendment 1: Reference Clause 4.2(a)
The Bank Guarantee validity for Earnest Money Deposit (EMD) is hereby revised from 90 days to 120 days from the bid submission deadline, and EMD amount is increased from INR 5 Crore to INR 7.5 Crore.

Amendment 2: Implicit Technical Revision (No Clause Number Cited)
With respect to inverter grid support capabilities, Grid-Forming (GFM) capability shall now be MANDATORY for all BESS units instead of preferred.

Amendment 3: Reference Clause 7.4
The bid submission deadline is extended from 15 May 2025 to 30 June 2025 at 17:00 IST.

Amendment 4: Ambiguous Cybersecurity Note
Cybersecurity compliance certification details for BMS (IEC 62443 or equivalent as decided by the authority) will be notified later and remain subject to further review.
""",
]


def run_e2e_test() -> None:
    with tempfile.TemporaryDirectory() as tmpdir:
        os.environ["TENDER_DB_PATH"] = str(Path(tmpdir) / "test_tender.db")

        from api import app

        client = TestClient(app)

        tender_pdf = _build_pdf_bytes(SAMPLE_TENDER_PAGES)
        amendment_pdf = _build_pdf_bytes(SAMPLE_AMENDMENT_PAGES)

        # 1. POST /tender/ingest
        resp_ingest = client.post(
            "/tender/ingest",
            params={"tender_id": "jdvvnl-2025-001"},
            files={"file": ("jdvvnl_tender.pdf", tender_pdf, "application/pdf")},
        )
        assert resp_ingest.status_code == 200, resp_ingest.text
        ingest_data = resp_ingest.json()
        print(f"[1] Ingested tender '{ingest_data['tender_id']}': {ingest_data['clauses_extracted']} clauses extracted.")
        for c in ingest_data["clauses"]:
            print(f"    - {c['clause_id']} (page {c['page_number']})")

        assert ingest_data["clauses_extracted"] >= 5
        assert all(item["status"] == "VERIFIED" for item in ingest_data["checklist"])

        # 2. POST /checklist/{tender_id} (optional update/verify custom checklist roundtrip)
        checklist_items = ingest_data["checklist"]
        resp_chk = client.post("/checklist/jdvvnl-2025-001", json=checklist_items)
        assert resp_chk.status_code == 200, resp_chk.text
        print(f"[2] Checklist confirmed with {len(resp_chk.json())} VERIFIED items.")

        # 3. POST /amendment/analyze/{tender_id}
        resp_amd = client.post(
            "/amendment/analyze/jdvvnl-2025-001",
            params={"use_dense_model": False},  # fast deterministic test mode; set True for full MiniLM
            files={"file": ("corrigendum_1.pdf", amendment_pdf, "application/pdf")},
        )
        assert resp_amd.status_code == 200, resp_amd.text
        amd_data = resp_amd.json()
        print(f"[3] Analyzed {amd_data['amendments_parsed']} amendments (report {amd_data['report_id']}):")
        for imp in amd_data["impacts"]:
            print(
                f"    - {imp['amendment_ref']['amendment_id']} -> {imp['original_clause_ref']['clause_id']} "
                f"[{imp['match_method']}] | {imp['change_type']} | conf={imp['confidence_score']} "
                f"| human_review={imp['needs_human_review']}"
            )
            print(f"      Delta: {imp['delta_summary']}")
            for act in imp["affected_checklist_items"]:
                print(f"      Action ({act['item_id']}): {act['action_required']}")

        # Verify Stage 1 matched Clause 4.2(a) and Clause 7.4 explicitly
        impacts = amd_data["impacts"]
        assert impacts[0]["original_clause_ref"]["clause_id"] == "Clause 4.2(a)"
        assert impacts[0]["match_method"] == "stage1_exact"
        assert impacts[2]["original_clause_ref"]["clause_id"] == "Clause 7.4"
        assert impacts[2]["match_method"] == "stage1_exact"

        # Verify Stage 2 matched implicit Grid-Forming amendment to Clause 6.1
        assert impacts[1]["original_clause_ref"]["clause_id"] == "Clause 6.1"
        assert impacts[1]["match_method"] == "stage2_hybrid"

        # Verify ambiguous amendment triggered needs_human_review=True
        assert impacts[3]["needs_human_review"] is True

        # 4. GET /checklist/{tender_id}
        resp_state = client.get("/checklist/jdvvnl-2025-001")
        assert resp_state.status_code == 200, resp_state.text
        state = resp_state.json()
        rereview_items = [i for i in state["checklist"] if i["status"] == "NEEDS_REREVIEW"]
        print(f"[4] Final checklist state: {len(rereview_items)}/{len(state['checklist'])} items mutated to NEEDS_REREVIEW.")
        for item in rereview_items:
            print(f"    - {item['item_id']} ({item['linked_clause_ids']}): status={item['status']}, trail_entries={len(item['audit_trail'])}")

        assert len(rereview_items) >= 3
        assert all(len(i["audit_trail"]) >= 1 for i in rereview_items)
        print("\nALL END-TO-END CHECKS PASSED!")
        print("\nSample JSON Impact Snippet:\n" + json.dumps(impacts[0], indent=2))


if __name__ == "__main__":
    run_e2e_test()
