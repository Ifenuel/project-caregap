#!/usr/bin/env python3
"""Extract and integrate 5 extended official Nigeria state-level public health datasets
into the CareGap NG star schema without modifying or dropping any existing data.

Datasets integrated:
  1. Vaccines (2025-26 Mini DHS & 2024 NDHS) & Malaria (2024 NDHS indicators, 2021 NMIS parasitemia)
     from HDX / DHS Program subnational CSVs (updated Dec 2026).
  2. Essential drugs, basic delivery equipment (Oxytocin/MgSO4), and Skilled Birth Attendant (SBA)
     readiness by state from NBS / FMOH NHFS 2023 Tables (NHFS_2023_Tables.xlsx).
  3. Cholera suspected cases, deaths, and CFR by state from NCDC Cholera Situation Report
     (Epi Week 9, 2025 — cumulative Weeks 1-9 as of 2 March 2025, Table 7, PDF p. 6).
  4. State health workforce in post (doctors, nurses, midwives, pharmacists, lab scientists, CHWs)
     from JAR 2026 Statistical Book Chapter 13.4 State Summary Scorecards (PDF pp. 196-231, Q1-Q3 2026).
  5. Annual per-capita out-of-pocket (OOP) health expenditure by state (outpatient, inpatient, total,
     female, male) from 2025-26 Nigeria Mini DHS Key Indicators Report (PR166.pdf, Table 17, PDF p. 40),
     plus FMOH/NBS 2023-2024 National Health Accounts national benchmark.
"""

from __future__ import annotations

import csv
import os
import re
import subprocess
from pathlib import Path
from typing import Any

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw"
DATA_DIR = ROOT / "data"


def load_dim_state() -> list[dict[str, str]]:
    with (DATA_DIR / "dim_state.csv").open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def load_dim_population() -> dict[str, int]:
    with (DATA_DIR / "dim_population.csv").open(encoding="utf-8", newline="") as f:
        return {r["state_code"]: int(r["population_2023"]) for r in csv.DictReader(f)}


def build_state_lookup(dim_state: list[dict[str, str]]) -> dict[str, str]:
    lookup: dict[str, str] = {}
    for r in dim_state:
        code = r["state_code"]
        name = r["state"].strip()
        lookup[name.lower()] = code
        lookup[name.lower().replace(" ", "")] = code
        lookup[name.lower().replace("-", " ")] = code
    # Official aliases & source typos
    aliases = {
        "fct": "NG-FC",
        "fct abuja": "NG-FC",
        "fct-abuja": "NG-FC",
        "fct-abuya": "NG-FC",  # typo in DHS PR166 Table 17 p. 40
        "abuja": "NG-FC",
        "federal capital territory": "NG-FC",
        "akwa-ibom": "NG-AK",
        "akwa ibom": "NG-AK",
        "cross-river": "NG-CR",
        "cross river": "NG-CR",
        "nassarawa": "NG-NA",
        "nasarawa": "NG-NA",
    }
    lookup.update(aliases)
    return lookup


def norm_state(raw_name: str, lookup: dict[str, str]) -> str | None:
    s = re.sub(r"\s+", " ", raw_name.strip())
    s = re.sub(r"\s+State$", "", s, flags=re.I).strip()
    key = s.lower()
    if key in lookup:
        return lookup[key]
    key2 = key.replace("-", " ").replace("_", " ")
    if key2 in lookup:
        return lookup[key2]
    key3 = key2.replace(" ", "")
    return lookup.get(key3)


def fmt_num(val: float | int | None, decimals: int = 2) -> str:
    if val is None:
        return ""
    if isinstance(val, int):
        return str(val)
    return f"{val:.{decimals}f}"


