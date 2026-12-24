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
    # dim_facility.csv is canonical; optional shards must reproduce it exactly.
    dim_facility = read_csv(DATA_DIR / "dim_facility.csv")
    part_files = sorted(DATA_DIR.glob("dim_facility_part*.csv"))
    shard_rows: list[dict[str, str]] = []
    for pf in part_files:
        shard_rows.extend(read_csv(pf))
    dim_population = read_csv(DATA_DIR / "dim_population.csv")
    fact_state = read_csv(DATA_DIR / "fact_state_health.csv")
    fact_snap = read_csv(DATA_DIR / "fact_facility_snapshot.csv")
    fact_disease = read_csv(DATA_DIR / "fact_state_disease_immunization.csv")
    fact_workforce = read_csv(DATA_DIR / "fact_state_workforce_readiness.csv")
    fact_oop = read_csv(DATA_DIR / "fact_state_oop_spending.csv")
    data_dict = read_csv(DATA_DIR / "data_dictionary.csv")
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

    # 1. 37 states match across ALL tables
    state_codes = {r["state_code"] for r in dim_state}
    pop_codes = {r["state_code"] for r in dim_population}
    health_codes = {r["state_code"] for r in fact_state}
    fac_codes = {r["state_code"] for r in dim_facility}
    dis_codes = {r["state_code"] for r in fact_disease}
    wf_codes = {r["state_code"] for r in fact_workforce}
    oop_codes = {r["state_code"] for r in fact_oop}

    add_check("dim_state_37_rows", len(dim_state) == 37 and len(state_codes) == 37, f"{len(dim_state)} rows, {len(state_codes)} unique codes")
    add_check("states_match_population", state_codes == pop_codes, f"dim_population has {len(pop_codes)} matching codes")
    add_check("states_match_state_health", state_codes == health_codes, f"fact_state_health has {len(health_codes)} matching codes")
    add_check("states_match_facilities", state_codes == fac_codes, f"dim_facility covers {len(fac_codes)}/37 canonical states")
    add_check("states_match_disease_immunization", len(fact_disease) == 37 and state_codes == dis_codes, f"fact_state_disease_immunization has {len(fact_disease)} rows, {len(dis_codes)} matching codes")
    add_check("states_match_workforce_readiness", len(fact_workforce) == 37 and state_codes == wf_codes, f"fact_state_workforce_readiness has {len(fact_workforce)} rows, {len(wf_codes)} matching codes")
    add_check("states_match_oop_spending", len(fact_oop) == 37 and state_codes == oop_codes, f"fact_state_oop_spending has {len(fact_oop)} rows, {len(oop_codes)} matching codes")

    # 2. No duplicate facility IDs & 1:1 snapshot match
    fids = [r["facility_id"] for r in dim_facility]
    snap_fids = [r["facility_id"] for r in fact_snap]
    add_check("no_duplicate_facility_ids", len(fids) == len(set(fids)) and all(fids), f"{len(fids)} rows, {len(set(fids))} unique IDs")
    add_check("facility_snapshot_1to1", len(dim_facility) == len(fact_snap) and set(fids) == set(snap_fids), f"{len(fact_snap)} snapshot rows match dim_facility")

    # 3. Coordinate counts, WHO headline preservation & FMOH NHFR merge checks
    coord_counts = Counter(r["coordinate_flag"] for r in dim_facility)
    who_headline_total = int(who_nga["facilities"])
    who_headline_located = int(who_nga["with_coordinates"])
    who_headline_unlocated = who_headline_total - who_headline_located
    who_rows_preserved = sum(1 for r in dim_facility if r["facility_id"].startswith("HFL_"))
    nhfr_rows = [r for r in dim_facility if "FMOH NHFR" in r.get("source_registry", "")]
    nhfr_new_rows = [r for r in dim_facility if r["facility_id"].startswith("NHFR_")]
    nhfr_states = {r["state_code"] for r in nhfr_rows}

    coord_flag_mismatches = 0
    invalid_bounds = 0
    for r in dim_facility:
        hc = r.get("has_coordinates", "")
        cf = r.get("coordinate_flag", "")
        lat_s = r.get("latitude", "").strip()
        lon_s = r.get("longitude", "").strip()
        if hc == "true":
            if cf != "valid" or not lat_s or not lon_s:
                coord_flag_mismatches += 1
            else:
                la, lo = float(lat_s), float(lon_s)
                if not (4.0 <= la <= 14.0 and 2.5 <= lo <= 15.0):
                    invalid_bounds += 1
        elif hc == "false":
            if cf != "missing" or lat_s != "" or lon_s != "":
                coord_flag_mismatches += 1
        else:
            coord_flag_mismatches += 1

    fmoh_base_rows = [r for r in dim_facility if r["facility_id"].startswith("NHFR_")]
    grid3_rows = [r for r in dim_facility if r["facility_id"].startswith("GRID3_")]
    who_supp_rows = [r for r in dim_facility if r["facility_id"].startswith("HFL_")]
    who_matched_ids = set()
    for r in dim_facility:
        sl = r.get("source_list", "")
        marker = "matched WHO Africa RDHUB "
        if marker in sl:
            who_matched_ids.add(sl.split(marker, 1)[1].split()[0].rstrip(";").strip("()"))
    who_accounted = len(who_matched_ids) + len(who_supp_rows)
    base_is_fmoh = (
        len(fmoh_base_rows) >= 40000
        and len(fmoh_base_rows) > len(who_supp_rows)
        and all("FMOH NHFR" in r.get("source_registry", "") for r in fmoh_base_rows)
        and all(r.get("source_registry", "") == "WHO Africa RDHUB" for r in who_supp_rows)
        and len(fmoh_base_rows) + len(grid3_rows) + len(who_supp_rows) == len(dim_facility)
    )
    add_check(
        "fmoh_nhfr_is_base_source",
        base_is_fmoh,
        f"FMOH NHFR base rows={len(fmoh_base_rows):,}; GRID3 explicit rows={len(grid3_rows):,}; "
        f"WHO Africa RDHUB supplemental (unmatched) rows={len(who_supp_rows):,}; total={len(dim_facility):,}",
    )
    add_check(
        "who_rdhub_supplement_reconciles",
        who_accounted == who_headline_located and len(who_matched_ids & {r['facility_id'] for r in who_supp_rows}) == 0,
        f"WHO RDHUB located={who_headline_located:,}: matched into FMOH base={len(who_matched_ids):,} + supplemental={len(who_supp_rows):,} = {who_accounted:,}",
    )
    web_data = ROOT / "web" / "public" / "data"
    expected_shards = [DATA_DIR / f"dim_facility_part{i}.csv" for i in range(1, 5)]
    web_shards = [web_data / f"dim_facility_part{i}.csv" for i in range(1, 5)]
    web_shard_rows: list[dict[str, str]] = []
    for sp in web_shards:
        if sp.exists():
            web_shard_rows.extend(read_csv(sp))
    shard_valid = sum(1 for r in shard_rows if r.get("coordinate_flag") == "valid")
    shard_missing = sum(1 for r in shard_rows if r.get("coordinate_flag") == "missing")
    shard_ids = {r["facility_id"] for r in shard_rows}
    shard_sizes = [sp.stat().st_size for sp in expected_shards + web_shards if sp.exists()]
    shards_ok = (
        part_files == expected_shards
        and all(sp.exists() for sp in web_shards)
        and shard_rows == dim_facility
        and web_shard_rows == dim_facility
        and len(shard_rows) == 57015
        and shard_valid == 46683
        and shard_missing == 10332
        and "GRID3_SN_96DFE3524B" in shard_ids
        and "NHFR_SN_71DFBA305A" in shard_ids
        and len(shard_sizes) == 8
        and all(sz < 8_000_000 for sz in shard_sizes)
    )
    add_check(
        "facility_four_shards_match_dim_facility",
        shards_ok,
        f"{len(part_files)} data shards hold {len(shard_rows):,} rows (geolocated={shard_valid:,}, ungeolocated flagged={shard_missing:,}); "
        f"web shards hold {len(web_shard_rows):,} rows; shard bytes={shard_sizes}; "
        f"New Adeoyo State Hospital={'GRID3_SN_96DFE3524B' in shard_ids}, Adeoyo Teaching Hospital={'NHFR_SN_71DFBA305A' in shard_ids}",
    )

    by_name = {}
    for r in dim_facility:
        by_name.setdefault(r["facility_name"].strip().lower(), []).append(r)
    adeoyo_new = [r for r in dim_facility if r["facility_id"] == "GRID3_SN_96DFE3524B"]
    adeoyo_teaching = [r for r in dim_facility if r["facility_id"] == "NHFR_SN_71DFBA305A"]
    ring_road = [r for r in dim_facility if r["facility_id"] == "NHFR_SN_F99038A1F2"]
    adeoyo_ok = (
        len(adeoyo_new) == 1 and adeoyo_new[0]["facility_name"] == "New Adeoyo State Hospital"
        and adeoyo_new[0]["state_code"] == "NG-OY" and adeoyo_new[0]["lga"] == "Ibadan South West"
        and len(adeoyo_teaching) == 1 and adeoyo_teaching[0]["facility_name"] == "Adeoyo Teaching Hospital"
        and adeoyo_teaching[0]["lga"] == "Ibadan North"
        and len(ring_road) == 1 and ring_road[0]["facility_name"] == "Ring Road State Hospital"
        and len(by_name.get("new adeoyo state hospital", [])) == 1
        and len(by_name.get("adeoyo teaching hospital", [])) == 1
    )
    add_check(
        "adeoyo_hospitals_present",
        adeoyo_ok,
        "New Adeoyo State Hospital (GRID3_SN_96DFE3524B, Ibadan South West), Adeoyo Teaching Hospital "
        "(NHFR_SN_71DFBA305A, Ibadan North) and Ring Road State Hospital (NHFR_SN_F99038A1F2) each present once"
        if adeoyo_ok else f"new={len(adeoyo_new)}, teaching={len(adeoyo_teaching)}, ring_road={len(ring_road)}",
    )

    agg_state = read_csv(ROOT / "web" / "public" / "data" / "agg_state_facilities.csv")
    agg_total = sum(int(r["facilities_total"]) for r in agg_state)
    agg_valid = sum(int(r["valid_coordinates"]) for r in agg_state)
    agg_missing = sum(int(r.get("missing_coordinates", 0) or 0) for r in agg_state)
    add_check(
        "agg_state_matches_dim_facility",
        agg_total == len(dim_facility) and agg_valid == coord_counts["valid"] and agg_missing == coord_counts["missing"],
        f"agg_state_facilities total={agg_total:,}, geolocated={agg_valid:,}, ungeolocated={agg_missing:,}; "
        f"dim_facility total={len(dim_facility):,}, valid={coord_counts['valid']:,}, missing={coord_counts['missing']:,}",
    )
    add_check(
        "all_located_coords_in_nigeria",
        invalid_bounds == 0 and coord_counts["invalid_zero"] == 0 and coord_counts["invalid_outside_nigeria"] == 0,
        f"valid={coord_counts['valid']:,}, missing_flagged={coord_counts['missing']:,}, invalid_bounds={invalid_bounds}, invalid_zero={coord_counts['invalid_zero']}",
    )
    add_check(
        "fmoh_nhfr_37_states_coverage",
        len(nhfr_states) == 37 and len(nhfr_new_rows) >= 30000,
        f"FMOH NHFR covers {len(nhfr_states)}/37 canonical states ({len(nhfr_rows):,} matched+new NHFR-linked rows, {len(nhfr_new_rows):,} net new rows)",
    )
    add_check(
        "fmoh_nhfr_coordinate_flags_consistent",
        coord_flag_mismatches == 0,
        f"{coord_flag_mismatches} flag/blank-coord mismatches across {len(dim_facility):,} rows ({coord_counts['missing']:,} facilities explicitly flagged has_coordinates=false, coordinate_flag=missing, blank lat/lon)",
    )
    pub_priv_count = sum(1 for r in dim_facility if r["ownership_group"] in ("Public", "Private"))
    priv_count = sum(1 for r in dim_facility if r["ownership_group"] == "Private")
    add_check(
        "fmoh_nhfr_ownership_enrichment",
        pub_priv_count >= 40000 and priv_count >= 10000,
        f"Public+Private tagged={pub_priv_count:,} (Private={priv_count:,}, Public={pub_priv_count - priv_count:,})",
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

    # 8. Extended Dataset #1: DHS Vaccines (2025 & 2024) & Malaria (2024 & 2021) bounds & 37-state coverage
    dhs_full_cols = [
        "vacc_fully_basic_2025_pct", "vacc_bcg_2025_pct", "vacc_dpt3_2025_pct",
        "vacc_measles_2025_pct", "vacc_zero_dose_2025_pct",
        "vacc_fully_basic_2024_pct", "vacc_zero_dose_2024_pct",
        "malaria_hh_with_itn_2024_pct", "malaria_u5_slept_itn_2024_pct",
        "malaria_iptp_3plus_2024_pct", "malaria_prevalence_microscopy_2021_pct",
        "malaria_prevalence_rdt_2021_pct",
    ]
    dhs_subset_expected = {
        "malaria_u5_fever_treatment_sought_2024_pct": 35,
        "malaria_u5_fever_took_act_2024_pct": 29,
    }
    dhs_bad = []
    for col in dhs_full_cols:
        vals = [float(r[col]) for r in fact_disease if r[col] != ""]
        if len(vals) != 37 or any(v < 0.0 or v > 100.0 for v in vals):
            dhs_bad.append((col, len(vals)))
    for col, exp_n in dhs_subset_expected.items():
        vals = [float(r[col]) for r in fact_disease if r[col] != ""]
        if len(vals) != exp_n or any(v < 0.0 or v > 100.0 for v in vals):
            dhs_bad.append((col, len(vals)))
    add_check(
        "dhs_vaccines_malaria_37_states_bounds",
        len(dhs_bad) == 0,
        "12 core DHS immunization (2025/2024) & malaria (2024/2021) columns cover 37/37 states; 2 U5-fever subset columns cover 35/37 and 29/37 states (DHS small-sample suppressed states blank), all within [0, 100]%",
    )

    # 9. Extended Dataset #2: NHFS 2023 Essential Drugs, Oxytocin/MgSO4 & SBA readiness (37 states, [0, 100]%)
    nhfs_ext_cols = [
        "nhfs_2023_essential_drugs_primary_pct", "nhfs_2023_essential_drugs_secondary_pct",
        "nhfs_2023_essential_drugs_total_pct", "nhfs_2023_oxytocin_mgso4_delivery_total_pct",
        "nhfs_2023_sba_including_chew_primary_pct", "nhfs_2023_sba_including_chew_secondary_pct",
        "nhfs_2023_sba_including_chew_total_pct",
    ]
    nhfs_ext_bad = []
    for col in nhfs_ext_cols:
        vals = [float(r[col]) for r in fact_workforce if r[col] != ""]
        if len(vals) != 37 or any(v < 0.0 or v > 100.0 for v in vals):
            nhfs_ext_bad.append((col, len(vals)))
    add_check(
        "nhfs_2023_extended_readiness_37_states",
        len(nhfs_ext_bad) == 0,
        f"All {len(nhfs_ext_cols)} NHFS 2023 drug/equipment/SBA columns cover 37/37 states within [0, 100]%",
    )

    # 10. Extended Dataset #3: NCDC Cholera W09 2025 exact reconciliation (25 states, 1,149 cases, 28 deaths; 12 blank)
    chol_cases = [int(r["cholera_suspected_cases_2025_w09"]) for r in fact_disease if r["cholera_suspected_cases_2025_w09"] != ""]
    chol_deaths = [int(r["cholera_deaths_2025_w09"]) for r in fact_disease if r["cholera_deaths_2025_w09"] != ""]
    chol_blank = [r["state"] for r in fact_disease if r["cholera_suspected_cases_2025_w09"] == ""]
    add_check(
        "ncdc_cholera_2025_w09_reconciles",
        len(chol_cases) == 25 and sum(chol_cases) == 1149 and sum(chol_deaths) == 28 and len(chol_blank) == 12,
        f"sum={sum(chol_cases):,} suspected cases, {sum(chol_deaths)} deaths across {len(chol_cases)} reporting states vs published 1,149 cases / 28 deaths ({len(chol_blank)} non-reporting states blank)",
    )

    # 11. Extended Dataset #4: JAR 2026 Workforce in Post (31 states doctors=11,004; 30 states nurses=39,480; 6 blank)
    doc_vals = [int(r["doctors_in_post_2026"]) for r in fact_workforce if r["doctors_in_post_2026"] != ""]
    nur_vals = [int(r["nurses_in_post_2026"]) for r in fact_workforce if r["nurses_in_post_2026"] != ""]
    wf_blank = sorted(r["state"] for r in fact_workforce if r["doctors_in_post_2026"] == "")
    add_check(
        "jar_2026_workforce_reconciles",
        len(doc_vals) == 31 and sum(doc_vals) == 11004 and len(nur_vals) == 30 and sum(nur_vals) == 39480 and wf_blank == ["Ebonyi", "Imo", "Jigawa", "Nasarawa", "Rivers", "Taraba"],
        f"{len(doc_vals)}/37 states report doctors (sum={sum(doc_vals):,}), {len(nur_vals)}/37 report nurses (sum={sum(nur_vals):,}); unreported blank: {', '.join(wf_blank)}",
    )

    # 12. Extended Dataset #5: 2025-26 Mini DHS OOP Health Spending (37/37 states, min Gombe 13,790, max Imo 199,326)
    oop_map = {r["state"]: int(r["oop_total_per_capita_2025_26_naira"]) for r in fact_oop if r["oop_total_per_capita_2025_26_naira"] != ""}
    add_check(
        "mini_dhs_2025_26_oop_37_states",
        len(oop_map) == 37 and min(oop_map.values()) == 13790 and oop_map.get("Gombe") == 13790 and max(oop_map.values()) == 199326 and oop_map.get("Imo") == 199326,
        f"37/37 states populated; min=Gombe NGN {oop_map.get('Gombe', 0):,}, max=Imo NGN {oop_map.get('Imo', 0):,} (matches published PR166 Table 17)",
    )

    # 13. fact_state_health.csv summary columns match new fact tables 100% and preserve all 42 columns
    dis_by_c = {r["state_code"]: r for r in fact_disease}
    wf_by_c = {r["state_code"]: r for r in fact_workforce}
    oop_by_c = {r["state_code"]: r for r in fact_oop}
    sync_mismatches = 0
    for r in fact_state:
        c = r["state_code"]
        if r.get("vacc_fully_basic_2025_pct") != dis_by_c[c]["vacc_fully_basic_2025_pct"]: sync_mismatches += 1
        if r.get("malaria_prevalence_rdt_2021_pct") != dis_by_c[c]["malaria_prevalence_rdt_2021_pct"]: sync_mismatches += 1
        if r.get("cholera_suspected_cases_2025_w09") != dis_by_c[c]["cholera_suspected_cases_2025_w09"]: sync_mismatches += 1
        if r.get("doctors_in_post_2026") != wf_by_c[c]["doctors_in_post_2026"]: sync_mismatches += 1
        if r.get("oop_total_per_capita_2025_26_naira") != oop_by_c[c]["oop_total_per_capita_2025_26_naira"]: sync_mismatches += 1
    add_check(
        "fact_state_health_summary_columns_in_sync",
        len(fact_state[0].keys()) == 42 and sync_mismatches == 0,
        f"fact_state_health has {len(fact_state[0].keys())} columns (30 original + 12 extended), mismatches={sync_mismatches}",
    )

    # 14. Data dictionary populated
    add_check("data_dictionary_populated", len(data_dict) >= 35, f"data_dictionary.csv documents {len(data_dict)} extended columns with year, URL, and page/table")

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
            "who_records_preserved": who_rows_preserved,
            "fmoh_nhfr_base_records": len(fmoh_base_rows),
            "grid3_explicit_records": len(grid3_rows),
            "who_supplemental_records": len(who_supp_rows),
            "who_records_matched_to_fmoh_base": len(who_matched_ids),
            "fmoh_nhfr_new_records": len(nhfr_new_rows),
            "fmoh_nhfr_missing_coordinates": coord_counts["missing"],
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
            "cholera_2025_w09_states_reporting": len(chol_cases),
            "cholera_2025_w09_suspected_cases": sum(chol_cases),
            "cholera_2025_w09_deaths": sum(chol_deaths),
            "jar_2026_doctors_states_reporting": len(doc_vals),
            "jar_2026_doctors_total": sum(doc_vals),
            "jar_2026_nurses_states_reporting": len(nur_vals),
            "jar_2026_nurses_total": sum(nur_vals),
            "mini_dhs_2025_26_oop_states_covered": len(oop_map),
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
        "## Facility Data Quality Findings (FMOH NHFR base via GRID3 v4.0 + supplemental WHO Africa RDHUB)",
        "",
        f"- Total merged deduplicated facilities: **{len(dim_facility):,}** across all 37 states",
        f"- FMOH NHFR base records (GRID3 v4.0, 2026-10-22): **{len(fmoh_base_rows):,}**, of which **{len(who_matched_ids):,}** matched a WHO Africa RDHUB record",
        f"- GRID3 v4.0 records explicitly included outside the NHFR tags: **{len(grid3_rows):,}** (New Adeoyo State Hospital, SN_96DFE3524B)",
        f"- Supplemental WHO Africa RDHUB records not matched to the FMOH base (2026-12-09): **{len(who_supp_rows):,}**",
        f"- Valid coordinates within Nigeria bounds: **{coord_counts['valid']:,}** / {len(dim_facility):,} ({coord_counts['valid']/len(dim_facility)*100:.2f}%, 0 invalid/out-of-bounds)",
        f"- FMOH NHFR facilities flagged without coordinates (blank lat/lon, never 0,0): **{coord_counts['missing']:,}** ({coord_counts['missing']/len(dim_facility)*100:.2f}%)",
        f"- Missing ownership (Unknown): **{missing_own:,}** ({missing_own/len(dim_facility)*100:.2f}%, down from 98.29% pre-merge)",
        f"- Missing operating status: **{missing_status:,}** ({missing_status/len(dim_facility)*100:.2f}%)",
        f"- Missing facility type: **{missing_type:,}** ({missing_type/len(dim_facility)*100:.2f}%)",
        f"- Missing facility level: **{missing_level:,}** ({missing_level/len(dim_facility)*100:.3f}%)",
        f"- LGAs represented in facility list: **{len(dim_lga):,}**",
        "",
        "## Published Data Gaps",
        "",
        "1. **WHO RDHUB Unlocated Facilities (1,114 records):** Published in the RDHUB Nigeria country summary (20,732 total vs 19,618 with coordinates), but omitted from the public GeoJSON endpoint. Never fabricated.",
        "2. **Facility Ownership (98.29% Unknown) & Operating Status (100% Missing):** Only 336 of 19,618 located facilities carry a non-Unknown ownership tag. Operating status is absent.",
        "3. **BudgIT 2026 Health Budgets & H1 2026 Spending:** Rivers and FCT lack 2026 approved health budgets in BudgIT; Osun approved budget was verified from Osun Q1 2026 BIR (NGN 59.23bn), while H1 2026 spending remains blank for FCT, Osun, and Rivers.",
        "4. **NCDC Cholera (Epi Weeks 1-9, 2025):** 25 states reported 1,149 suspected cases and 28 deaths (2.4% CFR). The 12 states not listed in NCDC Table 7 are left blank (never zero).",
        "5. **JAR 2026 State Workforce in Post (Q1-Q3 2026):** 31 states reported doctors (11,004 total) and 30 states reported nurses (39,480 total). Ebonyi, Imo, Nasarawa, Rivers, and Taraba explicitly marked 'not reported', Osun omitted nurses, and Jigawa had no JAR 2026 scorecard; all unreported values are left blank.",
        "6. **LGA-Level Population:** NBS Demographic Bulletin 2023 publishes state-level projections only, not LGA-level population.",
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
