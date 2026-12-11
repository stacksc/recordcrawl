"""RecordCrawl API (read-only): find record fairs and music-collector shows by ZIP, radius, state, date and category."""
from __future__ import annotations

import html
import json
import logging
import os
import re
import sqlite3
from collections import Counter
from contextlib import contextmanager
from datetime import date, timedelta
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse, RedirectResponse, Response
from pydantic import BaseModel

from api.constants import CATEGORIES, EVENT_TYPES, STATE_BY_NAME, STATES
from api.geo import haversine_mi

ROOT = Path(__file__).resolve().parent.parent
WEB_DIST = Path(os.getenv("WEB_DIST", ROOT / "web" / "dist"))
DB_PATH = Path(os.getenv("RECORDCRAWL_DB", ROOT / "data" / "recordcrawl.db"))
SITE_URL = os.getenv("SITE_URL", "http://localhost:8000").rstrip("/")
log = logging.getLogger("recordcrawl")
app = FastAPI(title="RecordCrawl API", version="1.0.0")


def today() -> date:
    return date.fromisoformat(os.environ["RECORDCRAWL_TODAY"]) if os.getenv("RECORDCRAWL_TODAY") else date.today()


# ───────────── Storage ─────────────
@contextmanager
def db():
    if not DB_PATH.exists():
        raise HTTPException(503, "Database not found; run data/build_db.py")
    conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


_cache: dict = {"stamp": None, "rows": []}


def all_shows() -> list[dict]:
    """All listings. A few thousand rows at most, so filtering happens in Python."""
    stamp = DB_PATH.stat().st_mtime if DB_PATH.exists() else 0
    if _cache["stamp"] != stamp:
        with db() as c:
            rows = [dict(r) for r in c.execute("SELECT * FROM shows")]
        _cache.update(stamp=stamp, rows=rows)
    return _cache["rows"]


# ───────────── Models ─────────────
class Show(BaseModel):
    id: str; name: str; event_type: str; description: str | None; start_date: str; end_date: str; event_status: str
    venue: str | None; address: str | None; city: str; state_abbrev: str; zip: str; lat: float; lon: float
    admission: str | None; table_count: int | None; categories: list[str]
    organizer: str | None; url: str | None; series_id: str | None; last_verified: str | None
    distance_mi: float | None = None
    source: str | None = None  # "listing" = date from a listing site, not yet seen on the organizer's page


class Center(BaseModel):
    label: str; lat: float; lon: float; kind: str


class SearchResults(BaseModel):
    total: int; center: Center | None; radius_mi: float | None; hits: list[Show]
    map_hits: list[Show]; notice: str | None; facets: dict[str, list[tuple[str, int]]]


# ───────────── Helpers ─────────────
def to_show(r: dict, dist: float | None = None) -> Show:
    cats = [c for c in r["categories"].split(",") if c]
    d = {k: r[k] for k in Show.model_fields if k in r and k not in ("categories", "distance_mi")}
    return Show(**d, categories=cats, distance_mi=None if dist is None else round(dist, 1))


def state_abbrev(state: str | None) -> str | None:
    if not state:
        return None
    s = state.strip()
    if s.upper() in STATES:
        return s.upper()
    if s.lower() in STATE_BY_NAME:
        return STATE_BY_NAME[s.lower()]
    raise HTTPException(400, f"Unknown state: {state}")


