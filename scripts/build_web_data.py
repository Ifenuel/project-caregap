#!/usr/bin/env python3
"""Enrich fact_state_health.csv with verified NHFS 2023 readiness tables & Osun 2026 approved budget,
update raw/manifest.csv, generate simplified nigeria_states.geojson, and sync CSVs to web/public/data/."""

from __future__ import annotations

import csv
import hashlib
import json
import math
import shutil
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw"
DATA_DIR = ROOT / "data"
WEB_DATA = ROOT / "web" / "public" / "data"
WEB_DATA.mkdir(parents=True, exist_ok=True)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def norm_state(name: str) -> str:
    s = name.strip().lower()
    aliases = {
        "abuja federal capital territory": "fct",
        "federal capital territory": "fct",
        "fct abuja": "fct",
        "nassarawa": "nasarawa",
    }
    return aliases.get(s, s)


def extract_nhfs_table(ws, start_keyword: str) -> dict[str, float]:
    rows = list(ws.iter_rows(values_only=True))
    start_idx = None
    for i, r in enumerate(rows):
        joined = " ".join(str(c) for c in r if c is not None)
        if start_keyword.lower() in joined.lower():
            start_idx = i
            break
    if start_idx is None:
        raise ValueError(f"Could not find table '{start_keyword}' in sheet {ws.title}")

    out: dict[str, float] = {}
    for r in rows[start_idx + 1 : start_idx + 46]:
        vals = [c for c in r if c is not None]
        if not vals:
            continue
        # First row has [' State', 'Abia', prim, sec, total, se]
        if isinstance(vals[0], str) and vals[0].strip().lower() == "state" and len(vals) >= 5:
            st_name = str(vals[1]).strip()
            total_val = float(vals[4])
        elif isinstance(vals[0], str) and len(vals) >= 4:
            st_name = vals[0].strip()
            if st_name.lower() in ("total", "geopolitical zone", "public primary"):
                if st_name.lower() == "total" and len(out) >= 35:
                    break
                continue
            try:
                total_val = float(vals[3])
            except (TypeError, ValueError):
                continue
        else:
            continue
        out[norm_state(st_name)] = round(total_val, 2)
    return out


def dp_simplify(pts: list[list[float]], tol: float) -> list[list[float]]:
    if len(pts) <= 4:
        return pts
    # Iterative Douglas-Peucker
    keep = [False] * len(pts)
    keep[0] = True
    keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]
        bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        denom = dx * dx + dy * dy
        max_d = -1.0
        max_i = -1
        for i in range(a + 1, b):
            px, py = pts[i]
            if denom == 0.0:
                d = math.hypot(px - ax, py - ay)
            else:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / denom))
                d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
            if d > max_d:
                max_d = d
                max_i = i
        if max_d > tol and max_i != -1:
            keep[max_i] = True
            stack.append((a, max_i))
            stack.append((max_i, b))
    res = [pts[i] for i, k in enumerate(keep) if k]
    if len(res) < 4:
        return pts[:4]
    return res


def round_ring(ring: list[list[float]], tol: float = 0.008) -> list[list[float]]:
    simp = dp_simplify(ring, tol)
    out = [[round(p[0], 4), round(p[1], 4)] for p in simp]
    if out[0] != out[-1]:
        out.append(out[0])
    return out


