#!/usr/bin/env python3
"""Download the source files listed in raw/manifest.csv and verify SHA-256 hashes."""

from __future__ import annotations

import csv
import hashlib
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw"
MANIFEST = RAW_DIR / "manifest.csv"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    with MANIFEST.open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))

    failures: list[str] = []
    for row in rows:
        if row.get("status") != "downloaded" or not row.get("file_name") or not row.get("sha256"):
            continue
        fn = row["file_name"]
        dest = (ROOT / fn) if fn.startswith("web/") else (RAW_DIR / fn)
        dest.parent.mkdir(parents=True, exist_ok=True)
        expected = row["sha256"].strip().lower()
        if dest.exists() and sha256_file(dest) == expected:
            print(f"ok      {fn}")
            continue
        print(f"fetch   {row['source_url']}")
        req = urllib.request.Request(row["source_url"], headers={"User-Agent": "CareGapNG/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = resp.read()
            dest.write_bytes(data)
            got = sha256_file(dest)
            if got != expected:
                failures.append(f"{fn}: hash mismatch {got} != {expected}")
                print(f"FAIL    {fn}: hash mismatch")
            else:
                print(f"ok      {fn}")
        except Exception as exc:  # noqa: BLE001
            failures.append(f"{fn}: {exc}")
            print(f"FAIL    {fn}: {exc}")

    if failures:
        print("\nDownload problems:")
        for item in failures:
            print(" -", item)
        sys.exit(1)
    print("All manifest sources are present and verified.")


if __name__ == "__main__":
    main()
