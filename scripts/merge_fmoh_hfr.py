#!/usr/bin/env python3
"""Build the CareGap NG facility dimension with Nigeria's FMOH Health Facility Registry as the BASE.

Base source: official FMOH NHFR records (NHFR 2026 + NHFR 2024) published in the GRID3 NGA Health
Facilities v4.0 GeoPackage (2026-10-22). FMOH facility IDs, names, types, levels, ownership, state
and LGA are canonical.

Rules:
- Keep every unique FMOH NHFR record (after internal nhfr2026/nhfr2024 deduplication) as a base row
  with facility_id NHFR_<GRID3 unique_id>.
- Include New Adeoyo State Hospital (SN_96DFE3524B, Oyo / Ibadan South West), a GRID3 v2 record that
  carries no NHFR tag, as an explicitly included GRID3 supplemental record (facility_id GRID3_<id>).
- Match base records to the 19,618 WHO Africa RDHUB geolocated records (one WHO record per base record).
  A matched base record keeps its FMOH attributes and borrows WHO coordinates only when the FMOH
  record has none.
- Append WHO Africa RDHUB records that match no base record as supplemental rows (facility_id HFL_*).
- Keep every ungeolocated facility and flag it (has_coordinates=false, coordinate_flag=missing, blank lat/lon).
- Rebuild fact_facility_snapshot.csv, agg_state_facilities.csv, agg_lga_facilities.csv, and update raw/manifest.csv.
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import re
import shutil
import sqlite3
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
RAW_DIR = ROOT / "raw"
WEB_DATA = ROOT / "web" / "public" / "data"
GPKG_PATH = Path("/tmp/hfr-merge/grid3_nga_health_facility_v4.gpkg")

GPKG_URL = (
    "https://data.humdata.org/dataset/8fc250b2-5805-4f7a-8818-031efab5b36c/"
    "resource/68a37a8f-80ef-4b80-a343-da8bf54c4d62/download/grid3_nga_health_facility_v4.gpkg"
)
GPKG_SOURCE_LABEL = "FMOH NHFR (GRID3 NGA Health Facilities v4.0, 2026-10-22)"

GENERIC_WORDS_RE = re.compile(
    r"\b("
    r"primary health cent(?:re|er)|model primary health cent(?:re|er)|"
    r"comprehensive health cent(?:re|er)|basic health cent(?:re|er)|"
    r"p\.?h\.?c\.?|c\.?h\.?c\.?|b\.?h\.?c\.?|"
    r"health post|health clinic|health cent(?:re|er)|"
    r"general hospital|teaching hospital|specialist hospital|federal medical cent(?:re|er)|"
    r"hospital|clinic|cent(?:re|er)|maternity home|maternity|dispensary|medical|nursing home|nursing"
    r")\b"
)


def norm_state_key(s: str) -> str:
    v = (s or "").strip().lower()
    if v.startswith("fct") or "federal capital" in v or v == "abuja":
        return "fct"
    if v == "nassarawa":
        return "nasarawa"
    return v


def norm_lga(s: str) -> str:
    v = (s or "").strip().lower()
    v = v.replace("/", " ").replace("-", " ").replace("'", "")
    v = re.sub(r"\bl\.?g\.?a\.?\b", "", v)
    v = re.sub(r"[^a-z0-9]+", " ", v)
    return re.sub(r"\s+", " ", v).strip()


def norm_core_name(s: str) -> str:
    v = (s or "").strip().lower()
    v = GENERIC_WORDS_RE.sub(" ", v)
    v = re.sub(r"[^a-z0-9]+", " ", v)
    return re.sub(r"\s+", " ", v).strip()


def norm_full_name(s: str) -> str:
    v = (s or "").strip().lower()
    v = re.sub(r"[^a-z0-9]+", " ", v)
    return re.sub(r"\s+", " ", v).strip()


def token_jaccard(a: str, b: str) -> float:
    ta = set(a.split())
    tb = set(b.split())
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta | tb)


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def valid_nga_coords(lat: object, lon: object) -> tuple[bool, float | None, float | None]:
    if lat is None or lon is None:
        return False, None, None
    try:
        la = float(lat)
        lo = float(lon)
    except (TypeError, ValueError):
        return False, None, None
    if not (math.isfinite(la) and math.isfinite(lo)):
        return False, None, None
    if 4.0 <= la <= 14.0 and 2.5 <= lo <= 15.0:
        return True, la, lo
    return False, None, None


def clean_level(v: str | None) -> str:
    s = (v or "").strip()
    if s in ("Primary", "Secondary", "Tertiary"):
        return s
    return ""


def clean_ownership(v: str | None) -> tuple[str, str]:
    s = (v or "").strip()
    if s.lower() == "public":
        return "Public", "Public"
    if s.lower() == "private":
        return "Private", "Private"
    return "", "Unknown"


def clean_status(v: str | None) -> str:
    s = (v or "").strip()
    if s in ("Functional", "Not-Functional", "Closed"):
        return s
    return ""


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    if not GPKG_PATH.exists():
        raise FileNotFoundError(f"Missing GeoPackage: {GPKG_PATH}")

    # Load canonical state & LGA dimensions
    dim_states = list(csv.DictReader((DATA_DIR / "dim_state.csv").open(encoding="utf-8")))
    state_by_key = {norm_state_key(r["state"]): (r["state_code"], r["state"]) for r in dim_states}

    dim_lgas = list(csv.DictReader((DATA_DIR / "dim_lga.csv").open(encoding="utf-8")))
    lga_lookup: dict[tuple[str, str], tuple[str, str]] = {}
    lgas_by_state: dict[str, list[tuple[str, str, str]]] = defaultdict(list)
    for r in dim_lgas:
        nl = norm_lga(r["lga"])
        lga_lookup[(r["state_code"], nl)] = (r["lga_id"], r["lga"])
        lgas_by_state[r["state_code"]].append((nl, r["lga_id"], r["lga"]))

    lga_alias_cache: dict[tuple[str, str], tuple[str, str]] = {}

    def resolve_lga(sc: str, raw_lga: str) -> tuple[str, str]:
        nl = norm_lga(raw_lga)
        if not nl:
            return "", ""
        if (sc, nl) in lga_lookup:
            return lga_lookup[(sc, nl)]
        if (sc, nl) in lga_alias_cache:
            return lga_alias_cache[(sc, nl)]
        # Common FCT & Nigeria LGA aliases
        aliases = {
            "municipal area council": "abuja municipal",
            "amac": "abuja municipal",
            "abuja municipal area council": "abuja municipal",
            "bekwara": "bekwarra",
            "birni kudu": "birnin kudu",
            "birnin gwarri": "birnin gwari",
            "dambam": "damban",
            "danmusa": "dan musa",
            "garum mallam": "garun mallam",
            "gwer": "gwer east",
            "ife east area office": "ife east",
            "ilesha east": "ilesa east",
            "ilesha west": "ilesa west",
            "isuikwuato": "isiukwuato",
            "kaita": "kaita",
            "kiri kasamma": "kiri kasama",
            "markudi": "makurdi",
            "muya": "munya",
            "nasarawa eggon": "nasarawa egon",
            "nassarawa": "nasarawa",
            "obioma ngwa": "obi ngwa",
            "obingwa": "obi ngwa",
            "olamabolo": "olamaboro",
            "omuma": "omumma",
            "orile agege": "agege",
            "oshodi isolo": "oshodi isolo",
            "patigi": "pategi",
            "shagamu": "sagamu",
            "shomolu": "somolu",
            "tarmua": "tarmuwa",
            "unuimo": "onuimo",
            "yagba east": "yagba east",
            "zango kataf": "zangon kataf",
        }
        alt = aliases.get(nl)
        if alt and (sc, alt) in lga_lookup:
            res = lga_lookup[(sc, alt)]
            lga_alias_cache[(sc, nl)] = res
            return res
        # Fuzzy fallback within same state (>= 0.84 similarity)
        best_score = 0.0
        best_res = ("", raw_lga.strip())
        for cand_nl, lid, lname in lgas_by_state[sc]:
            score = SequenceMatcher(None, nl, cand_nl).ratio()
            if score > best_score:
                best_score = score
                best_res = (lid, lname)
        if best_score >= 0.84:
            lga_alias_cache[(sc, nl)] = best_res
            return best_res
        res = ("", raw_lga.strip())
        lga_alias_cache[(sc, nl)] = res
        return res

    # 1. Load the original WHO Africa RDHUB facilities (19,618) from the preserved snapshot.
    #    raw/who_rdhub_dim_facility.csv is the pre-merge WHO-only dim_facility, so re-runs are idempotent.
    who_snapshot = RAW_DIR / "who_rdhub_dim_facility.csv"
    who_orig = list(csv.DictReader(who_snapshot.open(encoding="utf-8")))
    who_rows = [r for r in who_orig if r["facility_id"].startswith("HFL_")]
    assert len(who_rows) == 19618, f"Expected 19618 WHO rows, got {len(who_rows)}"

    # Build WHO lookup structures
    who_records: list[dict[str, str]] = []
    who_by_exact: dict[tuple[str, str, str], list[int]] = defaultdict(list)
    who_by_state_name: dict[tuple[str, str], list[int]] = defaultdict(list)
    who_grid: dict[tuple[str, int, int], list[int]] = defaultdict(list)
    who_meta: list[dict[str, object]] = []

    for idx, r in enumerate(who_rows):
        rec = {
            "facility_id": r["facility_id"],
            "facility_name": r["facility_name"],
            "state": r["state"],
            "state_code": r["state_code"],
            "lga_id": r["lga_id"],
            "lga": r["lga"],
            "facility_type": r["facility_type"],
            "facility_level": r["facility_level"],
            "ownership": r["ownership"],
            "ownership_group": r["ownership_group"] or "Unknown",
            "operating_status": r["operating_status"],
            "latitude": r["latitude"],
            "longitude": r["longitude"],
            "coordinate_flag": r["coordinate_flag"] or "valid",
            "has_coordinates": "true",
            "nhfr_uid": "",
            "source_registry": "WHO Africa RDHUB",
            "source_list": r["source_list"],
        }
        who_records.append(rec)
        sc = rec["state_code"]
        nlga = norm_lga(rec["lga"])
        ncore = norm_core_name(rec["facility_name"])
        nfull = norm_full_name(rec["facility_name"])
        lat = float(rec["latitude"])
        lon = float(rec["longitude"])
        who_meta.append({
            "sc": sc, "nlga": nlga, "ncore": ncore, "nfull": nfull,
            "lat": lat, "lon": lon, "matched": False,
        })
        if ncore:
            who_by_exact[(sc, nlga, ncore)].append(idx)
            who_by_state_name[(sc, ncore)].append(idx)
        # 0.005 deg grid cell (~550m)
        gx, gy = int(math.floor(lat / 0.005)), int(math.floor(lon / 0.005))
        who_grid[(sc, gx, gy)].append(idx)

    # 2. Load FMOH NHFR records from GRID3 v4.0 GeoPackage
    conn = sqlite3.connect(str(GPKG_PATH))
    cur = conn.cursor()
    raw_nhfr = cur.execute("""
        SELECT unique_id, nhfr_facility_code, facility_name, state_standard, lga_standard,
               facility_level, facility_type, facility_ownership, functional,
               latitude, longitude, input_data_sources
        FROM GRID3_NGA_health_facility_v4
        WHERE LOWER(COALESCE(input_data_sources, '')) LIKE '%nhfr2026%'
           OR LOWER(COALESCE(input_data_sources, '')) LIKE '%nhfr2024%'
    """).fetchall()
    conn.close()
    print(f"Loaded {len(raw_nhfr):,} raw FMOH NHFR records from GRID3 v4.0")

    # 3. Internal NHFR deduplication (unlinked nhfr2026 + nhfr2024 twins & duplicate nhfr_facility_code)
    parsed_nhfr: list[dict[str, object]] = []
    for row in raw_nhfr:
        uid, code, name, st_raw, lga_raw, lvl, ftype, own, func, lat, lon, srcs = row
        st_key = norm_state_key(st_raw)
        if st_key not in state_by_key:
            continue
        sc, canon_state = state_by_key[st_key]
        has_c, la, lo = valid_nga_coords(lat, lon)
        own_val, own_grp = clean_ownership(own)
        lid, canon_lga = resolve_lga(sc, lga_raw or "")
        srcs_l = (srcs or "").lower()
        parsed_nhfr.append({
            "unique_id": (uid or "").strip(),
            "nhfr_uid": (code or "").strip(),
            "facility_name": (name or "").strip(),
            "state_code": sc,
            "state": canon_state,
            "lga_id": lid,
            "lga": canon_lga or (lga_raw or "").strip(),
            "nlga": norm_lga(canon_lga or (lga_raw or "")),
            "ncore": norm_core_name(name or ""),
            "nfull": norm_full_name(name or ""),
            "facility_level": clean_level(lvl),
            "facility_type": (ftype or "").strip(),
            "ownership": own_val,
            "ownership_group": own_grp,
            "operating_status": clean_status(func),
            "has_coords": has_c,
            "lat": la,
            "lon": lo,
            "has_2026": "nhfr2026" in srcs_l,
            "has_2024": "nhfr2024" in srcs_l,
            "input_data_sources": (srcs or "").strip(),
        })

    # Sort so richer records come first: has_coords, has_2026, has nhfr_uid, has level, has ownership
    parsed_nhfr.sort(
        key=lambda x: (
            1 if x["has_coords"] else 0,
            1 if x["has_2026"] else 0,
            1 if x["nhfr_uid"] else 0,
            1 if x["facility_level"] else 0,
            1 if x["ownership"] else 0,
        ),
        reverse=True,
    )

    def merge_into(dst: dict[str, object], src: dict[str, object]) -> None:
        if not dst["nhfr_uid"] and src["nhfr_uid"]:
            dst["nhfr_uid"] = src["nhfr_uid"]
        if not dst["facility_level"] and src["facility_level"]:
            dst["facility_level"] = src["facility_level"]
        if not dst["facility_type"] and src["facility_type"]:
            dst["facility_type"] = src["facility_type"]
        if not dst["ownership"] and src["ownership"]:
            dst["ownership"] = src["ownership"]
            dst["ownership_group"] = src["ownership_group"]
        if not dst["operating_status"] and src["operating_status"]:
            dst["operating_status"] = src["operating_status"]
        if not dst["has_coords"] and src["has_coords"]:
            dst["has_coords"] = True
            dst["lat"] = src["lat"]
            dst["lon"] = src["lon"]

    dedup_nhfr: list[dict[str, object]] = []
    seen_code: dict[str, int] = {}
    seen_key: dict[tuple[str, str, str], int] = {}
    internal_dups = 0

    for item in parsed_nhfr:
        code = str(item["nhfr_uid"])
        if code and code in seen_code:
            merge_into(dedup_nhfr[seen_code[code]], item)
            internal_dups += 1
            continue
        k = (str(item["state_code"]), str(item["nlga"]), str(item["ncore"]))
        if len(str(item["ncore"])) >= 5 and k in seen_key:
            # Merge only if one is missing coords OR they are within 500m of each other
            existing = dedup_nhfr[seen_key[k]]
            same_place = (
                (not existing["has_coords"])
                or (not item["has_coords"])
                or haversine_m(float(existing["lat"]), float(existing["lon"]), float(item["lat"]), float(item["lon"])) <= 500.0
            )
            if same_place:
                merge_into(existing, item)
                internal_dups += 1
                continue
        new_idx = len(dedup_nhfr)
        dedup_nhfr.append(item)
        if code:
            seen_code[code] = new_idx
        if len(str(item["ncore"])) >= 5 and k not in seen_key:
            seen_key[k] = new_idx

    print(f"After internal NHFR dedup: {len(dedup_nhfr):,} unique NHFR records ({internal_dups:,} internal duplicates merged)")

    # 3b. Explicitly include New Adeoyo State Hospital (GRID3 v2 record without an NHFR tag)
    EXTRA_GRID3_IDS = {"SN_96DFE3524B": "New Adeoyo State Hospital"}
    conn = sqlite3.connect(str(GPKG_PATH))
    extra_rows = []
    for xid in EXTRA_GRID3_IDS:
        extra_rows += conn.execute("""
            SELECT unique_id, nhfr_facility_code, facility_name, state_standard, lga_standard,
                   facility_level, facility_type, facility_ownership, functional,
                   latitude, longitude, input_data_sources
            FROM GRID3_NGA_health_facility_v4 WHERE unique_id = ?
        """, (xid,)).fetchall()
    conn.close()
    assert len(extra_rows) == len(EXTRA_GRID3_IDS), f"Expected {len(EXTRA_GRID3_IDS)} explicit GRID3 rows, got {len(extra_rows)}"
    extra_items: list[dict[str, object]] = []
    for row in extra_rows:
        uid, code, name, st_raw, lga_raw, lvl, ftype, own, func, lat, lon, srcs = row
        sc, canon_state = state_by_key[norm_state_key(st_raw)]
        has_c, la, lo = valid_nga_coords(lat, lon)
        own_val, own_grp = clean_ownership(own)
        lid, canon_lga = resolve_lga(sc, lga_raw or "")
        extra_items.append({
            "unique_id": (uid or "").strip(),
            "nhfr_uid": (code or "").strip(),
            "facility_name": (name or "").strip(),
            "state_code": sc,
            "state": canon_state,
            "lga_id": lid,
            "lga": canon_lga or (lga_raw or "").strip(),
            "nlga": norm_lga(canon_lga or (lga_raw or "")),
            "ncore": norm_core_name(name or ""),
            "nfull": norm_full_name(name or ""),
            "facility_level": clean_level(lvl),
            "facility_type": (ftype or "").strip(),
            "ownership": own_val,
            "ownership_group": own_grp,
            "operating_status": clean_status(func),
            "has_coords": has_c,
            "lat": la,
            "lon": lo,
            "input_data_sources": (srcs or "").strip(),
            "is_extra_grid3": True,
        })

    # 4. Match the FMOH NHFR base (plus the explicit GRID3 record) against WHO Africa RDHUB
    matched_rules = Counter()
    who_enriched_ownership = 0
    who_enriched_status = 0
    who_enriched_level = 0
    who_enriched_uid = 0
    new_nhfr_rows: list[dict[str, str]] = []

    def enrich_who(w_idx: int, item: dict[str, object]) -> None:
        nonlocal who_enriched_ownership, who_enriched_status, who_enriched_level, who_enriched_uid
        w = who_records[w_idx]
        w["source_registry"] = "WHO Africa RDHUB + FMOH NHFR"
        if not w["ownership"] and item["ownership"]:
            w["ownership"] = str(item["ownership"])
            w["ownership_group"] = str(item["ownership_group"])
            who_enriched_ownership += 1
        if not w["operating_status"] and item["operating_status"]:
            w["operating_status"] = str(item["operating_status"])
            who_enriched_status += 1
        if not w["facility_level"] and item["facility_level"]:
            w["facility_level"] = str(item["facility_level"])
            who_enriched_level += 1
        if not w["nhfr_uid"] and item["nhfr_uid"]:
            w["nhfr_uid"] = str(item["nhfr_uid"])
            who_enriched_uid += 1
        who_meta[w_idx]["matched"] = True

    base_items = dedup_nhfr + extra_items
    base_rows: list[dict[str, str]] = []
    coords_borrowed_from_who = 0
    who_match_of_base: dict[int, int] = {}

    for item in base_items:
        sc = str(item["state_code"])
        nlga = str(item["nlga"])
        ncore = str(item["ncore"])
        nfull = str(item["nfull"])
        has_c = bool(item["has_coords"])
        lat = item["lat"]
        lon = item["lon"]
        is_extra = bool(item.get("is_extra_grid3"))

        matched_w_idx: int | None = None
        rule_used = ""

        # Rule 1: Exact (state_code, norm_lga, norm_core_name)
        if ncore and (sc, nlga, ncore) in who_by_exact:
            cands = [i for i in who_by_exact[(sc, nlga, ncore)] if not who_meta[i]["matched"]]
            if len(cands) == 1:
                w_idx = cands[0]
                if (not has_c) or haversine_m(float(lat), float(lon), float(who_meta[w_idx]["lat"]), float(who_meta[w_idx]["lon"])) <= 5000.0:
                    matched_w_idx = w_idx
                    rule_used = "exact_lga_name"
            elif has_c:
                best_d = 5000.0
                for w_idx in cands:
                    d = haversine_m(float(lat), float(lon), float(who_meta[w_idx]["lat"]), float(who_meta[w_idx]["lon"]))
                    if d < best_d:
                        best_d = d
                        matched_w_idx = w_idx
                        rule_used = "exact_lga_name_nearest"

        # Rule 2: Spatial proximity (<= 300m) + name similarity
        if matched_w_idx is None and has_c:
            gx, gy = int(math.floor(float(lat) / 0.005)), int(math.floor(float(lon) / 0.005))
            best_score = 0.0
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for w_idx in who_grid.get((sc, gx + dx, gy + dy), ()):
                        wm = who_meta[w_idx]
                        if wm["matched"]:
                            continue
                        d = haversine_m(float(lat), float(lon), float(wm["lat"]), float(wm["lon"]))
                        if d > 300.0:
                            continue
                        wcore = str(wm["ncore"])
                        wfull = str(wm["nfull"])
                        jacc = token_jaccard(ncore, wcore) if (ncore and wcore) else 0.0
                        seq = SequenceMatcher(None, ncore or nfull, wcore or wfull).ratio()
                        if (jacc >= 0.50 or seq >= 0.65) or (d <= 100.0 and seq >= 0.50):
                            score = max(jacc, seq) - (d / 1000.0)
                            if score > best_score:
                                best_score = score
                                matched_w_idx = w_idx
                                rule_used = "spatial_300m_fuzzy"

        # Rule 3: Cross-LGA exact core name (len >= 6) with proximity <= 2km or unique in state if unlocated
        if matched_w_idx is None and len(ncore) >= 6 and (sc, ncore) in who_by_state_name:
            cands = [i for i in who_by_state_name[(sc, ncore)] if not who_meta[i]["matched"]]
            if has_c:
                best_d = 2000.0
                for w_idx in cands:
                    d = haversine_m(float(lat), float(lon), float(who_meta[w_idx]["lat"]), float(who_meta[w_idx]["lon"]))
                    if d < best_d:
                        best_d = d
                        matched_w_idx = w_idx
                        rule_used = "cross_lga_name_2km"
            elif len(cands) == 1:
                matched_w_idx = cands[0]
                rule_used = "unlocated_unique_state_name"

        out_lat, out_lon, out_has = lat, lon, has_c
        coord_note = ""
        if matched_w_idx is not None:
            matched_rules[rule_used] += 1
            who_meta[matched_w_idx]["matched"] = True
            if not has_c:
                w = who_records[matched_w_idx]
                ok, wla, wlo = valid_nga_coords(w["latitude"], w["longitude"])
                if ok:
                    out_lat, out_lon, out_has = wla, wlo, True
                    coords_borrowed_from_who += 1
                    coord_note = "coordinates from matched WHO Africa RDHUB record"

        if is_extra:
            fid = f"GRID3_{item['unique_id']}"
            registry = "GRID3 v4.0 (grid3v2)" + (" + WHO Africa RDHUB" if matched_w_idx is not None else "")
            src_list = "GRID3 NGA Health Facilities v4.0 (2026-10-22), grid3v2 source record"
        else:
            fid = f"NHFR_{item['unique_id']}"
            registry = "FMOH NHFR (via GRID3 v4.0)" + (" + WHO Africa RDHUB" if matched_w_idx is not None else "")
            src_list = GPKG_SOURCE_LABEL
        if matched_w_idx is not None:
            src_list += f"; matched WHO Africa RDHUB {who_records[matched_w_idx]['facility_id']}"
            if coord_note:
                src_list += f" ({coord_note})"

        base_rows.append({
            "facility_id": fid,
            "facility_name": str(item["facility_name"]),
            "state": str(item["state"]),
            "state_code": sc,
            "lga_id": str(item["lga_id"]),
            "lga": str(item["lga"]),
            "facility_type": str(item["facility_type"]),
            "facility_level": str(item["facility_level"]),
            "ownership": str(item["ownership"]),
            "ownership_group": str(item["ownership_group"]),
            "operating_status": str(item["operating_status"]),
            "latitude": f"{float(out_lat):.6f}" if out_has else "",
            "longitude": f"{float(out_lon):.6f}" if out_has else "",
            "coordinate_flag": "valid" if out_has else "missing",
            "has_coordinates": "true" if out_has else "false",
            "nhfr_uid": str(item["nhfr_uid"]),
            "source_registry": registry,
            "source_list": src_list,
        })

    who_matched_unique = sum(1 for wm in who_meta if wm["matched"])
    who_supp_rows: list[dict[str, str]] = []
    for idx, w in enumerate(who_records):
        if who_meta[idx]["matched"]:
            continue
        rec = dict(w)
        ok, _, _ = valid_nga_coords(rec["latitude"], rec["longitude"])
        rec["coordinate_flag"] = "valid" if ok else "missing"
        rec["has_coordinates"] = "true" if ok else "false"
        if not ok:
            rec["latitude"] = ""
            rec["longitude"] = ""
        rec["source_registry"] = "WHO Africa RDHUB"
        who_supp_rows.append(rec)

    merged_rows = base_rows + who_supp_rows
    new_nhfr_rows = [r for r in base_rows if r["facility_id"].startswith("NHFR_")]

    # 5. Write merged data/dim_facility.csv
    dim_fields = [
        "facility_id", "facility_name", "state", "state_code", "lga_id", "lga",
        "facility_type", "facility_level", "ownership", "ownership_group",
        "operating_status", "latitude", "longitude", "coordinate_flag",
        "has_coordinates", "nhfr_uid", "source_registry", "source_list",
    ]
    with (DATA_DIR / "dim_facility.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=dim_fields)
        w.writeheader()
        w.writerows(merged_rows)

    # 6. Rebuild data/fact_facility_snapshot.csv
    snap_fields = [
        "facility_id", "state_code", "lga_id", "is_public", "is_primary",
        "is_public_primary", "is_private", "is_faith_based", "is_ngo",
        "has_coordinates", "has_valid_coordinates", "missing_type",
        "missing_level", "missing_ownership", "missing_operating_status",
    ]
    with (DATA_DIR / "fact_facility_snapshot.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=snap_fields)
        w.writeheader()
        for r in merged_rows:
            is_pub = 1 if r["ownership_group"] == "Public" else 0
            is_prim = 1 if r["facility_level"] == "Primary" else 0
            has_c = 1 if r["has_coordinates"] == "true" else 0
            w.writerow({
                "facility_id": r["facility_id"],
                "state_code": r["state_code"],
                "lga_id": r["lga_id"],
                "is_public": is_pub,
                "is_primary": is_prim,
                "is_public_primary": 1 if (is_pub and is_prim) else 0,
                "is_private": 1 if r["ownership_group"] == "Private" else 0,
                "is_faith_based": 1 if r["ownership_group"].lower() == "faith-based" else 0,
                "is_ngo": 1 if r["ownership_group"] == "NGO / CBO" else 0,
                "has_coordinates": has_c,
                "has_valid_coordinates": 1 if r["coordinate_flag"] == "valid" else 0,
                "missing_type": 0 if r["facility_type"] else 1,
                "missing_level": 0 if r["facility_level"] else 1,
                "missing_ownership": 1 if r["ownership_group"] == "Unknown" else 0,
                "missing_operating_status": 0 if r["operating_status"] else 1,
            })

    # 7. Rebuild web/public/data/agg_state_facilities.csv & agg_lga_facilities.csv
    st_agg: dict[str, Counter] = defaultdict(Counter)
    lga_agg: dict[str, Counter] = defaultdict(Counter)
    for r in merged_rows:
        sc = r["state_code"]
        li = r["lga_id"]
        lvl = r["facility_level"]
        own = r["ownership_group"]
        ft = r["facility_type"]
        os_val = r["operating_status"]
        cf = r["coordinate_flag"]
        reg = r["source_registry"]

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
        elif own.lower() == "faith-based":
            st_agg[sc]["ownership_faith_based"] += 1
        elif own == "NGO / CBO":
            st_agg[sc]["ownership_ngo"] += 1
        else:
            st_agg[sc]["ownership_unknown"] += 1

        if cf == "valid":
            st_agg[sc]["valid_coordinates"] += 1
        else:
            st_agg[sc]["missing_coordinates"] += 1
        if not ft:
            st_agg[sc]["missing_type"] += 1
        if not os_val:
            st_agg[sc]["missing_operating_status"] += 1
        if reg == "WHO Africa RDHUB":
            st_agg[sc]["source_who_rdhub"] += 1
        if "FMOH NHFR" in reg or reg.startswith("GRID3"):
            st_agg[sc]["source_fmoh_nhfr"] += 1

        if li:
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
            elif own.lower() == "faith-based":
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
        "ownership_ngo", "ownership_unknown", "valid_coordinates", "missing_coordinates",
        "missing_type", "missing_operating_status", "source_who_rdhub", "source_fmoh_nhfr",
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
    with (WEB_DATA / "agg_lga_facilities.csv").open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=lga_fields)
        w.writeheader()
        for r in dim_lgas:
            li = r["lga_id"]
            row = {"lga_id": li}
            for k in lga_fields[1:]:
                row[k] = int(lga_agg[li].get(k, 0))
            w.writerow(row)

    # Sync dim_facility.csv to web/public/data/
    shutil.copy2(DATA_DIR / "dim_facility.csv", WEB_DATA / "dim_facility.csv")

    # 8. Update raw/manifest.csv with GRID3 v4.0 FMOH NHFR GeoPackage entry
    gpkg_sha = sha256_file(GPKG_PATH)
    manifest_path = RAW_DIR / "manifest.csv"
    m_rows = list(csv.DictReader(manifest_path.open(encoding="utf-8")))
    m_fields = ["source_name", "file_name", "source_url", "download_date", "sha256", "status", "notes"]
    new_entry = {
        "source_name": "FMOH NHFR via GRID3 NGA Health Facilities v4.0 (2026-10-22)",
        "file_name": "grid3_nga_health_facility_v4.gpkg",
        "source_url": GPKG_URL,
        "download_date": "2026-12-24",
        "sha256": gpkg_sha,
        "status": "downloaded_verified",
        "notes": (
            f"Official HDX GeoPackage (CIESIN/GRID3 v4.0, released 2026-10-22, DOI 10.7916/pjpv-9q55) "
            f"incorporating FMOH NHFR 2026 & NHFR 2024 ({len(raw_nhfr):,} NHFR-sourced rows; "
            f"{len(dedup_nhfr):,} after internal dedup). Used as the BASE registry: {len(new_nhfr_rows):,} FMOH NHFR base rows "
            f"plus New Adeoyo State Hospital (SN_96DFE3524B, grid3v2); {who_matched_unique:,} matched to WHO Africa RDHUB; "
            f"{len(who_supp_rows):,} unmatched WHO records appended as supplemental. Direct hfr.health.gov.ng portal misrouted/404 on 2026-12-24."
        ),
    }
    updated = False
    for i, mr in enumerate(m_rows):
        if mr["file_name"] == "grid3_nga_health_facility_v4.gpkg":
            m_rows[i] = new_entry
            updated = True
            break
    if not updated:
        m_rows.append(new_entry)
    with manifest_path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=m_fields)
        w.writeheader()
        w.writerows(m_rows)
    shutil.copy2(manifest_path, WEB_DATA / "manifest.csv")

    # Summary stats
    lvl_c = Counter(r["facility_level"] or "Missing" for r in merged_rows)
    own_c = Counter(r["ownership_group"] for r in merged_rows)
    coord_c = Counter(r["coordinate_flag"] for r in merged_rows)
    reg_c = Counter(r["source_registry"] for r in merged_rows)
    new_no_coords = sum(1 for r in new_nhfr_rows if r["has_coordinates"] == "false")
    new_lga_linked = sum(1 for r in new_nhfr_rows if r["lga_id"])

    summary = {
        "base_source": "FMOH NHFR (nhfr2026/nhfr2024 via GRID3 v4.0)",
        "fmoh_nhfr_base_rows": len(new_nhfr_rows),
        "grid3_explicit_rows": sum(1 for r in base_rows if r["facility_id"].startswith("GRID3_")),
        "who_supplemental_rows": len(who_supp_rows),
        "base_rows_matched_to_who": who_matched_unique,
        "coordinates_borrowed_from_who": coords_borrowed_from_who,
        "raw_nhfr_rows_in_grid3_v4": len(raw_nhfr),
        "internal_nhfr_duplicates_merged": internal_dups,
        "unique_nhfr_rows_before_who_dedup": len(dedup_nhfr),
        "who_records_preserved": len(who_records),
        "nhfr_matched_to_who_rows": sum(matched_rules.values()),
        "who_unique_records_matched_and_enriched": who_matched_unique,
        "match_rules_breakdown": dict(matched_rules),
        "who_enriched_ownership": who_enriched_ownership,
        "who_enriched_operating_status": who_enriched_status,
        "who_enriched_facility_level": who_enriched_level,
        "who_enriched_nhfr_uid": who_enriched_uid,
        "new_fmoh_nhfr_records_added": len(new_nhfr_rows),
        "new_fmoh_lga_linked": new_lga_linked,
        "new_fmoh_without_coordinates": new_no_coords,
        "total_merged_facilities": len(merged_rows),
        "by_level": dict(lvl_c),
        "by_ownership_group": dict(own_c),
        "by_coordinate_flag": dict(coord_c),
        "by_source_registry": dict(reg_c),
        "dim_facility_csv_bytes": (DATA_DIR / "dim_facility.csv").stat().st_size,
        "gpkg_sha256": gpkg_sha,
    }
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
