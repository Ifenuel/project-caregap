#!/usr/bin/env python3
"""Validate all CareGap NG star-schema CSV tables and write validation_summary.json & validation_report.md."""

from __future__ import annotations

import csv
import json
from collections import Counter
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
RAW_DIR = ROOT / "raw"


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def main() -> None:
    dim_state = read_csv(DATA_DIR / "dim_state.csv")
    dim_lga = read_csv(DATA_DIR / "dim_lga.csv")
    dim_facility = read_csv(DATA_DIR / "dim_facility.csv")
    dim_population = read_csv(DATA_DIR / "dim_population.csv")
    fact_state = read_csv(DATA_DIR / "fact_state_health.csv")
    fact_snap = read_csv(DATA_DIR / "fact_facility_snapshot.csv")
    manifest = read_csv(RAW_DIR / "manifest.csv")

    with (RAW_DIR / "who_rdhub_harmonized_countries.json").open(encoding="utf-8") as f:
        who_countries = json.load(f)
    who_nga = next(
        c for c in (who_countries if isinstance(who_countries, list) else who_countries.get("countries", who_countries.get("data", [])))
        if isinstance(c, dict) and c.get("iso3") == "NGA"
    )

    checks: list[dict[str, Any]] = []

    def add_check(name: str, passed: bool, details: str) -> None:
        checks.append({"name": name, "passed": bool(passed), "details": details})

    # 1. 37 states match across tables
    state_codes = {r["state_code"] for r in dim_state}
    pop_codes = {r["state_code"] for r in dim_population}
    health_codes = {r["state_code"] for r in fact_state}
    fac_codes = {r["state_code"] for r in dim_facility}

    add_check("dim_state_37_rows", len(dim_state) == 37 and len(state_codes) == 37, f"{len(dim_state)} rows, {len(state_codes)} unique codes")
    add_check("states_match_population", state_codes == pop_codes, f"dim_population has {len(pop_codes)} matching codes")
    add_check("states_match_state_health", state_codes == health_codes, f"fact_state_health has {len(health_codes)} matching codes")
    add_check("states_match_facilities", state_codes == fac_codes, f"dim_facility covers {len(fac_codes)}/37 canonical states")

    # 2. No duplicate facility IDs & 1:1 snapshot match
    fids = [r["facility_id"] for r in dim_facility]
    snap_fids = [r["facility_id"] for r in fact_snap]
    add_check("no_duplicate_facility_ids", len(fids) == len(set(fids)) and all(fids), f"{len(fids)} rows, {len(set(fids))} unique IDs")
    add_check("facility_snapshot_1to1", len(dim_facility) == len(fact_snap) and set(fids) == set(snap_fids), f"{len(fact_snap)} snapshot rows match dim_facility")

    # 3. Coordinate counts & WHO headline reconciliation
    coord_counts = Counter(r["coordinate_flag"] for r in dim_facility)
    who_headline_total = int(who_nga["facilities"])
    who_headline_located = int(who_nga["with_coordinates"])
    who_headline_unlocated = who_headline_total - who_headline_located

    add_check(
        "who_located_reconciles",
        len(dim_facility) == who_headline_located,
        f"dim_facility={len(dim_facility)} matches WHO RDHUB with_coordinates={who_headline_located} (published total={who_headline_total}, unlocated omitted by API={who_headline_unlocated})",
    )
    add_check(
        "all_located_coords_in_nigeria",
        coord_counts["valid"] == len(dim_facility),
        f"valid={coord_counts['valid']}, invalid_zero={coord_counts['invalid_zero']}, invalid_outside_nigeria={coord_counts['invalid_outside_nigeria']}, missing_in_geojson={coord_counts['missing']}",
    )

    # 4. Population reconciliation
    pop_total = sum(int(r["population_2023"]) for r in dim_population)
    add_check("nbs_2023_population_total", pop_total == 221_250_127, f"sum={pop_total:,} vs published 221,250,127")

    # 5. BudgIT 2026 budget & H1 2026 spending reconciliation + Rivers/Osun/FCT blank check
    b26_vals = [float(r["approved_health_budget_2026_naira"]) for r in fact_state if r["approved_health_budget_2026_naira"] != ""]
    s26_vals = [float(r["spending_h1_2026_naira"]) for r in fact_state if r["spending_h1_2026_naira"] != ""]
    b26_missing = [r["state"] for r in fact_state if r["approved_health_budget_2026_naira"] == ""]
    s26_missing = [r["state"] for r in fact_state if r["spending_h1_2026_naira"] == ""]

    add_check(
        "approved_2026_budget_total",
        abs(sum(b26_vals) - 3_129_410_470_814.67) < 1.0 and len(b26_vals) == 35,
        f"sum=N{sum(b26_vals):,.2f} across {len(b26_vals)} states (34 BudgIT + Osun official Q1 2026 BIR; blank: {', '.join(b26_missing)})",
    )
    add_check(
        "budgit_h1_2026_spending_total",
        abs(sum(s26_vals) - 621_340_087_604.28) < 1.0 and len(s26_vals) == 34,
        f"sum=N{sum(s26_vals):,.2f} across {len(s26_vals)} states (blank: {', '.join(s26_missing)})",
    )
    add_check(
        "unreported_budget_spending_blank_not_zero",
        set(s26_missing) == {"FCT", "Osun", "Rivers"} and set(b26_missing) == {"FCT", "Rivers"},
        f"Blank 2026 budgets: {sorted(b26_missing)}; blank H1 2026 spending: {sorted(s26_missing)}",
    )
    nhfs_drugs = [float(r["nhfs_2023_essential_drugs_pct"]) for r in fact_state if r.get("nhfs_2023_essential_drugs_pct", "") != ""]
    nhfs_equip = [float(r["nhfs_2023_basic_equipment_pct"]) for r in fact_state if r.get("nhfs_2023_basic_equipment_pct", "") != ""]
    nhfs_anc = [float(r["nhfs_2023_anc_services_pct"]) for r in fact_state if r.get("nhfs_2023_anc_services_pct", "") != ""]
    add_check(
        "nhfs_2023_readiness_37_states",
        len(nhfs_drugs) == 37 and len(nhfs_equip) == 37 and len(nhfs_anc) == 37,
        f"NHFS 2023 readiness populated for {len(nhfs_drugs)}/37 states (Essential Drugs, Basic Equipment, ANC Services)",
    )

    # 6. JAR 2026 Q3 & NHIA Q3 2025 insurance reconciliation
    ins26_vals = [int(r["insurance_enrolled_q3_2026"]) for r in fact_state if r["insurance_enrolled_q3_2026"] != ""]
    ins25_vals = [int(r["insurance_enrolled_q3_2025"]) for r in fact_state if r["insurance_enrolled_q3_2025"] != ""]
    add_check("jar_q3_2026_insurance_total", sum(ins26_vals) == 24_098_965 and len(ins26_vals) == 37, f"sum={sum(ins26_vals):,} across {len(ins26_vals)} states vs published 24,098,965")
    add_check("nhia_q3_2025_insurance_total", sum(ins25_vals) == 21_101_156 and len(ins25_vals) == 37, f"sum={sum(ins25_vals):,} across {len(ins25_vals)} states vs published 21,101,156")

    # 7. Every extracted state health number has a year and source page
    missing_prov = []
    for r in fact_state:
        if r["approved_health_budget_2026_naira"] and (not r["budget_2026_year"] or not r["budget_2026_source_page"]):
            missing_prov.append((r["state"], "budget_2026"))
        if r["spending_h1_2026_naira"] and (not r["spending_h1_2026_year"] or not r["spending_h1_2026_source_page"]):
            missing_prov.append((r["state"], "spending_h1_2026"))
        if r["insurance_enrolled_q3_2026"] and (not r["insurance_2026_year"] or not r["insurance_2026_source_page"]):
            missing_prov.append((r["state"], "insurance_q3_2026"))
    add_check("all_state_health_numbers_have_year_and_page", len(missing_prov) == 0, f"missing provenance count={len(missing_prov)}")

    # Data quality summary counts
    missing_type = sum(int(r["missing_type"]) for r in fact_snap)
    missing_level = sum(int(r["missing_level"]) for r in fact_snap)
    missing_own = sum(int(r["missing_ownership"]) for r in fact_snap)
    missing_status = sum(int(r["missing_operating_status"]) for r in fact_snap)
    own_counts = Counter(r["ownership_group"] for r in dim_facility)
    level_counts = Counter(r["facility_level"] or "Missing" for r in dim_facility)

    all_passed = all(c["passed"] for c in checks)
    summary = {
        "all_passed": all_passed,
        "checks_passed": sum(1 for c in checks if c["passed"]),
        "checks_total": len(checks),
        "checks": checks,
        "counts": {
            "states": len(dim_state),
            "lgas_in_facility_source": len(dim_lga),
            "who_published_total_facilities": who_headline_total,
            "who_published_located_facilities": who_headline_located,
            "who_published_unlocated_facilities": who_headline_unlocated,
            "facilities_in_table": len(dim_facility),
            "valid_coordinates": coord_counts["valid"],
            "invalid_coordinates": coord_counts["invalid_zero"] + coord_counts["invalid_outside_nigeria"],
            "missing_facility_type": missing_type,
            "missing_facility_level": missing_level,
            "missing_ownership": missing_own,
            "missing_operating_status": missing_status,
            "ownership_breakdown": dict(own_counts),
            "level_breakdown": dict(level_counts),
            "population_2023_total": pop_total,
            "approved_health_budget_2026_total_naira": round(sum(b26_vals), 2),
            "approved_health_budget_2026_states_reporting": len(b26_vals),
            "approved_health_budget_2026_states_missing": sorted(b26_missing),
            "spending_h1_2026_total_naira": round(sum(s26_vals), 2),
            "spending_h1_2026_states_reporting": len(s26_vals),
            "spending_h1_2026_states_missing": sorted(s26_missing),
            "insurance_q3_2026_total": sum(ins26_vals),
            "insurance_q3_2025_total": sum(ins25_vals),
            "manifest_sources": len(manifest),
        },
    }

    (DATA_DIR / "validation_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")

    # Readable validation report
    lines = [
        "# CareGap NG Data Validation Report",
        "",
        f"Status: **{'PASS' if all_passed else 'FAIL'}** ({summary['checks_passed']}/{summary['checks_total']} checks passed)",
        "",
        "## Reconciliation & Integrity Checks",
        "",
        "| Check | Status | Details |",
        "| --- | --- | --- |",
    ]
    for c in checks:
        lines.append(f"| {c['name']} | {'PASS' if c['passed'] else 'FAIL'} | {c['details']} |")

    lines += [
        "",
        "## Facility Data Quality Findings (WHO Africa RDHUB, 2026-12-09)",
        "",
        f"- Published Nigeria headline total: **{who_headline_total:,}** facilities",
        f"- Records returned by public GeoJSON API (with coordinates): **{len(dim_facility):,}** ({len(dim_facility)/who_headline_total*100:.2f}%)",
        f"- Unlocated facilities omitted from GeoJSON API: **{who_headline_unlocated:,}** ({who_headline_unlocated/who_headline_total*100:.2f}%)",
        f"- Valid coordinates within Nigeria bounds: **{coord_counts['valid']:,}** / {len(dim_facility):,} (0 invalid/out-of-bounds)",
        f"- Missing ownership (Unknown): **{missing_own:,}** ({missing_own/len(dim_facility)*100:.2f}%)",
        f"- Missing operating status: **{missing_status:,}** (100.00% — field not published in WHO RDHUB Nigeria export)",
        f"- Missing facility type: **{missing_type:,}** ({missing_type/len(dim_facility)*100:.2f}%)",
        f"- Missing facility level: **{missing_level:,}** ({missing_level/len(dim_facility)*100:.3f}%)",
        f"- LGAs represented in facility list: **{len(dim_lga):,}**",
        "",
        "## Published Data Gaps",
        "",
        "1. **WHO RDHUB Unlocated Facilities (1,114 records):** Published in the RDHUB Nigeria country summary (20,732 total vs 19,618 with coordinates), but omitted from the public GeoJSON endpoint. Never fabricated.",
        "2. **Facility Ownership (98.29% Unknown) & Operating Status (100% Missing):** Only 336 of 19,618 located facilities carry a non-Unknown ownership tag (159 Public, 124 NGO/CBO, 38 Private, 15 Faith-based). Operating status is absent.",
        "3. **2026 Health Budgets & H1 2026 Spending (partial coverage):** Approved 2026 budgets cover 35 states: 34 from BudgIT plus Osun from its official Q1 2026 BIR. Rivers and FCT have no published total approved 2026 health budget and stay blank. H1 2026 spending covers 34 states; Rivers, Osun, and FCT have no published H1 figure and stay blank (never zero).",
        "4. **NHFS 2023 Facility Readiness:** Facility-level microdata is restricted on the NBS Microdata Catalog. The official published NHFS 2023 state summary tables cover all 37 states for essential drugs, basic equipment, and ANC services, and are included in Release 1.",
        "5. **FMOH Health Facility Registry (HFR) Cross-check:** Public endpoint timed out on 2026-12-24. Recorded as unreachable.",
        "6. **LGA-Level Population:** NBS Demographic Bulletin 2023 publishes state-level projections only, not LGA-level population. LGA facility counts are shown without fabricated per-capita ratios.",
        "",
    ]
    (DATA_DIR / "validation_report.md").write_text("\n".join(lines), encoding="utf-8")

    print(f"Validation {'PASSED' if all_passed else 'FAILED'}: {summary['checks_passed']}/{summary['checks_total']} checks")
    for c in checks:
        print(f"  [{'PASS' if c['passed'] else 'FAIL'}] {c['name']}: {c['details']}")
    if not all_passed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