def resolve_center(conn, near, zip_, lat, lon) -> Center | None:
    if lat is not None and lon is not None:
        return Center(label=f"{lat:.3f}, {lon:.3f}", lat=lat, lon=lon, kind="coords")
    near = (near or "").strip()
    if not zip_ and re.fullmatch(r"\d{5}", near):
        zip_, near = near, ""
    if zip_:
        z = conn.execute("SELECT * FROM zips WHERE zip=?", (zip_[:5],)).fetchone()
        if not z:
            raise HTTPException(404, f"Unknown ZIP code: {zip_}")
        return Center(label=f"{z['zip']} {z['city']}, {z['state_abbrev']}", lat=z["lat"], lon=z["lon"], kind="zip")
    if near:
        m = re.match(r"^(.+?)[,\s]+([A-Za-z]{2})$", near)
        city, st = (m.group(1), m.group(2).upper()) if m and m.group(2).upper() in STATES else (near, None)
        sql, args = "SELECT city, state_abbrev, avg(lat) lat, avg(lon) lon, count(*) n FROM zips WHERE city=? COLLATE NOCASE", [city.strip()]
        if st:
            sql += " AND state_abbrev=?"; args.append(st)
        row = conn.execute(sql + " GROUP BY state_abbrev ORDER BY n DESC LIMIT 1", args).fetchone()
        if not row or row["lat"] is None:
            raise HTTPException(404, f"Couldn't find a place called “{city}”")
        return Center(label=f"{row['city']}, {row['state_abbrev']}", lat=row["lat"], lon=row["lon"], kind="city")
    return None


def weekend_range(d: date) -> tuple[date, date]:
    """The coming Fri-Sun; from Friday on it is this weekend, and on Sat/Sun it is what remains of it."""
    wd = d.weekday()
    if wd <= 4:
        fri = d + timedelta(days=4 - wd)
        return fri, fri + timedelta(days=2)
    return d, d + timedelta(days=6 - wd)


def date_window(when: str, date_from: date | None, date_to: date | None) -> tuple[str | None, str | None]:
    """Shows overlapping [lo, hi]; None means unbounded."""
    t = today()
    if date_from or date_to:
        return (date_from.isoformat() if date_from else None, date_to.isoformat() if date_to else None)
    if when == "weekend":
        a, b = weekend_range(t); return a.isoformat(), b.isoformat()
    if when == "30d":
        return t.isoformat(), (t + timedelta(days=30)).isoformat()
    if when == "past":
        return None, (t - timedelta(days=1)).isoformat()
    if when == "all":
        return None, None
    return t.isoformat(), None  # upcoming


def run_search(near, zip_, lat, lon, state, city, radius, category, q, when, date_from, date_to, kind=None) -> tuple[list, Center | None]:
    with db() as conn:
        center = resolve_center(conn, near, zip_, lat, lon) if (near or zip_ or (lat is not None and lon is not None)) else None
    st = state_abbrev(state)
    lo, hi = date_window(when, date_from, date_to)
    cats = [c for c in (category or []) if c in CATEGORIES]
    words = [w.lower() for w in re.findall(r"[A-Za-z0-9']+", q or "")]
    items = []
    for r in all_shows():
        if lo and r["end_date"] < lo or hi and r["start_date"] > hi:
            continue
        if kind and r["event_type"] != kind:
            continue
        if st and r["state_abbrev"] != st or city and r["city"].lower() != city.strip().lower():
            continue
        if cats and not any(f",{c}," in r["categories"] for c in cats):
            continue
        if words:
            hay = " ".join(str(r.get(k) or "") for k in ("name", "city", "venue", "organizer", "categories")).lower()
            if not all(w in hay for w in words):
                continue
        d = haversine_mi(center.lat, center.lon, r["lat"], r["lon"]) if center else None
        if d is not None and d > radius:
            continue
        items.append((r, d))
    items.sort(key=lambda x: (x[0]["start_date"], x[1] if x[1] is not None else 0, x[0]["name"]))
    return items, center


# ───────────── Public endpoints ─────────────
@app.post("/api/b", include_in_schema=False, status_code=204)
def screen_beacon(request: Request, w: int = 0, v: str = ""):
    try:
        from api import hits
        hits.beacon(request, w, v)
    except Exception:
        pass
    return Response(status_code=204)


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/categories")
def categories():
    return [{"key": k, "label": v} for k, v in CATEGORIES.items()]


