#!/usr/bin/env python3
"""Merge researched show lists into data/source/seed_shows.yaml.

Usage: python data/merge_seed.py batch1.yaml [batch2.yaml ...] [--write]
Each batch is a YAML list of shows (same keys as seed_shows.yaml). Items are validated exactly like build_db.py,
duplicates (same name + start_date, or same series_id + start_date) are skipped, and without --write nothing is changed.
"""
from __future__ import annotations

import sys
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_db  # noqa: E402

SEED = HERE / "source" / "seed_shows.yaml"


def city_centre_zip(city: str, state: str, zips: dict) -> str | None:
    """No ZIP on the organizer's page: use the ZIP nearest the middle of the city's ZIPs (a city-level pin, not a venue pin)."""
    cand = [(z, v) for z, v in zips.items() if v[1] == state.upper() and v[0].lower() == city.lower()]
    if not cand:
        return None
    mlat, mlon = sum(v[2] for _, v in cand) / len(cand), sum(v[3] for _, v in cand) / len(cand)
    return min(cand, key=lambda c: (c[1][2] - mlat) ** 2 + (c[1][3] - mlon) ** 2)[0]


def main(argv: list[str]) -> None:
    write = "--write" in argv
    files = [Path(a) for a in argv if not a.startswith("--")]
    zips = build_db.load_zips()
    seed = yaml.safe_load(SEED.read_text(encoding="utf-8")) or []
    seen = {(s["name"].lower(), str(s["start_date"])) for s in seed} | {(s.get("series_id"), str(s["start_date"])) for s in seed if s.get("series_id")}
    added, skipped = [], []
    for f in files:
        data = yaml.safe_load(f.read_text(encoding="utf-8")) or []
        for s in (data["shows"] if isinstance(data, dict) else data):
            s = {k: v for k, v in s.items() if v is not None}
            s.setdefault("source", "seed")
            s["source_url"] = s.get("source_url") or s.get("url")
            key, skey = (str(s.get("name", "")).lower(), str(s.get("start_date"))), (s.get("series_id"), str(s.get("start_date")))
            if not s.get("zip") and s.get("city") and s.get("state"):
                z = city_centre_zip(s["city"], s["state"], zips)
                if z:
                    s["zip"] = z
                    print(f"  note: {s['name']}: no ZIP on source page; pinned at {s['city']} city centre ({z})")
            _, bad = build_db.validate(s, zips)
            if bad:
                skipped.append(f"{s.get('name')}: {'; '.join(bad)}")
            elif key in seen or (s.get("series_id") and skey in seen):
                skipped.append(f"{s['name']}: duplicate")
            else:
                seen |= {key, skey}
                added.append(s)
    print(f"{len(added)} to add, {len(skipped)} skipped")
    for m in skipped:
        print("  skip:", m)
    if write and added:
        seed += added
        seed.sort(key=lambda s: str(s["start_date"]))
        SEED.write_text("# Hand-seeded major shows. Only add a show after checking the organizer's own page; last_verified is that date.\n"
                        "# Merge new batches with: python data/merge_seed.py batch.yaml --write\n"
                        + yaml.safe_dump(seed, sort_keys=False, allow_unicode=True), encoding="utf-8")
        print(f"wrote {len(seed)} shows to {SEED}")


if __name__ == "__main__":
    main(sys.argv[1:])