def extract_hdx_dhs(lookup: dict[str, str]) -> dict[str, dict[str, str]]:
    """Extract latest state-level immunization & malaria indicators from HDX DHS CSVs."""
    out: dict[str, dict[str, str]] = {}

    def read_dhs(fname: str) -> list[dict[str, str]]:
        with (RAW_DIR / fname).open(encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
        if rows and str(rows[0].get("ISO3", "")).startswith("#"):
            rows = rows[1:]
        return rows

    # 1a. Immunization (2025 Mini DHS & 2024 NDHS)
    imm_map_2025 = {
        "CH_VACC_C_BAS": "vacc_fully_basic_2025_pct",
        "CH_VACC_C_BCG": "vacc_bcg_2025_pct",
        "CH_VACC_C_DP3": "vacc_dpt3_2025_pct",
        "CH_VACC_C_MSL": "vacc_measles_2025_pct",
        "CH_VACC_C_NON": "vacc_zero_dose_2025_pct",
    }
    imm_map_2024 = {
        "CH_VACC_C_BAS": "vacc_fully_basic_2024_pct",
        "CH_VACC_C_NON": "vacc_zero_dose_2024_pct",
    }
    for row in read_dhs("immunization_subnational_nga.csv"):
        code = norm_state(row.get("Location", ""), lookup)
        if not code:
            continue
        yr = row.get("SurveyYear", "")
        iid = row.get("IndicatorId", "")
        val = row.get("Value", "").strip()
        if not val:
            continue
        rec = out.setdefault(code, {})
        if yr == "2025" and iid in imm_map_2025:
            rec[imm_map_2025[iid]] = fmt_num(float(val), 1)
        elif yr == "2024" and iid in imm_map_2024:
            rec[imm_map_2024[iid]] = fmt_num(float(val), 1)

    # 1b. Select Malaria Indicators (2024 NDHS)
    mal_ind_map = {
        "ML_NETP_H_ITN": "malaria_hh_with_itn_2024_pct",
        "ML_NETC_C_ITN": "malaria_u5_slept_itn_2024_pct",
        "ML_FEVT_C_ADV": "malaria_u5_fever_treatment_sought_2024_pct",
        "ML_AMLD_C_ACT": "malaria_u5_fever_took_act_2024_pct",
        "ML_IPTP_W_3SP": "malaria_iptp_3plus_2024_pct",
    }
    for row in read_dhs("select-malaria-indicators_subnational_nga.csv"):
        code = norm_state(row.get("Location", ""), lookup)
        if not code or row.get("SurveyYear") != "2024":
            continue
        iid = row.get("IndicatorId", "")
        val = row.get("Value", "").strip()
        if val and iid in mal_ind_map:
            out.setdefault(code, {})[mal_ind_map[iid]] = fmt_num(float(val), 1)

    # 1c. Malaria Parasitemia (2021 NMIS)
    mal_para_map = {
        "ML_PMAL_C_MSY": "malaria_prevalence_microscopy_2021_pct",
        "ML_PMAL_C_RDT": "malaria_prevalence_rdt_2021_pct",
    }
    for row in read_dhs("malaria-parasitemia_subnational_nga.csv"):
        code = norm_state(row.get("Location", ""), lookup)
        if not code or row.get("SurveyYear") != "2021":
            continue
        iid = row.get("IndicatorId", "")
        val = row.get("Value", "").strip()
        if val and iid in mal_para_map:
            out.setdefault(code, {})[mal_para_map[iid]] = fmt_num(float(val), 1)

    return out


def extract_cholera_ncdc_w09_2025(lookup: dict[str, str]) -> dict[str, dict[str, str]]:
    """Extract cumulative state-level cholera cases, deaths, and CFR from NCDC Sitrep W09 2025 Table 7 (PDF p. 6)."""
    pdf_path = RAW_DIR / "NCDC_Cholera_Sitrep_W09_2025.pdf"
    txt = subprocess.check_output(
        ["pdftotext", "-layout", "-f", "6", "-l", "6", str(pdf_path), "-"],
        text=True,
        errors="ignore",
    )
    out: dict[str, dict[str, str]] = {}
    # Match numbered rows 1..25 in Table 7
    # Columns near the right: <cases> <deaths or -> <cfr%> [optional RDT / Culture]
    row_re = re.compile(
        r"^\s*(\d{1,2})\s+([A-Za-z][A-Za-z\-\s]{1,18}?)\s+(Active)?\s*.*?\s+(\d[\d,]*)\s+(\d+|-)+\s+(\d+\.\d+)%(?:\s|$)"
    )
    for line in txt.splitlines():
        m = row_re.match(line)
        if not m:
            continue
        idx = int(m.group(1))
        if not (1 <= idx <= 37):
            continue
        raw_state = m.group(2).strip()
        code = norm_state(raw_state, lookup)
        if not code:
            raise ValueError(f"Unmapped cholera state in Table 7: {raw_state!r} | line={line!r}")
        active_flag = m.group(3)
        cases = int(m.group(4).replace(",", ""))
        deaths_raw = m.group(5)
        deaths = 0 if deaths_raw == "-" else int(deaths_raw)
        cfr = float(m.group(6))
        out[code] = {
            "cholera_suspected_cases_2025_w09": str(cases),
            "cholera_deaths_2025_w09": str(deaths),
            "cholera_cfr_2025_w09_pct": fmt_num(cfr, 1),
            "cholera_outbreak_status_2025_w09": "Active" if active_flag else "Reported (inactive W7-W9)",
        }
    return out


def extract_jar_2026_workforce(lookup: dict[str, str], pop_map: dict[str, int]) -> dict[str, dict[str, str]]:
    """Extract Q1-Q3 2026 state workforce in post from JAR 2026 State Summary Scorecards (PDF pp. 196-231)."""
    pdf_path = RAW_DIR / "JAR_2026_Report.pdf"
    out: dict[str, dict[str, str]] = {}

    cadre_patterns = [
        ("doctors_in_post_2026", r"([\d,]+)\s+doctors"),
        ("nurses_in_post_2026", r"([\d,]+)\s+nurses"),
        ("midwives_in_post_2026", r"([\d,]+)\s+midwives"),
        ("pharmacists_in_post_2026", r"([\d,]+)\s+pharmacists"),
        ("lab_scientists_in_post_2026", r"([\d,]+)\s+lab\s+scientists"),
        ("chws_in_post_2026", r"([\d,]+)\s+CHWs"),
    ]

    for p in range(196, 234):
        txt = subprocess.check_output(
            ["pdftotext", "-f", str(p), "-l", str(p), str(pdf_path), "-"],
            text=True,
            errors="ignore",
        )
        m_state = re.search(r"([A-Za-z\s\-]+State|FCT|Federal Capital Territory)\s+summary scorecard", txt, re.I)
        if not m_state:
            continue
        code = norm_state(m_state.group(1), lookup)
        if not code:
            raise ValueError(f"Unmapped JAR 2026 scorecard state on p.{p}: {m_state.group(1)!r}")

        m_wf = re.search(r"Workforce in post:(.*?)(?:KEY INITIATIVES|MAJOR CHALLENGES|$)", txt, re.S | re.I)
        wf_str = re.sub(r"\s+", " ", m_wf.group(1)).strip() if m_wf else ""
        rec: dict[str, str] = {
            "doctors_in_post_2026": "",
            "nurses_in_post_2026": "",
            "midwives_in_post_2026": "",
            "pharmacists_in_post_2026": "",
            "lab_scientists_in_post_2026": "",
            "chws_in_post_2026": "",
            "doctors_per_10k_pop_2026": "",
            "nurses_midwives_per_10k_pop_2026": "",
            "workforce_2026_source_page": f"PDF p. {p}",
        }
        if not wf_str or "not reported" in wf_str.lower():
            rec["workforce_2026_reporting_status"] = "Not reported in JAR 2026 scorecard"
        else:
            rec["workforce_2026_reporting_status"] = "Reported"
            for col, pat in cadre_patterns:
                mc = re.search(pat, wf_str, re.I)
                if mc:
                    rec[col] = str(int(mc.group(1).replace(",", "")))
            pop = pop_map[code]
            if rec["doctors_in_post_2026"]:
                rec["doctors_per_10k_pop_2026"] = fmt_num(int(rec["doctors_in_post_2026"]) / pop * 10000.0, 2)
            if rec["nurses_in_post_2026"] or rec["midwives_in_post_2026"]:
                n_val = int(rec["nurses_in_post_2026"]) if rec["nurses_in_post_2026"] else 0
                m_val = int(rec["midwives_in_post_2026"]) if rec["midwives_in_post_2026"] else 0
                rec["nurses_midwives_per_10k_pop_2026"] = fmt_num((n_val + m_val) / pop * 10000.0, 2)
        out[code] = rec

    return out


def extract_nhfs_2023_tables(lookup: dict[str, str]) -> dict[str, dict[str, str]]:
    """Extract state-level Essential Drugs, Oxytocin/MgSO4 Delivery Equipment, and SBA readiness from NHFS_2023_Tables.xlsx."""
    wb = openpyxl.load_workbook(RAW_DIR / "NHFS_2023_Tables.xlsx", read_only=True, data_only=True)
    out: dict[str, dict[str, str]] = {}

    # 1. Drugs and Equipment (Essential Drugs: Primary, Secondary, Total)
    ws = wb["Drugs and Equipment"]
    for i, row in enumerate(ws.iter_rows(values_only=True)):
        if i < 3 or i > 42:
            continue
        st = row[1]
        if not st or not isinstance(st, str):
            continue
        code = norm_state(st, lookup)
        if not code:
            continue
        rec = out.setdefault(code, {})
        if row[2] is not None:
            rec["nhfs_2023_essential_drugs_primary_pct"] = fmt_num(float(row[2]), 2)
        if row[3] is not None:
            rec["nhfs_2023_essential_drugs_secondary_pct"] = fmt_num(float(row[3]), 2)
        if row[4] is not None:
            rec["nhfs_2023_essential_drugs_total_pct"] = fmt_num(float(row[4]), 2)

    # 2. Drugs and Equipment_ D (Oxytocin, MgSO4, Basic Delivery Equipment: Total is col 7)
    ws_d = wb["Drugs and Equipment_ D"]
    for i, row in enumerate(ws_d.iter_rows(values_only=True)):
        if i < 3 or i > 45:
            continue
        st = row[1]
        if not st or not isinstance(st, str):
            continue
        code = norm_state(st, lookup)
        if not code:
            continue
        rec = out.setdefault(code, {})
        if len(row) > 7 and row[7] is not None:
            rec["nhfs_2023_oxytocin_mgso4_delivery_total_pct"] = fmt_num(float(row[7]), 2)

    # 3. HRH_SBA (Skilled Birth Attendant including CHEW: Primary col 2, Secondary col 3, Total col 4)
    ws_sba = wb["HRH_SBA"]
    for i, row in enumerate(ws_sba.iter_rows(values_only=True)):
        if i < 3 or i > 45:
            continue
        st = row[1]
        if not st or not isinstance(st, str):
            continue
        code = norm_state(st, lookup)
        if not code:
            continue
        rec = out.setdefault(code, {})
        if row[2] is not None:
            rec["nhfs_2023_sba_including_chew_primary_pct"] = fmt_num(float(row[2]), 2)
        if row[3] is not None:
            rec["nhfs_2023_sba_including_chew_secondary_pct"] = fmt_num(float(row[3]), 2)
        if row[4] is not None:
            rec["nhfs_2023_sba_including_chew_total_pct"] = fmt_num(float(row[4]), 2)

    wb.close()
    return out


def extract_mini_dhs_2025_26_oop(lookup: dict[str, str]) -> dict[str, dict[str, str]]:
    """Extract state-level annual per-capita OOP health expenditure from 2025-26 Mini DHS Table 17 (PDF p. 40)."""
    pdf_path = RAW_DIR / "Nigeria_Mini_DHS_2025_26_PR166.pdf"
    txt = subprocess.check_output(
        ["pdftotext", "-layout", "-f", "40", "-l", "40", str(pdf_path), "-"],
        text=True,
        errors="ignore",
    )
    out: dict[str, dict[str, str]] = {}
    in_state_section = False
    zones = {"north central", "north east", "north west", "south east", "south south", "south west"}

    # Each state line has 12 numeric columns:
    # Female: outpat, inpat, total, pop | Male: outpat, inpat, total, pop | Total: outpat, inpat, total, pop
    num_re = re.compile(r"^\s+([A-Za-z][A-Za-z\-\s]+?)\s+((?:[\d,]+\s+){11}[\d,]+)\s*$")
    for line in txt.splitlines():
        if line.strip() == "State":
            in_state_section = True
            continue
        if not in_state_section:
            continue
        if line.strip().startswith("Total") or line.strip().startswith("Wealth"):
            break
        m = num_re.match(line)
        if not m:
            continue
        raw_name = m.group(1).strip()
        if raw_name.lower() in zones:
            continue
        code = norm_state(raw_name, lookup)
        if not code:
            raise ValueError(f"Unmapped Mini DHS Table 17 state: {raw_name!r}")
        nums = [int(x.replace(",", "")) for x in m.group(2).split()]
        if len(nums) != 12:
            raise ValueError(f"Expected 12 numbers for {raw_name}, got {len(nums)}")
        out[code] = {
            "oop_female_total_per_capita_2025_26_naira": str(nums[2]),
            "oop_male_total_per_capita_2025_26_naira": str(nums[6]),
            "oop_outpatient_per_capita_2025_26_naira": str(nums[8]),
            "oop_inpatient_per_capita_2025_26_naira": str(nums[9]),
            "oop_total_per_capita_2025_26_naira": str(nums[10]),
        }
    return out


def write_csv(path: Path, fieldnames: list[str], rows: list[dict[str, Any]]) -> None:
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in fieldnames})