@app.get("/api/types")
def types():
    return [{"key": k, "label": v} for k, v in EVENT_TYPES.items()]


@app.get("/api/sources")
def sources():
    """Where listings come from: one row per organizer page we confirmed them on."""
    from urllib.parse import urlparse
    by: dict[str, dict] = {}
    for r in all_shows():
        if r.get("source") in ("sample", "listing") or not r.get("url"):
            continue
        host = urlparse(r["url"]).netloc.removeprefix("www.")
        e = by.setdefault(host, {"host": host, "url": r["url"], "names": Counter(), "count": 0, "auctions": 0, "verified": ""})
        e["count"] += 1
        e["auctions"] += r["event_type"] == "auction"
        e["verified"] = max(e["verified"], r.get("last_verified") or "")
        if r.get("organizer"):
            e["names"][r["organizer"]] += 1
    return sorted(({"name": (e["names"].most_common(1)[0][0] if e["names"] else e["host"]), "host": e["host"], "url": e["url"],
                    "listings": e["count"], "auctions": e["auctions"], "last_verified": e["verified"] or None} for e in by.values()),
                  key=lambda x: (-x["listings"], x["host"]))


@app.get("/api/states")
def states():
    n = Counter(r["state_abbrev"] for r in all_shows() if r["end_date"] >= today().isoformat())
    return [{"abbrev": a, "name": STATES[a], "count": n.get(a, 0)} for a in sorted(STATES, key=lambda a: STATES[a])]


@app.get("/api/stats")
def stats():
    rows = all_shows()
    up = [r for r in rows if r["end_date"] >= today().isoformat()]
    return {"shows": len(rows), "upcoming": len(up), "auctions": sum(r["event_type"] == "auction" for r in up), "states": len({r["state_abbrev"] for r in rows}),
            "cities": len({(r["state_abbrev"], r["city"]) for r in rows})}


@app.get("/api/insights")
def insights():
    """Counts for the 'By the numbers' section: by state, month, organizer and how sure the date is."""
    rows = all_shows()
    org = Counter(((r.get("organizer") or "Other").split(" (")[0]) for r in rows)
    return {"total": len(rows), "series": len({r.get("series_id") or r["id"] for r in rows}),
            "confirmed": sum(r.get("source") != "listing" for r in rows),
            "by_state": [[STATES.get(a, a), n] for a, n in Counter(r["state_abbrev"] for r in rows).most_common()],
            "by_month": sorted(Counter(r["start_date"][:7] for r in rows).items()),
            "by_organizer": org.most_common(8)}