def main() -> None:
    # 1. Read dim_state canonical map
    with (DATA_DIR / "dim_state.csv").open(encoding="utf-8", newline="") as f:
        dim_states = list(csv.DictReader(f))
    by_norm = {norm_state(r["state"]): r for r in dim_states}
    assert len(by_norm) == 37, f"Expected 37 states, got {len(by_norm)}"

    # 2. Extract NHFS 2023 readiness tables
    wb = openpyxl.load_workbook(RAW_DIR / "NHFS_2023_Tables.xlsx", read_only=True, data_only=True)
    drugs = extract_nhfs_table(wb["Drugs and Equipment"], "Essential Drugs Available")
    equip = extract_nhfs_table(wb["Drugs and Equipment"], "Basic Medical Equipment")
    anc = extract_nhfs_table(wb["Type of Services"], "Provide ANC Services")
    wb.close()

    for label, tbl in [("drugs", drugs), ("equip", equip), ("anc", anc)]:
        missing = [r["state"] for r in dim_states if norm_state(r["state"]) not in tbl]
        assert not missing, f"NHFS {label} missing states: {missing}"
    print(f"NHFS 2023 matched 37/37 states across Essential Drugs, Basic Equipment, and ANC Services.")

    # 3. Enrich fact_state_health.csv (preserve all existing columns & rows, add Osun 2026 approved budget + NHFS 2023 columns)
    fact_path = DATA_DIR / "fact_state_health.csv"
    with fact_path.open(encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        orig_fields = list(reader.fieldnames or [])
        rows = list(reader)

    new_cols = [
        "nhfs_2023_essential_drugs_pct",
        "nhfs_2023_basic_equipment_pct",
        "nhfs_2023_anc_services_pct",
        "readiness_2023_year",
        "readiness_2023_source",
    ]
    fieldnames = orig_fields + [c for c in new_cols if c not in orig_fields]

    for row in rows:
        key = norm_state(row["state"])
        row["nhfs_2023_essential_drugs_pct"] = f"{drugs[key]:.2f}"
        row["nhfs_2023_basic_equipment_pct"] = f"{equip[key]:.2f}"
        row["nhfs_2023_anc_services_pct"] = f"{anc[key]:.2f}"
        row["readiness_2023_year"] = "2023"
        row["readiness_2023_source"] = "NBS / FMOH National Health Facility Survey (NHFS) 2023 Tables"

        # Add Osun State official 2026 Approved Health Budget (keep H1 2026 spending blank!)
        if row["state_code"] == "NG-OS" and not row["approved_health_budget_2026_naira"]:
            row["approved_health_budget_2026_naira"] = "59228722510.00"
            row["budget_2026_year"] = "2026"
            row["budget_2026_source"] = "Osun State Government Q1 2026 Budget Implementation Report"
            row["budget_2026_source_page"] = "PDF p. 17 (Table 4, NCOA 052100000000)"
            row["budget_2026_cited_origin"] = "Osun State 2026 Original Approved Budget (osunstate.gov.ng)"

    with fact_path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        w.writerows(rows)
    print(f"Updated {fact_path} ({len(rows)} rows, {len(fieldnames)} columns).")

    # 4. Update raw/manifest.csv with new official sources
    manifest_path = RAW_DIR / "manifest.csv"
    with manifest_path.open(encoding="utf-8", newline="") as f:
        m_reader = csv.DictReader(f)
        m_fields = list(m_reader.fieldnames or [])
        m_rows = list(m_reader)

    existing_files = {r["file_name"] for r in m_rows}
    additions = [
        {
            "source_name": "geoBoundaries Nigeria ADM1 State Boundaries (GRID3)",
            "file_name": "geoBoundaries-NGA-ADM1_simplified.geojson",
            "source_url": "https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/NGA/ADM1/geoBoundaries-NGA-ADM1_simplified.geojson",
            "download_date": "2026-12-24",
            "sha256": sha256_file(RAW_DIR / "geoBoundaries-NGA-ADM1_simplified.geojson"),
            "status": "downloaded",
            "notes": "37 official ADM1 polygons (36 states + FCT), CC BY 4.0, simplified to web/public/data/nigeria_states.geojson",
        },
        {
            "source_name": "NBS / FMOH National Health Facility Survey (NHFS) 2023 Tables",
            "file_name": "NHFS_2023_Tables.xlsx",
            "source_url": "https://microdata.nigerianstat.gov.ng/index.php/catalog/149/download/1094",
            "download_date": "2026-12-24",
            "sha256": sha256_file(RAW_DIR / "NHFS_2023_Tables.xlsx"),
            "status": "downloaded",
            "notes": "Official NBS published state readiness tables (36 states + FCT): Essential Drugs, Basic Medical Equipment, and ANC Services (2023).",
        },
        {
            "source_name": "Osun State Government Q1 2026 Budget Implementation Report",
            "file_name": "Q1-2026-OSUN-STATE-BIR.pdf",
            "source_url": "https://www.osunstate.gov.ng/wp-content/uploads/2026/04/Q1-2026-OSUN-STATE-BIR.pdf",
            "download_date": "2026-12-24",
            "sha256": "",
            "status": "verified_online",
            "notes": "Table 4 (p. 17) NCOA 052100000000 Ministry of Health 2026 Original Approved Budget = NGN 59,228,722,510.00. H1/Q2 2026 BIR not yet published; H1 spending left blank.",
        },
    ]
    for add in additions:
        if add["file_name"] not in existing_files:
            m_rows.append(add)

    with manifest_path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=m_fields)
        w.writeheader()
        w.writerows(m_rows)
    print(f"Updated {manifest_path} ({len(m_rows)} entries).")

    # 5. Build simplified web/public/data/nigeria_states.geojson with canonical state_code/state/zone
    raw_gj = json.loads((RAW_DIR / "geoBoundaries-NGA-ADM1_simplified.geojson").read_text(encoding="utf-8"))
    out_features = []
    matched = set()
    for feat in raw_gj["features"]:
        shape_name = feat["properties"].get("shapeName", "")
        key = norm_state(shape_name)
        assert key in by_norm, f"Unmatched GeoJSON state: {shape_name}"
        st = by_norm[key]
        matched.add(st["state_code"])
        geom = feat["geometry"]
        if geom["type"] == "Polygon":
            new_coords = [round_ring(r) for r in geom["coordinates"]]
        elif geom["type"] == "MultiPolygon":
            new_coords = [[round_ring(r) for r in poly] for poly in geom["coordinates"]]
        else:
            raise ValueError(f"Unexpected geometry type: {geom['type']}")
        out_features.append(
            {
                "type": "Feature",
                "properties": {
                    "state_code": st["state_code"],
                    "state": st["state"],
                    "zone": st["zone"],
                    "shapeName": shape_name,
                },
                "geometry": {
                    "type": geom["type"],
                    "coordinates": new_coords,
                },
            }
        )
    assert len(matched) == 37, f"Expected 37 matched states, got {len(matched)}"
    gj_out = {"type": "FeatureCollection", "features": out_features}
    gj_path = WEB_DATA / "nigeria_states.geojson"
    gj_path.write_text(json.dumps(gj_out, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {gj_path} ({gj_path.stat().st_size / 1024:.1f} KB, 37/37 states matched).")

    # 6. Sync all star-schema CSVs + manifest.csv + validation_summary.json into web/public/data/
    csv_files = [
        DATA_DIR / "dim_state.csv",
        DATA_DIR / "dim_lga.csv",
        DATA_DIR / "dim_population.csv",
        DATA_DIR / "fact_state_health.csv",
        DATA_DIR / "fact_facility_snapshot.csv",
        RAW_DIR / "manifest.csv",
        DATA_DIR / "validation_summary.json",
    ]
    for src in csv_files:
        dst = WEB_DATA / src.name
        shutil.copy2(src, dst)
        print(f"Synced {src.name} -> {dst} ({dst.stat().st_size / 1024:.1f} KB)")

    # Web-facing facility CSV keeps only the columns Facility Search uses.
    web_facility_cols = [
        "facility_id", "facility_name", "state_code", "state", "lga",
        "facility_type", "facility_level", "ownership_group",
        "latitude", "longitude", "coordinate_flag",
    ]
    with (DATA_DIR / "dim_facility.csv").open(encoding="utf-8", newline="") as f_in, \
         (WEB_DATA / "dim_facility.csv").open("w", encoding="utf-8", newline="") as f_out:
        reader = csv.DictReader(f_in)
        writer = csv.DictWriter(f_out, fieldnames=web_facility_cols, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(reader)
    web_fac = WEB_DATA / "dim_facility.csv"
    print(f"Wrote web {web_fac.name} ({web_fac.stat().st_size / 1024:.1f} KB, 19,618 rows)")



    # 7. Generate compact CSV rollups from dim_facility.csv for instant initial page load
    # (while dim_facility.csv itself is lazy-loaded client-side for Facility Search)
    from collections import defaultdict
    st_agg: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    lga_agg: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    with (DATA_DIR / "dim_facility.csv").open(encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            sc = r["state_code"]
            li = r["lga_id"]
            lvl = (r["facility_level"] or "").strip()
            own = (r["ownership_group"] or "Unknown").strip()
            ft = (r["facility_type"] or "").strip()
            os_val = (r["operating_status"] or "").strip()
            cf = (r["coordinate_flag"] or "").strip()

            st_agg[sc]["facilities_total"] += 1
            if lvl == "Primary":
                st_agg[sc]["facilities_primary"] += 1
            elif lvl == "Secondary":
                st_agg[sc]["facilities_secondary"] += 1
            elif lvl == "Tertiary":
                st_agg[sc]["facilities_tertiary"] += 1
            else:
                st_agg[sc]["facilities_missing_level"] += 1

            if own == "Public":
                st_agg[sc]["ownership_public"] += 1
                if lvl == "Primary":
                    st_agg[sc]["ownership_public_primary"] += 1
            elif own == "Private":
                st_agg[sc]["ownership_private"] += 1
            elif own == "Faith-Based":
                st_agg[sc]["ownership_faith_based"] += 1
            elif own == "NGO / CBO":
                st_agg[sc]["ownership_ngo"] += 1
            else:
                st_agg[sc]["ownership_unknown"] += 1

            if cf == "valid":
                st_agg[sc]["valid_coordinates"] += 1
            if not ft:
                st_agg[sc]["missing_type"] += 1
            if not os_val:
                st_agg[sc]["missing_operating_status"] += 1

            lga_agg[li]["total"] += 1
            if lvl == "Primary":
                lga_agg[li]["primary"] += 1
            elif lvl == "Secondary":
                lga_agg[li]["secondary"] += 1
            elif lvl == "Tertiary":
                lga_agg[li]["tertiary"] += 1
            if own == "Public":
                lga_agg[li]["public_tagged"] += 1
                if lvl == "Primary":
                    lga_agg[li]["public_primary_tagged"] += 1
            elif own == "Private":
                lga_agg[li]["private_tagged"] += 1
            elif own == "Faith-Based":
                lga_agg[li]["fbo_tagged"] += 1
            elif own == "NGO / CBO":
                lga_agg[li]["ngo_tagged"] += 1
            else:
                lga_agg[li]["unknown_ownership"] += 1
            if not ft:
                lga_agg[li]["missing_type"] += 1

    st_fields = [
        "state_code", "facilities_total", "facilities_primary", "facilities_secondary",
        "facilities_tertiary", "facilities_missing_level", "ownership_public",
        "ownership_public_primary", "ownership_private", "ownership_faith_based",
        "ownership_ngo", "ownership_unknown", "valid_coordinates", "missing_type",
        "missing_operating_status",
    ]
    with (WEB_DATA / "agg_state_facilities.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=st_fields)
        w.writeheader()
        for r in dim_states:
            sc = r["state_code"]
            row = {"state_code": sc}
            for k in st_fields[1:]:
                row[k] = st_agg[sc].get(k, 0)
            w.writerow(row)

    lga_fields = [
        "lga_id", "total", "primary", "secondary", "tertiary",
        "public_tagged", "public_primary_tagged", "private_tagged",
        "fbo_tagged", "ngo_tagged", "unknown_ownership", "missing_type",
    ]
    with (DATA_DIR / "dim_lga.csv").open(encoding="utf-8", newline="") as f:
        dim_lgas = list(csv.DictReader(f))
    with (WEB_DATA / "agg_lga_facilities.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=lga_fields)
        w.writeheader()
        for r in dim_lgas:
            li = r["lga_id"]
            row = {"lga_id": li}
            for k in lga_fields[1:]:
                row[k] = int(lga_agg[li].get(k, 0))
            w.writerow(row)
    print(f"Wrote agg_state_facilities.csv (37 rows) and agg_lga_facilities.csv ({len(dim_lgas)} rows).")


if __name__ == "__main__":
    main()
