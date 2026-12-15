"""
Generate realistic demo PDFs in demo_data/ using PyMuPDF (fitz):
  - demo_data/sample_tender.pdf
  - demo_data/sample_corrigendum.pdf
"""

from __future__ import annotations

from pathlib import Path

import fitz  # PyMuPDF

DEMO_DIR = Path(__file__).resolve().parent / "demo_data"

TENDER_PAGES = [
    """RAJASTHAN RENEWABLE ENERGY CORPORATION LIMITED (RRECL)
Request for Selection (RfS) No: RRECL/BESS/2026/TN-014
Supply, Installation & Commissioning of 100 MW / 200 MWh Grid-Connected BESS

Section III - Eligibility Criteria: Financial Turnover & Net Worth
The bidder must have an average annual financial turnover of at least INR 150 Crore over the preceding three (3) audited financial years (FY 2023-24, FY 2024-25, FY 2025-26) and a positive net worth of minimum INR 60 Crore as on 31 March 2026.

Clause 4.1: Earnest Money Deposit (EMD) & Bank Guarantee
Bidders shall submit an Earnest Money Deposit (EMD) of INR 5 Crore (Indian Rupees Five Crore only) in the form of an irrevocable Bank Guarantee from a Scheduled Commercial Bank, valid for 90 days beyond the original bid submission deadline.

Clause 4.2: Bid Validity Period
The submitted bid and price schedule shall remain valid and binding for a period of 120 days from the date of technical bid opening.
""",
    """Clause 5.3: Technical Qualification & BESS Standards
The bidder must have commissioned at least 50 MWh of utility-scale Lithium Iron Phosphate (LFP) Battery Energy Storage Systems in India during the last five years. Round Trip Efficiency (RTE) at AC terminals shall be >= 85%, and cells must conform to IEC 62619:2022. Grid-Forming (GFM) inverter capability is preferred but optional.

Clause 6.1: Bid Submission Deadline & Portal Upload
Completed technical and financial proposals must be uploaded on the state e-procurement portal on or before 20 May 2026 at 17:00 IST. Late submissions will be rejected automatically.
""",
]

CORRIGENDUM_PAGES = [
    """CORRIGENDUM NO. 1 TO RfS No: RRECL/BESS/2026/TN-014
Date: 04 May 2026

Amendment 1: Reference Clause 4.1 (Earnest Money Deposit & Bank Guarantee)
In Clause 4.1, the Earnest Money Deposit (EMD) amount is increased from INR 5 Crore to INR 8 Crore, and the Bank Guarantee validity period is extended from 90 days to 150 days beyond the bid submission deadline.

Amendment 2: Reference Clause 6.1 (Bid Submission Deadline)
In Clause 6.1, the final bid submission deadline on the e-procurement portal is hereby extended from 20 May 2026 at 17:00 IST to 15 June 2026 at 17:00 IST.

Amendment 3: Technical Requirement Update (Implicit Reference)
With respect to battery storage inverter performance and grid stability, Grid-Forming (GFM) inverter capability shall now be MANDATORY for all BESS units instead of optional, and minimum Round Trip Efficiency (RTE) is revised from 85% to 87% AC-AC.

Amendment 4: Clarification on Cybersecurity & Bid Validity Alignment
Regarding BMS cybersecurity certification (IEC 62443 or equivalent as decided by the authority) and any corresponding alignment of bid validity days, detailed compliance thresholds will be notified later in a subsequent addendum and remain subject to further review at the discretion of RRECL.
""",
]


def _write_pdf(path: Path, pages: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = fitz.open()
    for page_text in pages:
        page = doc.new_page()
        rect = fitz.Rect(50, 50, 545, 790)
        page.insert_textbox(rect, page_text, fontsize=10.5, fontname="helv")
    doc.save(str(path))
    doc.close()


def main() -> None:
    tender_path = DEMO_DIR / "sample_tender.pdf"
    corrigendum_path = DEMO_DIR / "sample_corrigendum.pdf"
    _write_pdf(tender_path, TENDER_PAGES)
    _write_pdf(corrigendum_path, CORRIGENDUM_PAGES)
    print(f"Generated: {tender_path}")
    print(f"Generated: {corrigendum_path}")


if __name__ == "__main__":
    main()