@app.get("/api/search", response_model=SearchResults)
def search(
    q: str = Query("", max_length=200),
    near: str | None = Query(None, max_length=80, description="ZIP, 'City, ST' or city name"),
    zip: str | None = Query(None, pattern=r"^\d{5}$"),
    state: str | None = Query(None, max_length=30), city: str | None = Query(None, max_length=80),
    lat: float | None = Query(None, ge=-90, le=90), lon: float | None = Query(None, ge=-180, le=180),
    radius: float = Query(50, gt=0, le=1000, description="Miles"),
    category: list[str] = Query([]),
    type: str | None = Query(None, pattern="^(show|auction)$", description="Only shows or only auctions"),
    when: str = Query("upcoming", pattern="^(upcoming|weekend|30d|past|all)$"),
    date_from: date | None = None, date_to: date | None = None,
    sort: str = Query("date", pattern="^(date|distance|name)$"),
    limit: int = Query(25, ge=1, le=200), offset: int = Query(0, ge=0),
):
    """Filters combine with AND. `date_from`/`date_to` override `when`. Shows that overlap the window match."""
    items, center = run_search(near, zip, lat, lon, state, city, radius, category, q, when, date_from, date_to, type)
    if sort == "distance" and center:
        items.sort(key=lambda x: x[1])
    elif sort == "name":
        items.sort(key=lambda x: x[0]["name"].lower())
    cats = Counter(c for r, _ in items for c in r["categories"].split(",") if c)
    facets = {
        "month": sorted(Counter(r["start_date"][:7] for r, _ in items).items()),
        "state": Counter(r["state_abbrev"] for r, _ in items).most_common(),
        "category": [(c, cats[c]) for c in CATEGORIES if cats[c]],
    }
    notice = None
    st = state_abbrev(state)
    if not items and st and not center and not q and not city and not category and when == "upcoming":
        # An empty state: say so, and show the nearest listed shows instead of a dead end.
        with db() as conn:
            c = conn.execute("SELECT avg(lat) lat, avg(lon) lon FROM zips WHERE state_abbrev=?", (st,)).fetchone()
        if c and c["lat"] is not None:
            lo, _ = date_window(when, date_from, date_to)
            near_items = sorted(((r, haversine_mi(c["lat"], c["lon"], r["lat"], r["lon"])) for r in all_shows() if r["end_date"] >= (lo or "")),
                                key=lambda x: x[1])[:6]
            name = STATES.get(st, st)
            notice = (f"No confirmed shows in {name} yet. We only list dates we've seen on an organizer's page, and many promoters haven't posted 2027 dates. "
                      f"Here are the nearest listed shows.")
            return SearchResults(total=len(near_items), center=None, radius_mi=None, hits=[to_show(r, d) for r, d in near_items],
                                 map_hits=[to_show(r, d) for r, d in near_items], notice=notice, facets=facets)
    if not items:
        notice = (f"No shows within {radius:g} miles of {center.label} in this window. Try a bigger radius or dates."
                  if center else "No shows match. Try fewer filters.")
    return SearchResults(total=len(items), center=center, radius_mi=radius if center else None,
                         hits=[to_show(r, d) for r, d in items[offset: offset + limit]],
                         map_hits=[to_show(r, d) for r, d in items[:500]], notice=notice, facets=facets)


@app.get("/api/weekend")
def weekend(near: str = Query(..., max_length=80), radius: float = Query(100, gt=0, le=500)):
    """"This weekend near you": shows overlapping the coming Fri-Sun, nearest first."""
    items, center = run_search(near, None, None, None, None, None, radius, [], "", "weekend", None, None)
    items.sort(key=lambda x: x[1])
    a, b = weekend_range(today())
    return {"center": center, "from": a.isoformat(), "to": b.isoformat(), "hits": [to_show(r, d) for r, d in items[:12]]}


@app.get("/api/shows/{show_id}", response_model=Show)
def show(show_id: str):
    for r in all_shows():
        if r["id"] == show_id:
            return to_show(r)
    raise HTTPException(404, "Show not found")


# ───────────── Frontend (built web/dist), registered last so /api wins ─────────────
DEFAULT_TITLE = "RecordCrawl: find record fairs near you"
DEFAULT_DESC = "Find upcoming vinyl record fairs, record shows and music swap meets by ZIP, radius, state and date."


def _event_ld(r: dict) -> dict | None:
    """schema.org Event for search engines. Only for dates confirmed on the organizer's page; unconfirmed listings are left out."""
    if r.get("source") == "listing":
        return None
    status = {"cancelled": "EventCancelled", "postponed": "EventPostponed"}.get(r.get("event_status"), "EventScheduled")
    place = {"@type": "Place", "name": r.get("venue") or ", ".join(x for x in (r["city"], r["state_abbrev"]) if x),
             "address": {"@type": "PostalAddress", "streetAddress": r.get("address") or "", "addressLocality": r["city"], "addressRegion": r["state_abbrev"], "postalCode": r["zip"], "addressCountry": "US"}}
    if r.get("lat") is not None and r.get("lon") is not None:
        place["geo"] = {"@type": "GeoCoordinates", "latitude": r["lat"], "longitude": r["lon"]}
    ld = {"@context": "https://schema.org", "@type": "Event", "name": r["name"], "startDate": r["start_date"], "endDate": r["end_date"], "eventStatus": f"https://schema.org/{status}",
          "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode", "location": place}
    if r.get("organizer"):
        ld["organizer"] = {"@type": "Organization", "name": r["organizer"], **({"url": r["url"]} if r.get("url") else {})}
    if r.get("description"):
        ld["description"] = r["description"]
    return ld



