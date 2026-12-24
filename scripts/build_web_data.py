#!/usr/bin/env python3
"""Generate compact static JSON bundles in web/public/data/ from validated star-schema CSVs."""

from __future__ import annotations

import csv
import json
from collections import defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
RAW_DIR = ROOT / "raw"
OUT_DIR = ROOT / "web" / "public" / "data"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def opt_float(v: str) -> float | None:
    return float(v) if v != "" else None


def opt_int(v: str) -> int | None:
    return int(v) if v != "" else None


def main() -> None:
    dim_state = read_csv(DATA_DIR / "dim_state.csv")
    dim_lga = read_csv(DATA_DIR / "dim_lga.csv")
    dim_facility = read_csv(DATA_DIR / "dim_facility.csv")
    dim_pop = {r["state_code"]: r for r in read_csv(DATA_DIR / "dim_population.csv")}
    fact_health = {r["state_code"]: r for r in read_csv(DATA_DIR / "fact_state_health.csv")}
    fact_snap = {r["facility_id"]: r for r in read_csv(DATA_DIR / "fact_facility_snapshot.csv")}
    manifest = read_csv(RAW_DIR / "manifest.csv")
    validation = json.loads((DATA_DIR / "validation_summary.json").read_text(encoding="utf-8"))

    st_agg: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    lga_agg: dict[str, dict[str, Any]] = {}

    for r in dim_lga:
        lga_agg[r["lga_id"]] = {
            "lga_id": r["lga_id"],
            "lga": r["lga"],
            "state_code": r["state_code"],
            "state": r["state"],
            "total": 0,
            "primary": 0,
            "secondary": 0,
            "tertiary": 0,
            "public_tagged": 0,
            "public_primary_tagged": 0,
            "private_tagged": 0,
            "fbo_tagged": 0,
            "ngo_tagged": 0,
            "unknown_ownership": 0,
            "missing_type": 0,
            "lat_sum": 0.0,
            "lon_sum": 0.0,
            "coord_n": 0,
        }

    fac_tuples: list[list[Any]] = []
    for f in dim_facility:
        fid = f["facility_id"]
        sc = f["state_code"]
        lid = f["lga_id"]
        snap = fact_snap[fid]

        a = st_agg[sc]
        a["total"] += 1
        lvl = f["facility_level"]
        if lvl == "Primary":
            a["primary"] += 1
        elif lvl == "Secondary":
            a["secondary"] += 1
        elif lvl == "Tertiary":
            a["tertiary"] += 1
        else:
            a["missing_level"] += 1

        a["public"] += int(snap["is_public"])
        a["public_primary"] += int(snap["is_public_primary"])
        a["private"] += int(snap["is_private"])
        a["faith_based"] += int(snap["is_faith_based"])
        a["ngo"] += int(snap["is_ngo"])
        a["unknown_ownership"] += int(snap["missing_ownership"])
        a["valid_coords"] += int(snap["has_valid_coordinates"])
        a["missing_type"] += int(snap["missing_type"])
        a["missing_status"] += int(snap["missing_operating_status"])

        lat = float(f["latitude"]) if f["latitude"] else None
        lon = float(f["longitude"]) if f["longitude"] else None

        if lid in lga_agg:
            la = lga_agg[lid]
            la["total"] += 1
            if lvl == "Primary":
                la["primary"] += 1
            elif lvl == "Secondary":
                la["secondary"] += 1
            elif lvl == "Tertiary":
                la["tertiary"] += 1
            la["public_tagged"] += int(snap["is_public"])
            la["public_primary_tagged"] += int(snap["is_public_primary"])
            la["private_tagged"] += int(snap["is_private"])
            la["fbo_tagged"] += int(snap["is_faith_based"])
            la["ngo_tagged"] += int(snap["is_ngo"])
            la["unknown_ownership"] += int(snap["missing_ownership"])
            la["missing_type"] += int(snap["missing_type"])
            if lat is not None and lon is not None:
                la["lat_sum"] += lat
                la["lon_sum"] += lon
                la["coord_n"] += 1

        fac_tuples.append([
            fid,
            f["facility_name"],
            sc,
            f["state"],
            f["lga"],
            f["facility_type"] or None,
            f["facility_level"] or None,
            f["ownership_group"],
            round(lat, 5) if lat is not None else None,
            round(lon, 5) if lon is not None else None,
            f["coordinate_flag"],
        ])

    states_out: list[dict[str, Any]] = []
    for s in dim_state:
        sc = s["state_code"]
        st = s["state"]
        pop = int(dim_pop[sc]["population_2023"])
        h = fact_health[sc]
        a = st_agg[sc]

        total_fac = a["total"]
        prim_fac = a["primary"]
        pub_prim = a["public_primary"]
        fac_per_100k = round((total_fac / pop) * 100_000, 2) if total_fac > 0 else None
        people_per_fac = round(pop / total_fac) if total_fac > 0 else None
        prim_per_100k = round((prim_fac / pop) * 100_000, 2) if prim_fac > 0 else None
        people_per_prim = round(pop / prim_fac) if prim_fac > 0 else None
        pub_prim_per_100k = round((pub_prim / pop) * 100_000, 2) if pub_prim > 0 else None

        b26 = opt_float(h["approved_health_budget_2026_naira"])
        s26 = opt_float(h["spending_h1_2026_naira"])
        fp26 = opt_float(h["health_fiscal_priority_h1_2026_pct"])
        b25 = opt_float(h["approved_health_budget_2025_naira"])
        s25 = opt_float(h["spending_h1_2025_naira"])

        ins26 = opt_int(h["insurance_enrolled_q3_2026"])
        ins25 = opt_int(h["insurance_enrolled_q3_2025"])
        ins_cov_pct = round((ins26 / pop) * 100, 2) if ins26 is not None else None
        uninsured = (pop - ins26) if ins26 is not None else None

        b26_per_person = round(b26 / pop, 2) if b26 is not None else None
        s26_per_person = round(s26 / pop, 2) if s26 is not None else None
        exec_h1_pct = round((s26 / b26) * 100, 2) if (s26 is not None and b26 is not None and b26 > 0) else None

        states_out.append({
            "state_code": sc,
            "state": st,
            "zone": s["zone"],
            "population_2023": pop,
            "facilities_total": total_fac,
            "facilities_primary": prim_fac,
            "facilities_secondary": a["secondary"],
            "facilities_tertiary": a["tertiary"],
            "facilities_missing_level": a["missing_level"],
            "ownership_public": a["public"],
            "ownership_public_primary": pub_prim,
            "ownership_private": a["private"],
            "ownership_faith_based": a["faith_based"],
            "ownership_ngo": a["ngo"],
            "ownership_unknown": a["unknown_ownership"],
            "valid_coordinates": a["valid_coords"],
            "valid_coordinate_pct": round((a["valid_coords"] / total_fac) * 100, 2) if total_fac > 0 else None,
            "missing_type": a["missing_type"],
            "missing_operating_status": a["missing_status"],
            "facilities_per_100k": fac_per_100k,
            "people_per_facility": people_per_fac,
            "primary_per_100k": prim_per_100k,
            "people_per_primary": people_per_prim,
            "public_primary_per_100k": pub_prim_per_100k,
            "approved_budget_2026_naira": b26,
            "budget_2026_per_person_naira": b26_per_person,
            "budget_2026_year": h["budget_2026_year"] or None,
            "budget_2026_source_page": h["budget_2026_source_page"] or None,
            "spending_h1_2026_naira": s26,
            "spending_h1_2026_per_person_naira": s26_per_person,
            "spending_h1_2026_year": h["spending_h1_2026_year"] or None,
            "spending_h1_2026_source_page": h["spending_h1_2026_source_page"] or None,
            "h1_2026_execution_pct": exec_h1_pct,
            "health_fiscal_priority_h1_2026_pct": fp26,
            "approved_budget_2025_naira": b25,
            "spending_h1_2025_naira": s25,
            "insurance_enrolled_q3_2026": ins26,
            "insurance_coverage_pct_q3_2026": ins_cov_pct,
            "uninsured_people_q3_2026_vs_2023_pop": uninsured,
            "insurance_2026_year": h["insurance_2026_year"] or None,
            "insurance_2026_source_page": h["insurance_2026_source_page"] or None,
            "insurance_enrolled_q3_2025": ins25,
        })

    lgas_out = []
    for la in sorted(lga_agg.values(), key=lambda x: (x["state"], x["lga"])):
        cn = la["coord_n"]
        lgas_out.append({
            "lga_id": la["lga_id"],
            "lga": la["lga"],
            "state_code": la["state_code"],
            "state": la["state"],
            "total": la["total"],
            "primary": la["primary"],
            "secondary": la["secondary"],
            "tertiary": la["tertiary"],
            "public_tagged": la["public_tagged"],
            "public_primary_tagged": la["public_primary_tagged"],
            "private_tagged": la["private_tagged"],
            "fbo_tagged": la["fbo_tagged"],
            "ngo_tagged": la["ngo_tagged"],
            "unknown_ownership": la["unknown_ownership"],
            "missing_type": la["missing_type"],
            "lat": round(la["lat_sum"] / cn, 4) if cn else None,
            "lon": round(la["lon_sum"] / cn, 4) if cn else None,
        })

    c = validation["counts"]
    pop_34 = sum(s["population_2023"] for s in states_out if s["approved_budget_2026_naira"] is not None)
    summary_out = {
        "generated_at": "2026-12-24",
        "headlines": {
            "who_total_facilities": c["who_published_total_facilities"],
            "who_located_facilities": c["who_published_located_facilities"],
            "who_unlocated_facilities": c["who_published_unlocated_facilities"],
            "who_located_pct": round((c["who_published_located_facilities"] / c["who_published_total_facilities"]) * 100, 2),
            "population_2023": c["population_2023_total"],
            "facilities_per_100k_located": round((c["who_published_located_facilities"] / c["population_2023_total"]) * 100_000, 2),
            "people_per_located_facility": round(c["population_2023_total"] / c["who_published_located_facilities"]),
            "primary_facilities": c["level_breakdown"].get("Primary", 0),
            "public_primary_tagged": sum(s["ownership_public_primary"] for s in states_out),
            "unknown_ownership_count": c["missing_ownership"],
            "unknown_ownership_pct": round((c["missing_ownership"] / c["facilities_in_table"]) * 100, 2),
            "missing_operating_status_count": c["missing_operating_status"],
            "missing_type_count": c["missing_facility_type"],
            "lgas_count": c["lgas_in_facility_source"],
            "insurance_enrolled_q3_2026": c["insurance_q3_2026_total"],
            "insurance_enrolled_q3_2025": c["insurance_q3_2025_total"],
            "insurance_coverage_pct_q3_2026": round((c["insurance_q3_2026_total"] / c["population_2023_total"]) * 100, 2),
            "uninsured_q3_2026_vs_2023_pop": c["population_2023_total"] - c["insurance_q3_2026_total"],
            "approved_budget_2026_total_naira": c["approved_health_budget_2026_total_naira"],
            "approved_budget_2026_states_reporting": c["approved_health_budget_2026_states_reporting"],
            "approved_budget_2026_per_person_34_states": round(c["approved_health_budget_2026_total_naira"] / pop_34, 2),
            "spending_h1_2026_total_naira": c["spending_h1_2026_total_naira"],
            "spending_h1_2026_states_reporting": c["spending_h1_2026_states_reporting"],
            "spending_h1_2026_per_person_34_states": round(c["spending_h1_2026_total_naira"] / pop_34, 2),
            "h1_2026_execution_pct_34_states": round((c["spending_h1_2026_total_naira"] / c["approved_health_budget_2026_total_naira"]) * 100, 2),
        },
        "validation": validation,
        "manifest": manifest,
    }

    (OUT_DIR / "summary.json").write_text(json.dumps(summary_out, separators=(",", ":")), encoding="utf-8")
    (OUT_DIR / "states.json").write_text(json.dumps(states_out, separators=(",", ":")), encoding="utf-8")
    (OUT_DIR / "lgas.json").write_text(json.dumps(lgas_out, separators=(",", ":")), encoding="utf-8")
    cols_json = json.dumps(["id", "name", "state_code", "state", "lga", "type", "level", "ownership_group", "lat", "lon", "coord_flag"], separators=(",", ":"))
    rows_lines = ",\n".join(json.dumps(r, separators=(",", ":")) for r in fac_tuples)
    (OUT_DIR / "facilities.json").write_text(
        f'{{"columns":{cols_json},"rows":[\n{rows_lines}\n]}}',
        encoding="utf-8",
    )
    print("Wrote web JSON bundles to", OUT_DIR)


if __name__ == "__main__":
    main()