def main() -> None:
    dim_state = load_dim_state()
    pop_map = load_dim_population()
    lookup = build_state_lookup(dim_state)

    # Read existing fact_state_health.csv preserving every existing row & column
    with (DATA_DIR / "fact_state_health.csv").open(encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        orig_fieldnames = list(reader.fieldnames or [])
        orig_fact_rows = list(reader)
    orig_by_code = {r["state_code"]: r for r in orig_fact_rows}

    dhs_data = extract_hdx_dhs(lookup)
    cholera_data = extract_cholera_ncdc_w09_2025(lookup)
    wf_data = extract_jar_2026_workforce(lookup, pop_map)
    nhfs_data = extract_nhfs_2023_tables(lookup)
    oop_data = extract_mini_dhs_2025_26_oop(lookup)

    # 1. Write fact_state_disease_immunization.csv
    dis_cols = [
        "state_code", "state",
        "vacc_fully_basic_2025_pct", "vacc_bcg_2025_pct", "vacc_dpt3_2025_pct",
        "vacc_measles_2025_pct", "vacc_zero_dose_2025_pct",
        "vacc_2025_year", "vacc_2025_source",
        "vacc_fully_basic_2024_pct", "vacc_zero_dose_2024_pct", "vacc_2024_year",
        "malaria_hh_with_itn_2024_pct", "malaria_u5_slept_itn_2024_pct",
        "malaria_u5_fever_treatment_sought_2024_pct", "malaria_u5_fever_took_act_2024_pct",
        "malaria_iptp_3plus_2024_pct", "malaria_indicators_2024_year", "malaria_indicators_2024_source",
        "malaria_prevalence_microscopy_2021_pct", "malaria_prevalence_rdt_2021_pct",
        "malaria_parasitemia_2021_year", "malaria_parasitemia_2021_source",
        "cholera_suspected_cases_2025_w09", "cholera_deaths_2025_w09",
        "cholera_cfr_2025_w09_pct", "cholera_outbreak_status_2025_w09",
        "cholera_2025_period", "cholera_2025_source",
    ]
    dis_rows = []
    for st in dim_state:
        code = st["state_code"]
        d = dhs_data.get(code, {})
        c = cholera_data.get(code, {})
        dis_rows.append({
            "state_code": code,
            "state": st["state"],
            **{k: d.get(k, "") for k in dis_cols if k.startswith("vacc_") or k.startswith("malaria_")},
            "vacc_2025_year": "2025-26 Mini DHS (NG2025DHS)",
            "vacc_2025_source": "HDX / DHS Program — immunization_subnational_nga.csv (Dec 2026)",
            "vacc_2024_year": "2024 NDHS (NG2024DHS)",
            "malaria_indicators_2024_year": "2024 NDHS (NG2024DHS)",
            "malaria_indicators_2024_source": "HDX / DHS Program — select-malaria-indicators_subnational_nga.csv (Dec 2026)",
            "malaria_parasitemia_2021_year": "2021 NMIS (NG2021MIS)",
            "malaria_parasitemia_2021_source": "HDX / DHS Program — malaria-parasitemia_subnational_nga.csv (Dec 2026)",
            "cholera_suspected_cases_2025_w09": c.get("cholera_suspected_cases_2025_w09", ""),
            "cholera_deaths_2025_w09": c.get("cholera_deaths_2025_w09", ""),
            "cholera_cfr_2025_w09_pct": c.get("cholera_cfr_2025_w09_pct", ""),
            "cholera_outbreak_status_2025_w09": c.get("cholera_outbreak_status_2025_w09", "Not reported in Epi W1-W9 2025"),
            "cholera_2025_period": "Epi Week 1-9, 2025 (as of 2 Mar 2025)",
            "cholera_2025_source": "NCDC Cholera Situation Report Epi Week 9, 2025 (PDF p. 6, Table 7)",
        })
    write_csv(DATA_DIR / "fact_state_disease_immunization.csv", dis_cols, dis_rows)

    # 2. Write fact_state_workforce_readiness.csv
    wf_cols = [
        "state_code", "state",
        "doctors_in_post_2026", "nurses_in_post_2026", "midwives_in_post_2026",
        "pharmacists_in_post_2026", "lab_scientists_in_post_2026", "chws_in_post_2026",
        "doctors_per_10k_pop_2026", "nurses_midwives_per_10k_pop_2026",
        "workforce_2026_reporting_status", "workforce_2026_year",
        "workforce_2026_source", "workforce_2026_source_page",
        "nhfs_2023_essential_drugs_primary_pct", "nhfs_2023_essential_drugs_secondary_pct",
        "nhfs_2023_essential_drugs_total_pct", "nhfs_2023_basic_equipment_total_pct",
        "nhfs_2023_anc_services_total_pct", "nhfs_2023_oxytocin_mgso4_delivery_total_pct",
        "nhfs_2023_sba_including_chew_primary_pct", "nhfs_2023_sba_including_chew_secondary_pct",
        "nhfs_2023_sba_including_chew_total_pct",
        "nhfs_2023_year", "nhfs_2023_source",
    ]
    wf_rows = []
    for st in dim_state:
        code = st["state_code"]
        w = wf_data.get(code, {})
        n = nhfs_data.get(code, {})
        o = orig_by_code[code]
        wf_rows.append({
            "state_code": code,
            "state": st["state"],
            "doctors_in_post_2026": w.get("doctors_in_post_2026", ""),
            "nurses_in_post_2026": w.get("nurses_in_post_2026", ""),
            "midwives_in_post_2026": w.get("midwives_in_post_2026", ""),
            "pharmacists_in_post_2026": w.get("pharmacists_in_post_2026", ""),
            "lab_scientists_in_post_2026": w.get("lab_scientists_in_post_2026", ""),
            "chws_in_post_2026": w.get("chws_in_post_2026", ""),
            "doctors_per_10k_pop_2026": w.get("doctors_per_10k_pop_2026", ""),
            "nurses_midwives_per_10k_pop_2026": w.get("nurses_midwives_per_10k_pop_2026", ""),
            "workforce_2026_reporting_status": w.get("workforce_2026_reporting_status", "No JAR 2026 scorecard submitted"),
            "workforce_2026_year": "Q1-Q3 2026",
            "workforce_2026_source": "JAR 2026 Statistical Book (Chapter 13.4 State Summary Scorecards)",
            "workforce_2026_source_page": w.get("workforce_2026_source_page", ""),
            "nhfs_2023_essential_drugs_primary_pct": n.get("nhfs_2023_essential_drugs_primary_pct", ""),
            "nhfs_2023_essential_drugs_secondary_pct": n.get("nhfs_2023_essential_drugs_secondary_pct", ""),
            "nhfs_2023_essential_drugs_total_pct": n.get("nhfs_2023_essential_drugs_total_pct", o.get("nhfs_2023_essential_drugs_pct", "")),
            "nhfs_2023_basic_equipment_total_pct": o.get("nhfs_2023_basic_equipment_pct", ""),
            "nhfs_2023_anc_services_total_pct": o.get("nhfs_2023_anc_services_pct", ""),
            "nhfs_2023_oxytocin_mgso4_delivery_total_pct": n.get("nhfs_2023_oxytocin_mgso4_delivery_total_pct", ""),
            "nhfs_2023_sba_including_chew_primary_pct": n.get("nhfs_2023_sba_including_chew_primary_pct", ""),
            "nhfs_2023_sba_including_chew_secondary_pct": n.get("nhfs_2023_sba_including_chew_secondary_pct", ""),
            "nhfs_2023_sba_including_chew_total_pct": n.get("nhfs_2023_sba_including_chew_total_pct", ""),
            "nhfs_2023_year": "2023",
            "nhfs_2023_source": "NBS / FMOH National Health Facility Survey (NHFS) 2023 Tables (NHFS_2023_Tables.xlsx)",
        })
    write_csv(DATA_DIR / "fact_state_workforce_readiness.csv", wf_cols, wf_rows)

    # 3. Write fact_state_oop_spending.csv
    oop_cols = [
        "state_code", "state",
        "oop_outpatient_per_capita_2025_26_naira",
        "oop_inpatient_per_capita_2025_26_naira",
        "oop_total_per_capita_2025_26_naira",
        "oop_female_total_per_capita_2025_26_naira",
        "oop_male_total_per_capita_2025_26_naira",
        "oop_2025_26_year", "oop_2025_26_source", "oop_2025_26_source_page",
        "nha_2024_national_oop_share_pct",
        "nha_2024_national_oop_total_trillion_naira",
        "nha_2024_national_oop_per_capita_naira",
        "nha_2024_national_benchmark_note",
    ]
    oop_rows = []
    for st in dim_state:
        code = st["state_code"]
        op = oop_data.get(code, {})
        oop_rows.append({
            "state_code": code,
            "state": st["state"],
            "oop_outpatient_per_capita_2025_26_naira": op.get("oop_outpatient_per_capita_2025_26_naira", ""),
            "oop_inpatient_per_capita_2025_26_naira": op.get("oop_inpatient_per_capita_2025_26_naira", ""),
            "oop_total_per_capita_2025_26_naira": op.get("oop_total_per_capita_2025_26_naira", ""),
            "oop_female_total_per_capita_2025_26_naira": op.get("oop_female_total_per_capita_2025_26_naira", ""),
            "oop_male_total_per_capita_2025_26_naira": op.get("oop_male_total_per_capita_2025_26_naira", ""),
            "oop_2025_26_year": "2025-26",
            "oop_2025_26_source": "NPC / FMOH / ICF 2025-26 Nigeria Mini DHS Key Indicators Report (PR166.pdf)",
            "oop_2025_26_source_page": "PDF p. 40 (Table 17)",
            "nha_2024_national_oop_share_pct": "62.2",
            "nha_2024_national_oop_total_trillion_naira": "6.4",
            "nha_2024_national_oop_per_capita_naira": "28600",
            "nha_2024_national_benchmark_note": "National FMOH/NBS NHA 2023-2024 benchmark (not state-specific); state OOP figures above are from 2025-26 Mini DHS Table 17 (national avg NGN 70,319)",
        })
    write_csv(DATA_DIR / "fact_state_oop_spending.csv", oop_cols, oop_rows)

    # 4. Append key summary columns to fact_state_health.csv (preserving 100% of existing columns & values)
    new_summary_cols = [
        "vacc_fully_basic_2025_pct",
        "vacc_zero_dose_2025_pct",
        "malaria_prevalence_rdt_2021_pct",
        "malaria_hh_with_itn_2024_pct",
        "cholera_suspected_cases_2025_w09",
        "cholera_deaths_2025_w09",
        "cholera_cfr_2025_w09_pct",
        "doctors_in_post_2026",
        "nurses_in_post_2026",
        "doctors_per_10k_pop_2026",
        "nhfs_2023_sba_including_chew_total_pct",
        "oop_total_per_capita_2025_26_naira",
    ]
    base_cols = [c for c in orig_fieldnames if c not in new_summary_cols]
    merged_cols = base_cols + new_summary_cols
    dis_by_code = {r["state_code"]: r for r in dis_rows}
    wf_by_code = {r["state_code"]: r for r in wf_rows}
    oop_by_code = {r["state_code"]: r for r in oop_rows}

    merged_rows = []
    for row in orig_fact_rows:
        code = row["state_code"]
        new_row = {k: row[k] for k in base_cols}
        new_row["vacc_fully_basic_2025_pct"] = dis_by_code[code]["vacc_fully_basic_2025_pct"]
        new_row["vacc_zero_dose_2025_pct"] = dis_by_code[code]["vacc_zero_dose_2025_pct"]
        new_row["malaria_prevalence_rdt_2021_pct"] = dis_by_code[code]["malaria_prevalence_rdt_2021_pct"]
        new_row["malaria_hh_with_itn_2024_pct"] = dis_by_code[code]["malaria_hh_with_itn_2024_pct"]
        new_row["cholera_suspected_cases_2025_w09"] = dis_by_code[code]["cholera_suspected_cases_2025_w09"]
        new_row["cholera_deaths_2025_w09"] = dis_by_code[code]["cholera_deaths_2025_w09"]
        new_row["cholera_cfr_2025_w09_pct"] = dis_by_code[code]["cholera_cfr_2025_w09_pct"]
        new_row["doctors_in_post_2026"] = wf_by_code[code]["doctors_in_post_2026"]
        new_row["nurses_in_post_2026"] = wf_by_code[code]["nurses_in_post_2026"]
        new_row["doctors_per_10k_pop_2026"] = wf_by_code[code]["doctors_per_10k_pop_2026"]
        new_row["nhfs_2023_sba_including_chew_total_pct"] = wf_by_code[code]["nhfs_2023_sba_including_chew_total_pct"]
        new_row["oop_total_per_capita_2025_26_naira"] = oop_by_code[code]["oop_total_per_capita_2025_26_naira"]
        merged_rows.append(new_row)
    write_csv(DATA_DIR / "fact_state_health.csv", merged_cols, merged_rows)

    print(f"Wrote fact_state_disease_immunization.csv: {len(dis_rows)} rows")
    print(f"  DHS 2025 vacc covered: {sum(1 for r in dis_rows if r['vacc_fully_basic_2025_pct'])}/37")
    print(f"  DHS 2024 malaria indicators covered: {sum(1 for r in dis_rows if r['malaria_hh_with_itn_2024_pct'])}/37")
    print(f"  NMIS 2021 malaria parasitemia covered: {sum(1 for r in dis_rows if r['malaria_prevalence_rdt_2021_pct'])}/37")
    print(f"  NCDC 2025 W09 cholera covered: {sum(1 for r in dis_rows if r['cholera_suspected_cases_2025_w09'])}/37 (cases={sum(int(r['cholera_suspected_cases_2025_w09']) for r in dis_rows if r['cholera_suspected_cases_2025_w09'])}, deaths={sum(int(r['cholera_deaths_2025_w09']) for r in dis_rows if r['cholera_deaths_2025_w09'])})")
    print(f"Wrote fact_state_workforce_readiness.csv: {len(wf_rows)} rows")
    print(f"  JAR 2026 doctors covered: {sum(1 for r in wf_rows if r['doctors_in_post_2026'])}/37 (total doctors={sum(int(r['doctors_in_post_2026']) for r in wf_rows if r['doctors_in_post_2026'])})")
    print(f"  JAR 2026 nurses covered: {sum(1 for r in wf_rows if r['nurses_in_post_2026'])}/37 (total nurses={sum(int(r['nurses_in_post_2026']) for r in wf_rows if r['nurses_in_post_2026'])})")
    print(f"  NHFS 2023 essential drugs covered: {sum(1 for r in wf_rows if r['nhfs_2023_essential_drugs_total_pct'])}/37")
    print(f"  NHFS 2023 SBA covered: {sum(1 for r in wf_rows if r['nhfs_2023_sba_including_chew_total_pct'])}/37")
    print(f"Wrote fact_state_oop_spending.csv: {len(oop_rows)} rows")
    print(f"  Mini DHS 2025-26 OOP covered: {sum(1 for r in oop_rows if r['oop_total_per_capita_2025_26_naira'])}/37")
    oop_vals = [(r["state"], int(r["oop_total_per_capita_2025_26_naira"])) for r in oop_rows if r["oop_total_per_capita_2025_26_naira"]]
    if oop_vals:
        lo = min(oop_vals, key=lambda x: x[1])
        hi = max(oop_vals, key=lambda x: x[1])
        print(f"  OOP min={lo[0]} (NGN {lo[1]:,}), max={hi[0]} (NGN {hi[1]:,})")
    print(f"Updated fact_state_health.csv: {len(merged_rows)} rows, {len(merged_cols)} columns (was {len(orig_fieldnames)})")


if __name__ == "__main__":
    main()