def _render_index(path: str, title: str = DEFAULT_TITLE, desc: str = DEFAULT_DESC, status: int = 200, ld: dict | None = None) -> HTMLResponse:
    page = (WEB_DIST / "index.html").read_text(encoding="utf-8")
    for key, val in {"__TITLE__": title, "__DESC__": desc, "__URL__": f"{SITE_URL}{path}", "__SITE__": SITE_URL}.items():
        page = page.replace(key, html.escape(val, quote=True))
    if ld:
        page = page.replace("</head>", '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace("</", "<\\/") + "</script></head>", 1)
    return HTMLResponse(page, status_code=status)


@app.get("/robots.txt", include_in_schema=False)
def robots():
    return PlainTextResponse(f"User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: {SITE_URL}/sitemap.xml\n")


@app.get("/sitemap.xml", include_in_schema=False)
def sitemap():
    urls = [f"<url><loc>{SITE_URL}/</loc></url>", f"<url><loc>{SITE_URL}/search</loc></url>"]
    for r in sorted(all_shows(), key=lambda r: r["start_date"]):
        mod = f"<lastmod>{r['last_verified']}</lastmod>" if r.get("last_verified") else ""
        urls.append(f"<url><loc>{SITE_URL}/show/{html.escape(r['id'])}</loc>{mod}</url>")
    body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(urls) + "\n</urlset>\n"
    return Response(body, media_type="application/xml")


def _count_visit(path: str, request: Request) -> None:
    """One log line per page load: the path, the referring site and whether it looks like a bot.
    No IP address, cookie or user id is recorded. Read it with `fly logs`."""
    ref = request.headers.get("referer", "")
    ref_host = re.sub(r"^https?://([^/]+).*$", r"\1", ref) if ref else "-"
    try:
        from api import hits
        bot = not hits.is_human(request)
        hits.record(request, path)
    except Exception:
        bot = False
    log.info("pageview path=%s ref=%s bot=%s", path if not path.startswith("/show/") else "/show/*", ref_host, "yes" if bot else "no")


@app.get("/{full_path:path}", include_in_schema=False)
def spa(full_path: str, request: Request):
    if full_path.startswith("api/"):
        raise HTTPException(404)
    index = WEB_DIST / "index.html"
    if not index.exists():
        return RedirectResponse("/docs")
    candidate = (WEB_DIST / full_path).resolve()
    if full_path and candidate.is_file() and WEB_DIST.resolve() in candidate.parents:
        return FileResponse(candidate)
    if "." in full_path.rsplit("/", 1)[-1]:  # a missing file (image, script...), not an app page
        raise HTTPException(404)
    path = "/" + full_path
    if full_path in ("", "search", "sources"):
        _count_visit(path, request)
        return _render_index(path)
    m = re.fullmatch(r"show/([a-z0-9-]+)", full_path)
    if m:
        for r in all_shows():
            if r["id"] == m.group(1):
                _count_visit(path, request)
                where = ", ".join(x for x in (r["city"], r["state_abbrev"]) if x)
                return _render_index(path, f"{r['name']} · {where} | RecordCrawl",
                                     f"{EVENT_TYPES.get(r['event_type'], 'Show')}: {r['start_date']} to {r['end_date']} at {r['venue'] or where}.", ld=_event_ld(r))
    return _render_index(path, "Not found | RecordCrawl", DEFAULT_DESC, status=404)  # the app shows its own "nothing here" page
