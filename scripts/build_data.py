#!/usr/bin/env python3
"""Build CareGap NG star-schema CSV tables from official raw data files.

All values come strictly from downloaded official sources. Missing values are
written as empty strings ("") and never replaced with zero or estimates.
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
import subprocess
from pathlib import Path
from typing import Any

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw"
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

# Canonical 36 states + FCT (matching NBS Demographic Bulletin 2023 & project-state-money)
CANONICAL_STATES: list[tuple[str, str, str]] = [
    ("NG-AB", "Abia", "South East"),
    ("NG-AD", "Adamawa", "North East"),
    ("NG-AK", "Akwa Ibom", "South South"),
    ("NG-AN", "Anambra", "South East"),
    ("NG-BA", "Bauchi", "North East"),
    ("NG-BY", "Bayelsa", "South South"),
    ("NG-BE", "Benue", "North Central"),
    ("NG-BO", "Borno", "North East"),
    ("NG-CR", "Cross River", "South South"),
    ("NG-DE", "Delta", "South South"),
    ("NG-EB", "Ebonyi", "South East"),
    ("NG-ED", "Edo", "South South"),
    ("NG-EK", "Ekiti", "South West"),
    ("NG-EN", "Enugu", "South East"),
    ("NG-FC", "FCT", "North Central"),
    ("NG-GO", "Gombe", "North East"),
    ("NG-IM", "Imo", "South East"),
    ("NG-JI", "Jigawa", "North West"),
    ("NG-KD", "Kaduna", "North West"),
    ("NG-KN", "Kano", "North West"),
    ("NG-KT", "Katsina", "North West"),
    ("NG-KE", "Kebbi", "North West"),
    ("NG-KO", "Kogi", "North Central"),
    ("NG-KW", "Kwara", "North Central"),
    ("NG-LA", "Lagos", "South West"),
    ("NG-NA", "Nasarawa", "North Central"),
    ("NG-NI", "Niger", "North Central"),
    ("NG-OG", "Ogun", "South West"),
    ("NG-ON", "Ondo", "South West"),
    ("NG-OS", "Osun", "South West"),
    ("NG-OY", "Oyo", "South West"),
    ("NG-PL", "Plateau", "North Central"),
    ("NG-RI", "Rivers", "South South"),
    ("NG-SO", "Sokoto", "North West"),
    ("NG-TA", "Taraba", "North East"),
    ("NG-YO", "Yobe", "North East"),
    ("NG-ZA", "Zamfara", "North West"),
]

STATE_TO_CODE = {name: code for code, name, _ in CANONICAL_STATES}
STATE_ALIASES = {
    "fct": "FCT",
    "federal capital territory": "FCT",
    "fct abuja": "FCT",
    "abuja": "FCT",
    "akwa-ibom": "Akwa Ibom",
    "akwa ibom": "Akwa Ibom",
    "cross-river": "Cross River",
    "cross river": "Cross River",
    "nassarawa": "Nasarawa",
}

# JAR 2026 Report (Nov 2026), Figure 175 (PDF p. 289 / Report p. 253):
# "Health Insurance Coverage Status by State by Program as of Q3 2026"
# Verified exact sum = 24,098,965 (matches Table 19.4 headline: 24,098,965).
JAR_2026_Q3_ENROLMENT: dict[str, int] = {
    "Abia": 329434,
    "Adamawa": 373531,
    "Akwa Ibom": 209146,
    "Anambra": 562707,
    "Bauchi": 343485,
    "Bayelsa": 398632,
    "Benue": 299800,
    "Borno": 317632,
    "Cross River": 282020,
    "Delta": 3136595,
    "Ebonyi": 269368,
    "Edo": 460359,
    "Ekiti": 1166512,
    "Enugu": 400454,
    "FCT": 960936,
    "Gombe": 660773,
    "Imo": 349737,
    "Jigawa": 762924,
    "Kaduna": 1130819,
    "Kano": 1455179,
    "Katsina": 623315,
    "Kebbi": 297499,
    "Kogi": 400364,
    "Kwara": 292330,
    "Lagos": 3399376,
    "Nasarawa": 458940,
    "Niger": 472183,
    "Ogun": 457696,
    "Ondo": 406127,
    "Osun": 515785,
    "Oyo": 623219,
    "Plateau": 514079,
    "Rivers": 532367,
    "Sokoto": 349792,
    "Taraba": 216246,
    "Yobe": 395917,
    "Zamfara": 273687,
}

# NHIA Official Q3 2025 State Enrolment Table (Slide6.jpg):
# "Status of Health Insurance Enrolment Coverage by States as of Q3 2025"
# Verified exact sum = 21,101,156 (matches published Total: 21,101,156).
NHIA_2025_Q3_ENROLMENT: dict[str, int] = {
    "Abia": 224140,
    "Adamawa": 364432,
    "Akwa Ibom": 263233,
    "Anambra": 463098,
    "Bauchi": 270058,
    "Bayelsa": 296129,
    "Benue": 249144,
    "Borno": 264747,
    "Cross River": 231036,
    "Delta": 2835209,
    "Ebonyi": 251884,
    "Edo": 543653,
    "Ekiti": 630043,
    "Enugu": 405347,
    "FCT": 922914,
    "Gombe": 318011,
    "Imo": 708348,
    "Jigawa": 608256,
    "Kaduna": 955460,
    "Kano": 1175346,
    "Katsina": 607830,
    "Kebbi": 240100,
    "Kogi": 330574,
    "Kwara": 321802,
    "Lagos": 2782958,
    "Nasarawa": 376343,
    "Niger": 421164,
    "Ogun": 433687,
    "Ondo": 409654,
    "Osun": 552589,
    "Oyo": 616263,
    "Plateau": 415901,
    "Rivers": 509984,
    "Sokoto": 310075,
    "Taraba": 211272,
    "Yobe": 346171,
    "Zamfara": 234301,
}


def norm_state(raw: str | None) -> str:
    if not raw:
        return ""
    s = re.sub(r"\s+", " ", str(raw).strip())
    s = re.sub(r"\s+state$", "", s, flags=re.IGNORECASE)
    key = s.lower()
    if key in STATE_ALIASES:
        return STATE_ALIASES[key]
    for _, canonical, _ in CANONICAL_STATES:
        if canonical.lower() == key:
            return canonical
    raise ValueError(f"Unmapped state name: {raw!r}")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def write_csv(path: Path, fieldnames: list[str], rows: list[dict[str, Any]]) -> None:
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames, lineterminator="\n")
        w.writeheader()
        for r in rows:
            clean = {k: ("" if r.get(k) is None else r.get(k)) for k in fieldnames}
            w.writerow(clean)


def canonical_lga_id(state_code: str, lga: str) -> str:
    return f"{state_code}-{re.sub(r'[^A-Z0-9]+', '_', lga.upper()).strip('_')}"


def build_manifest() -> None:
    entries = [
        {
            "source_name": "WHO Africa RDHUB Harmonised Facility List (Nigeria GeoJSON)",
            "file_name": "who_rdhub_harmonized_NGA.geojson",
            "source_url": "https://data.afro.who.int/app-gold/api/ang/en/facilities/harmonized/NGA",
            "download_date": "2026-12-24",
            "status": "downloaded",
            "notes": "Primary facility dataset (directory: https://data.afro.who.int/home/analytics/facility-explorer/directory/NGA). Published 2026-12-09. Returns 19,618 located GeoJSON records.",
        },
        {
            "source_name": "WHO Africa RDHUB Harmonised Facility List (Country Summary JSON)",
            "file_name": "who_rdhub_harmonized_countries.json",
            "source_url": "https://data.afro.who.int/app-gold/api/ang/en/facilities/harmonized/countries",
            "download_date": "2026-12-24",
            "status": "downloaded",
            "notes": "Published RDHUB headline for Nigeria: 20,732 total facilities, 19,618 with coordinates (1,114 without coordinates omitted from GeoJSON API).",
        },
        {
            "source_name": "NBS Demographic Bulletin 2023 State Projections",
            "file_name": "Demographic_Bulletin_2023_Datasheet.xlsx",
            "source_url": "https://microdata.nigerianstat.gov.ng/index.php/catalog/182/download/1395",
            "download_date": "2026-12-24",
            "status": "downloaded",
            "notes": "Annex 3: Projected Population 2023 by state (36 states + FCT, total 221,250,127). Used as per-person baseline.",
        },
        {
            "source_name": "BudgIT Nigeria Subnational Health Expenditure Report (H1 2026)",
            "file_name": "BudgIT_Subnational_Health_Expenditure_Report_2026.pdf",
            "source_url": "https://budgit.org/wp-content/uploads/2026/11/SubnationalReport.pdf",
            "download_date": "2026-12-24",
            "status": "downloaded",
            "notes": "Published Nov 2026. Table 5 (PDF pp. 24-26) provides approved 2026 health budgets (N3.07tn across 34 states) and H1 2026 actual health spending (N621.34bn across 34 states; Osun & Rivers blank as of Aug 2026; FCT not covered).",
        },
        {
            "source_name": "Joint Annual Review (JAR) 2026 Statistical Book",
            "file_name": "JAR_2026_Report.pdf",
            "source_url": "https://nigeriahealthwatch.com/wp-content/uploads/2026/11/JAR-2026.pdf",
            "download_date": "2026-12-24",
            "status": "downloaded",
            "notes": "Figure 175 & Table 19.4 (PDF p. 289 / Report p. 253) provide Q3 2026 state health insurance enrolment across all 36 states + FCT (exact total: 24,098,965).",
        },
        {
            "source_name": "NHIA Q3 2025 State Enrolment Coverage Table",
            "file_name": "NHIA_Q3_2025_Enrolment_Slide6.jpg",
            "source_url": "https://www.nhia.gov.ng/wp-content/uploads/2025/10/Slide6.jpg",
            "download_date": "2026-12-24",
            "status": "downloaded",
            "notes": "Secondary historical reference for Q3 2025 state enrolment across all 36 states + FCT (exact total: 21,101,156).",
        },
        {
            "source_name": "FMOH State of Health of the Nation Report 2025",
            "file_name": "State_of_Health_of_the_Nation_Report_2025.pdf",
            "source_url": "https://swap.gov.ng/assets/final_health-BKB1Xg0i.pdf",
            "download_date": "2026-12-24",
            "status": "downloaded",
            "notes": "Checked as 2025 fallback reference. National health financing trends reported; no separate 2025 state-level budget table for Rivers or FCT.",
        },
        {
            "source_name": "GRID3 NGA Health Facilities v4.0 Release Notes (Cross-check only)",
            "file_name": "grid3_nga_health_facilities_v4_release_notes.pdf",
            "source_url": "https://data.humdata.org/dataset/8fc250b2-5805-4f7a-8818-031efab5b36c/resource/c0946946-0d0f-4a65-b822-0506234c252b/download/grid3-nga-health-facilities-v4.0-data-release-notes.pdf",
            "download_date": "2026-12-24",
            "status": "downloaded",
            "notes": "Cross-check reference only (released Oct 22, 2026). Not merged with WHO RDHUB to avoid double counting.",
        },
        {
            "source_name": "FMOH Nigeria Health Facility Registry (HFR) (Cross-check only)",
            "file_name": "",
            "source_url": "https://hfr.health.gov.ng/",
            "download_date": "2026-12-24",
            "status": "unreachable_timeout",
            "notes": "Public endpoint timed out (HTTP 000 after 15s) on 2026-12-24. Recorded as unreachable cross-check.",
        },
        {
            "source_name": "NBS National Health Facility Survey (NHFS) 2023",
            "file_name": "",
            "source_url": "https://microdata.nigerianstat.gov.ng/index.php/catalog/149/get-microdata",
            "download_date": "2026-12-24",
            "status": "restricted_unavailable",
            "notes": "NBS Microdata Catalog returns 'Data Access Not Available' for microdata; no public state readiness table. Facility readiness excluded from Release 1.",
        },
        {
            "source_name": "GeoBoundaries NGA ADM1 State Boundaries (GRID3 source)",
            "file_name": "web/public/data/nga_states.geojson",
            "source_url": "https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/NGA/ADM1/geoBoundaries-NGA-ADM1_simplified.geojson",
            "download_date": "2026-12-24",
            "status": "downloaded",
            "notes": "37 ADM1 polygons (36 states + FCT), simplified GeoJSON. Stored at web/public/data/nga_states.geojson. Source: GRID3, CC BY 4.0.",
        },
    ]

    rows = []
    for e in entries:
        fn = e["file_name"]
        source_path = (ROOT / fn) if fn.startswith("web/") else (RAW_DIR / fn)
        sha = sha256_file(source_path) if fn and source_path.exists() else ""
        rows.append({
            "source_name": e["source_name"],
            "file_name": fn,
            "source_url": e["source_url"],
            "download_date": e["download_date"],
            "sha256": sha,
            "status": e["status"],
            "notes": e["notes"],
        })
    write_csv(
        RAW_DIR / "manifest.csv",
        ["source_name", "file_name", "source_url", "download_date", "sha256", "status", "notes"],
        rows,
    )


def build_dim_state() -> None:
    rows = [{"state_code": c, "state": s, "zone": z} for c, s, z in CANONICAL_STATES]
    write_csv(DATA_DIR / "dim_state.csv", ["state_code", "state", "zone"], rows)


def build_dim_population() -> dict[str, int]:
    wb = openpyxl.load_workbook(RAW_DIR / "Demographic_Bulletin_2023_Datasheet.xlsx", data_only=True)
    # Locate the sheet containing 2023 state projections (total 221,250,127)
    pop_map: dict[str, int] = {}
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        rows = list(ws.iter_rows(values_only=True))
        # Look for rows where col 0 or 1 is a Nigerian state and there's a large int around 2M-16M
        found: dict[str, int] = {}
        for r in rows:
            cells = [c for c in r if c is not None]
            if len(cells) < 2:
                continue
            first = str(r[0] or "").strip()
            if not first:
                first = str(r[1] or "").strip()
            try:
                st = norm_state(first)
            except ValueError:
                continue
            # Find the total population number on this row (largest numeric value > 1_000_000)
            nums = [int(round(float(c))) for c in r if isinstance(c, (int, float)) and 1_000_000 < float(c) < 30_000_000]
            if nums:
                found[st] = max(nums)
        if len(found) == 37 and sum(found.values()) == 221_250_127:
            pop_map = found
            break

    if len(pop_map) != 37 or sum(pop_map.values()) != 221_250_127:
        raise RuntimeError(f"Failed to reconcile NBS 2023 population: n={len(pop_map)}, sum={sum(pop_map.values())}")

    out_rows = []
    for code, state, _ in CANONICAL_STATES:
        out_rows.append({
            "state_code": code,
            "state": state,
            "population_2023": pop_map[state],
            "population_year": "2023 projection",
            "source": "NBS Demographic Bulletin 2023 (NPC State Projections, Download 1395)",
        })
    write_csv(
        DATA_DIR / "dim_population.csv",
        ["state_code", "state", "population_2023", "population_year", "source"],
        out_rows,
    )
    return pop_map


def parse_budgit_pdf() -> dict[str, dict[str, Any]]:
    pdf_path = RAW_DIR / "BudgIT_Subnational_Health_Expenditure_Report_2026.pdf"
    txt = subprocess.check_output(["pdftotext", "-layout", str(pdf_path), "-"], text=True)
    pages = txt.split("\x0c")

    # Page 25 (index 24):
    # Cols: Health Actual 2025 Q1 | Health Actual 2025 Q2 | Health Actual 2025 H1 | Total Health Budget 2025 | Total Health Budget 2026 (header typo in PDF says 2025 twice; verified against Table 1 p.8: N2.10tn vs N3.07tn)
    # Page 26 (index 25):
    # Cols: Health Actual 2026 Q1 | Health Actual 2026 Q2 | Health Actual 2026 H1 | YoY Growth % | Health Fiscal Priority %
    p25 = pages[24]
    p26 = pages[25]

    num_re = re.compile(r"\d{1,3}(?:,\d{3})+\.\d{2}")
    pct_re = re.compile(r"-?\d+\.\d+%")

    data: dict[str, dict[str, Any]] = {}

    def extract_state_prefix(line: str) -> tuple[str | None, str]:
        stripped = line.strip()
        for _, st, _ in CANONICAL_STATES:
            if st == "FCT":
                continue
            if stripped == st or stripped.startswith(st + " "):
                rest = stripped[len(st):]
                return st, rest
        return None, ""

    for line in p25.splitlines():
        st, rest = extract_state_prefix(line)
        if not st:
            continue
        nums = [float(x.replace(",", "")) for x in num_re.findall(rest)]
        rec = data.setdefault(st, {})
        if len(nums) == 5:
            rec["spending_h1_2025_naira"] = round(nums[2], 2)
            rec["approved_health_budget_2025_naira"] = round(nums[3], 2)
            rec["approved_health_budget_2026_naira"] = round(nums[4], 2)
        elif len(nums) == 4:
            # Osun has 2025 Q1, Q2, H1, and 2025 Budget, but NO 2026 Budget
            rec["spending_h1_2025_naira"] = round(nums[2], 2)
            rec["approved_health_budget_2025_naira"] = round(nums[3], 2)
        elif len(nums) == 1:
            # Akwa Ibom has ONLY 2026 Budget (11,012,613,710.00) on P25
            rec["approved_health_budget_2026_naira"] = round(nums[0], 2)
        elif len(nums) == 0:
            # Rivers: all blank
            pass
        else:
            raise ValueError(f"Unexpected BudgIT P25 column count for {st}: {nums}")

    for line in p26.splitlines():
        st, rest = extract_state_prefix(line)
        if not st:
            continue
        nums = [float(x.replace(",", "")) for x in num_re.findall(rest)]
        pcts = [float(x.rstrip("%")) for x in pct_re.findall(rest)]
        rec = data.setdefault(st, {})
        if len(nums) == 3:
            rec["spending_h1_2026_naira"] = round(nums[2], 2)
        elif len(nums) == 0:
            pass
        else:
            raise ValueError(f"Unexpected BudgIT P26 column count for {st}: {nums}")
        if len(pcts) == 2:
            rec["spending_h1_2026_yoy_pct"] = pcts[0]
            rec["health_fiscal_priority_h1_2026_pct"] = pcts[1]
        elif len(pcts) == 1:
            # Akwa Ibom has no 2025 baseline so YoY is blank, only Fiscal Priority (0.09%)
            rec["health_fiscal_priority_h1_2026_pct"] = pcts[0]

    # Reconcile against BudgIT published Table 5 totals
    tot_b26 = round(sum(r.get("approved_health_budget_2026_naira", 0.0) for r in data.values()), 2)
    tot_s26 = round(sum(r.get("spending_h1_2026_naira", 0.0) for r in data.values()), 2)
    tot_b25 = round(sum(r.get("approved_health_budget_2025_naira", 0.0) for r in data.values()), 2)
    tot_s25 = round(sum(r.get("spending_h1_2025_naira", 0.0) for r in data.values()), 2)

    assert abs(tot_b26 - 3_070_181_748_304.67) < 1.0, f"Budget 2026 mismatch: {tot_b26}"
    assert abs(tot_s26 - 621_340_087_604.28) < 1.0, f"H1 2026 spending mismatch: {tot_s26}"
    assert abs(tot_b25 - 2_100_371_475_977.77) < 1.0, f"Budget 2025 mismatch: {tot_b25}"
    assert abs(tot_s25 - 472_094_803_443.26) < 1.0, f"H1 2025 spending mismatch: {tot_s25}"

    return data


def build_fact_state_health(budgit: dict[str, dict[str, Any]], pop_map: dict[str, int]) -> None:
    assert sum(JAR_2026_Q3_ENROLMENT.values()) == 24_098_965
    assert sum(NHIA_2025_Q3_ENROLMENT.values()) == 21_101_156

    rows = []
    for code, state, _ in CANONICAL_STATES:
        b = budgit.get(state, {})
        b26 = b.get("approved_health_budget_2026_naira")
        s26 = b.get("spending_h1_2026_naira")
        fp26 = b.get("health_fiscal_priority_h1_2026_pct")
        b25 = b.get("approved_health_budget_2025_naira")
        s25 = b.get("spending_h1_2025_naira")
        ins26 = JAR_2026_Q3_ENROLMENT.get(state)
        ins25 = NHIA_2025_Q3_ENROLMENT.get(state)
        pop = pop_map[state]
        cov26 = round((ins26 / pop) * 100.0, 2) if ins26 is not None else None

        rows.append({
            "state_code": code,
            "state": state,
            "approved_health_budget_2026_naira": f"{b26:.2f}" if b26 is not None else "",
            "budget_2026_year": "2026" if b26 is not None else "",
            "budget_2026_source": "BudgIT Subnational Health Expenditure Report (Nov 2026)" if b26 is not None else "",
            "budget_2026_source_page": "PDF p. 25 (Table 5)" if b26 is not None else "",
            "budget_2026_cited_origin": "State 2026 Approved Budget / Budget Implementation Reports (BIR)" if b26 is not None else "",
            "spending_h1_2026_naira": f"{s26:.2f}" if s26 is not None else "",
            "spending_h1_2026_year": "H1 2026" if s26 is not None else "",
            "spending_h1_2026_source": "BudgIT Subnational Health Expenditure Report (Nov 2026)" if s26 is not None else "",
            "spending_h1_2026_source_page": "PDF p. 26 (Table 5)" if s26 is not None else "",
            "health_fiscal_priority_h1_2026_pct": f"{fp26:.2f}" if fp26 is not None else "",
            "approved_health_budget_2025_naira": f"{b25:.2f}" if b25 is not None else "",
            "budget_2025_year": "2025" if b25 is not None else "",
            "budget_2025_source_page": "PDF p. 25 (Table 5)" if b25 is not None else "",
            "spending_h1_2025_naira": f"{s25:.2f}" if s25 is not None else "",
            "spending_h1_2025_year": "H1 2025" if s25 is not None else "",
            "insurance_enrolled_q3_2026": ins26 if ins26 is not None else "",
            "insurance_coverage_pct_vs_2023_pop": f"{cov26:.2f}" if cov26 is not None else "",
            "insurance_2026_year": "Q3 2026" if ins26 is not None else "",
            "insurance_2026_source": "JAR 2026 Statistical Book (NHIA data)" if ins26 is not None else "",
            "insurance_2026_source_page": "PDF p. 289 / Report p. 253 (Figure 175)" if ins26 is not None else "",
            "insurance_enrolled_q3_2025": ins25 if ins25 is not None else "",
            "insurance_2025_year": "Q3 2025" if ins25 is not None else "",
            "insurance_2025_source": "NHIA Q3 2025 Enrolment Coverage Table (Slide6.jpg)" if ins25 is not None else "",
        })

    write_csv(
        DATA_DIR / "fact_state_health.csv",
        list(rows[0].keys()),
        rows,
    )


def map_ownership_group(code: str | None) -> str:
    c = (code or "").strip().upper()
    if c == "PUBLIC":
        return "Public"
    if c == "PRIVATE":
        return "Private"
    if c == "FBO":
        return "Faith-based"
    if c in ("NGO", "CBO"):
        return "NGO / CBO"
    return "Unknown"


def build_facilities() -> None:
    with (RAW_DIR / "who_rdhub_harmonized_NGA.geojson").open(encoding="utf-8") as f:
        gj = json.load(f)

    lga_seen: dict[tuple[str, str], dict[str, str]] = {}
    dim_fac_rows: list[dict[str, Any]] = []
    fact_snap_rows: list[dict[str, Any]] = []

    for ft in gj["features"]:
        p = ft["properties"]
        fid = str(p.get("FACILITY_ID") or "").strip()
        name = str(p.get("FACILITY_NAME") or "").strip()
        state = norm_state(p.get("ADMIN_1"))
        state_code = STATE_TO_CODE[state]
        lga = str(p.get("ADMIN_2") or "").strip()
        lga_pcode = str(p.get("ADMIN_2_PCODE") or "").strip()
        # WHO RDHUB reuses three LGA pcodes across two states each; build a
        # state-scoped key so Ijero, Chikun and Shinkafi stay separate.
        lga_id = canonical_lga_id(state_code, lga) if lga else ""

        if lga:
            lga_seen[(state_code, lga)] = {
                "lga_id": lga_id,
                "lga": lga,
                "state_code": state_code,
                "state": state,
                "lga_pcode": lga_pcode,
            }

        ftype = str(p.get("FACILITY_TYPE_NAME") or p.get("FACILITY_TYPE") or "").strip()
        flevel_raw = str(p.get("FACILITY_LEVEL") or "").strip().upper()
        flevel = {"PRIMARY": "Primary", "SECONDARY": "Secondary", "TERTIARY": "Tertiary"}.get(flevel_raw, "")
        own_code = str(p.get("OWNERSHIP") or "").strip().upper()
        own_name = str(p.get("OWNERSHIP_NAME") or "").strip()
        own_group = map_ownership_group(own_code)
        # WHO RDHUB does not publish operating status for Nigeria; leave blank
        op_status = str(p.get("OPERATING_STATUS") or p.get("STATUS") or "").strip()

        geom = ft.get("geometry") or {}
        coords = geom.get("coordinates") if isinstance(geom, dict) else None
        lat: float | None = None
        lon: float | None = None
        if isinstance(coords, list) and len(coords) >= 2 and coords[0] is not None and coords[1] is not None:
            lon = float(coords[0])
            lat = float(coords[1])
            if lat == 0.0 and lon == 0.0:
                coord_flag = "invalid_zero"
            elif 4.15 <= lat <= 13.95 and 2.65 <= lon <= 14.70:
                coord_flag = "valid"
            else:
                coord_flag = "invalid_outside_nigeria"
        else:
            coord_flag = "missing"

        has_coords = 1 if (lat is not None and lon is not None) else 0
        has_valid_coords = 1 if coord_flag == "valid" else 0
        is_public = 1 if own_group == "Public" else 0
        is_private = 1 if own_group == "Private" else 0
        is_fbo = 1 if own_group == "Faith-based" else 0
        is_ngo = 1 if own_group == "NGO / CBO" else 0
        is_primary = 1 if flevel == "Primary" else 0
        is_public_primary = 1 if (is_public == 1 and is_primary == 1) else 0

        dim_fac_rows.append({
            "facility_id": fid,
            "facility_name": name,
            "state": state,
            "state_code": state_code,
            "lga_id": lga_id,
            "lga": lga,
            "facility_type": ftype,
            "facility_level": flevel,
            "ownership": own_name if own_code != "UNKNOWN" else "",
            "ownership_group": own_group,
            "operating_status": op_status,
            "latitude": f"{lat:.6f}" if lat is not None else "",
            "longitude": f"{lon:.6f}" if lon is not None else "",
            "coordinate_flag": coord_flag,
            "source_list": "WHO Africa RDHUB Harmonised Facility List (2026-12-09)",
        })

        fact_snap_rows.append({
            "facility_id": fid,
            "state_code": state_code,
            "lga_id": lga_id,
            "is_public": is_public,
            "is_primary": is_primary,
            "is_public_primary": is_public_primary,
            "is_private": is_private,
            "is_faith_based": is_fbo,
            "is_ngo": is_ngo,
            "has_coordinates": has_coords,
            "has_valid_coordinates": has_valid_coords,
            "missing_type": 1 if not ftype else 0,
            "missing_level": 1 if not flevel else 0,
            "missing_ownership": 1 if own_group == "Unknown" else 0,
            "missing_operating_status": 1 if not op_status else 0,
        })

    lga_rows = sorted(lga_seen.values(), key=lambda x: (x["state"], x["lga"]))
    write_csv(DATA_DIR / "dim_lga.csv", ["lga_id", "lga", "state_code", "state", "lga_pcode"], lga_rows)
    write_csv(DATA_DIR / "dim_facility.csv", list(dim_fac_rows[0].keys()), dim_fac_rows)
    write_csv(DATA_DIR / "fact_facility_snapshot.csv", list(fact_snap_rows[0].keys()), fact_snap_rows)
    print(f"Built facilities: {len(dim_fac_rows)} rows, {len(lga_rows)} LGAs")


def ensure_raw_inputs() -> None:
    required = [
        "who_rdhub_harmonized_NGA.geojson",
        "Demographic_Bulletin_2023_Datasheet.xlsx",
        "BudgIT_Subnational_Health_Expenditure_Report_2026.pdf",
        "JAR_2026_Report.pdf",
    ]
    missing = [fn for fn in required if not (RAW_DIR / fn).exists()]
    if missing:
        raise SystemExit(
            "Missing raw inputs: " + ", ".join(missing) + ". Run python3 scripts/download_raw.py first."
        )


def main() -> None:
    ensure_raw_inputs()
    build_manifest()
    build_dim_state()
    pop_map = build_dim_population()
    budgit = parse_budgit_pdf()
    build_fact_state_health(budgit, pop_map)
    build_facilities()
    print("All star-schema tables built successfully.")


if __name__ == "__main__":
    main()
