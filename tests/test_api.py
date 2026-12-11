import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "data"))

import pytest  # noqa: E402


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    d = tmp_path_factory.mktemp("cc")
    (d / "dist").mkdir()
    (d / "dist" / "index.html").write_text("<title>__TITLE__</title><meta content=\"__DESC__\"><link href=\"__URL__\"><meta content=\"__SITE__/og.png\">")
    os.environ.update(RECORDCRAWL_DB=str(d / "t.db"), RECORDCRAWL_TODAY="2026-12-04", WEB_DIST=str(d / "dist"), SITE_URL="https://example.test")
    import build_db
    build_db.build(d / "t.db", sample=True, seed=False)  # tests use only the fake sample shows
    from fastapi.testclient import TestClient
    from api.main import app
    return TestClient(app)


def names(r):
    return [h["name"] for h in r.json()["hits"]]


def test_upcoming_excludes_past(client):
    n = names(client.get("/api/search"))
    assert "Sample Memorabilia Show" not in n and len(n) == 4


def test_weekend_is_fri_sun(client):  # 2026-12-04 is a Friday
    assert names(client.get("/api/search?when=weekend")) == ["Sample CD and Tape Expo"]


def test_radius_and_distance(client):
    r = client.get("/api/search?near=60601&radius=50").json()
    assert {h["city"] for h in r["hits"]} == {"Chicago"} and r["hits"][0]["distance_mi"] < 5


def test_category_and_state(client):
    assert names(client.get("/api/search?category=audio")) == ["Sample Audio and Vinyl Con"]
    assert names(client.get("/api/search?state=OH")) == ["Sample CD and Tape Expo"]


def test_weekend_endpoint(client):
    assert client.get("/api/weekend?near=Columbus, OH").json()["hits"][0]["state_abbrev"] == "OH"


def test_type_filter(client):
    assert names(client.get("/api/search?type=auction")) == ["Sample Live Record Auction"]
    assert "Sample Live Record Auction" not in names(client.get("/api/search?type=show"))
    assert client.get("/api/search?type=bogus").status_code == 422


def test_read_only(client):
    for path in ("/api/submit", "/api/report", "/api/admin/queue"):
        assert client.post(path, json={}).status_code in (404, 405)


def test_build_snaps_mis_geocoded():
    import build_db
    z = build_db.load_zips()
    row, bad = build_db.validate(dict(name="X", start_date="2026-01-01", end_date="2026-01-01", city="Chicago", state="IL",
                                      zip="60601", categories=["vinyl"], lat=10.0, lon=10.0), z)
    assert not bad and row["geo_fixed"] == 1 and abs(row["lat"] - 41.88) < 0.1
    _, bad = build_db.validate(dict(name="X", start_date="2026-01-01", end_date="2026-01-01", city="Chicago", state="OH",
                                    zip="60601", categories=["vinyl"]), z)
    assert bad


def test_pages_and_status_codes(client):
    sid = client.get("/api/search").json()["hits"][0]["id"]
    assert client.get("/").status_code == 200 and client.get("/search").status_code == 200
    assert client.get(f"/show/{sid}").status_code == 200
    assert client.get("/show/does-not-exist").status_code == 404
    assert client.get("/nonsense").status_code == 404 and "Not found" in client.get("/nonsense").text
    assert client.get("/og.png").status_code == 404
    assert client.get("/api/nope").status_code == 404


def test_sitemap_and_robots(client):
    sm = client.get("/sitemap.xml")
    assert sm.status_code == 200 and "xml" in sm.headers["content-type"]
    assert sm.text.count("<url>") == 2 + 5 and "https://example.test/show/" in sm.text
    rb = client.get("/robots.txt").text
    assert "Sitemap: https://example.test/sitemap.xml" in rb


def test_stats_counts_auctions(client):
    assert client.get("/api/stats").json()["auctions"] == 1


def test_sources(client, monkeypatch):
    assert client.get("/api/sources").json() == []  # the test DB holds only fake sample shows, which never count as sources
    assert client.get("/sources").status_code == 200
    import api.main as m
    base = dict(source="seed", event_type="show", organizer=None, last_verified="2026-12-04")
    rows = [dict(base, url="https://www.a.test/x", organizer="Org A"), dict(base, url="https://a.test/y", organizer="Org A"),
            dict(base, url="https://b.test/", event_type="auction", last_verified=None)]
    monkeypatch.setattr(m, "all_shows", lambda: rows)
    out = client.get("/api/sources").json()
    assert [(r["host"], r["name"], r["listings"], r["auctions"]) for r in out] == [("a.test", "Org A", 2, 0), ("b.test", "b.test", 1, 1)]


def test_preview_image_url_is_filled(client):
    assert "https://example.test/og.png" in client.get("/").text


def test_page_visits_are_logged_without_personal_data(client, caplog):
    import logging
    with caplog.at_level(logging.INFO, logger="recordcrawl"):
        client.get("/search", headers={"referer": "https://www.reddit.com/r/x?y=1", "user-agent": "Mozilla/5.0", "accept": "text/html"})
        client.get("/search", headers={"user-agent": "Googlebot/2.1"})
    text = " ".join(r.getMessage() for r in caplog.records)
    assert "path=/search ref=www.reddit.com bot=no" in text
    assert "path=/search ref=- bot=yes" in text
    assert "testclient" not in text and "?y=1" not in text
