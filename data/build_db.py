#!/usr/bin/env python3
"""Build data/recordcrawl.db (read-only runtime DB) from data/source/seed_shows.yaml + zips.csv.

Every show is validated: dates, categories, ZIP exists, state matches the ZIP, and coordinates (if given) are within
MAX_FROM_ZIP_MI of the ZIP centre; otherwise they snap to the ZIP centre and are flagged geo_fixed.
Usage: python data/build_db.py [--sample]   (--sample adds FAKE dev data; never use for production)
"""
from __future__ import annotations

import csv
import hashlib
import re
import sqlite3
import sys
from datetime import date
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from api.constants import CATEGORIES, EVENT_TYPES, MAX_FROM_ZIP_MI, SHOWS_COLUMNS, STATES, STATUSES  # noqa: E402
from api.geo import haversine_mi  # noqa: E402

SRC = HERE / "source"


def show_id(name: str, start: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:60]
    return f"{slug}-{start}-{hashlib.sha1((name + start).encode()).hexdigest()[:6]}"


def load_zips() -> dict[str, tuple]:
    with open(SRC / "zips.csv", newline="", encoding="utf-8") as f:
        return {r["zip"]: (r["city"], r["state_abbrev"], float(r["lat"]), float(r["lon"])) for r in csv.DictReader(f)}


def validate(s: dict, zips: dict) -> tuple[dict, list[str]]:
    """Return (clean row, problems). A row with problems must not be loaded."""
    bad: list[str] = []
    for k in ("name", "start_date", "end_date", "city", "state", "zip", "categories"):
        if not s.get(k):
            bad.append(f"missing {k}")
    if bad:
        return {}, bad
    sd, ed = str(s["start_date"]), str(s["end_date"])
    try:
        if date.fromisoformat(ed) < date.fromisoformat(sd):
            bad.append("end_date before start_date")
    except ValueError:
        bad.append(f"bad date {sd}/{ed}")
    cats = [c for c in s["categories"]]
    if not cats or any(c not in CATEGORIES for c in cats):
        bad.append(f"bad categories {cats}")
    st = str(s["state"]).upper()
    if st not in STATES:
        bad.append(f"bad state {s['state']}")
    kind = s.get("event_type", "show")
    if kind not in EVENT_TYPES:
        bad.append(f"bad event_type {kind}")
    status = s.get("event_status", "scheduled")
    if status not in STATUSES:
        bad.append(f"bad event_status {status}")
    z = zips.get(str(s["zip"]))
    if not z:
        bad.append(f"unknown ZIP {s['zip']}")
    if bad:
        return {}, bad
    if z[1] != st:
        bad.append(f"ZIP {s['zip']} is in {z[1]}, not {st}")
        return {}, bad
    lat, lon, source, fixed = z[2], z[3], "zip", 0
    if s.get("lat") is not None and s.get("lon") is not None:
        if haversine_mi(s["lat"], s["lon"], z[2], z[3]) > MAX_FROM_ZIP_MI:
            fixed = 1  # mis-geocoded: keep the ZIP centre
        else:
            lat, lon, source = float(s["lat"]), float(s["lon"]), "given"
    row = dict(
        id=show_id(s["name"], sd), name=s["name"].strip(), event_type=kind, description=s.get("description"), start_date=sd, end_date=ed,
        event_status=status, venue=s.get("venue"), address=s.get("address"), city=s["city"].strip(), state_abbrev=st,
        zip=str(s["zip"]), lat=lat, lon=lon, geo_source=source, geo_fixed=fixed, admission=s.get("admission"),
        table_count=s.get("table_count"), categories="," + ",".join(cats) + ",", organizer=s.get("organizer"),
        url=s.get("url"), series_id=s.get("series_id"), source=s.get("source", "seed"), source_url=s.get("source_url"),
        last_verified=str(s["last_verified"]) if s.get("last_verified") else None,
    )
    return row, []


def build(out_path: Path, sample: bool = False, seed: bool = True) -> int:
    zips = load_zips()
    files = ([SRC / "seed_shows.yaml"] if seed else []) + ([SRC / "sample_shows.yaml"] if sample else [])
    rows, errors = [], []
    for f in files:
        for i, s in enumerate(yaml.safe_load(f.read_text(encoding="utf-8")) or []):
            row, bad = validate(s, zips)
            (errors.append(f"{f.name} #{i + 1} {s.get('name')}: {'; '.join(bad)}") if bad else rows.append(row))
    if errors:
        sys.exit("Validation failed:\n  " + "\n  ".join(errors))
    if len({r["id"] for r in rows}) != len(rows):
        sys.exit("Duplicate show (same name and start date)")
    tmp = out_path.with_suffix(".db.tmp")
    tmp.unlink(missing_ok=True)
    out = sqlite3.connect(tmp)
    out.executescript(f"CREATE TABLE shows ({SHOWS_COLUMNS}); CREATE INDEX idx_shows_date ON shows(start_date);"
                      "CREATE TABLE zips (zip TEXT PRIMARY KEY, city TEXT, state_abbrev TEXT, lat REAL, lon REAL);"
                      "CREATE INDEX idx_zips_city ON zips(state_abbrev, city COLLATE NOCASE);")
    cols = list(rows[0]) if rows else []
    if rows:
        out.executemany(f"INSERT INTO shows ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})",
                        [tuple(r[c] for c in cols) for r in rows])
    out.executemany("INSERT INTO zips VALUES (?,?,?,?,?)", [(z, *v) for z, v in zips.items()])
    out.commit()
    out.execute("VACUUM")
    out.close()
    tmp.replace(out_path)
    fixed = sum(r["geo_fixed"] for r in rows)
    print(f"{len(rows)} shows → {out_path} ({fixed} snapped to their ZIP centre)")
    return len(rows)


if __name__ == "__main__":
    build(HERE / "recordcrawl.db", sample="--sample" in sys.argv)
