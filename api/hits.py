"""Anonymous visit counting. Counts page loads and approximate unique visitors per day and sends the daily totals to the
Collect & Crawl hub. No IP address, cookie or id is stored or sent: a visitor is a hash of IP + browser + day, made with a random
salt that exists only in memory and changes every day. Does nothing unless HIT_KEY is set."""
from __future__ import annotations

import hashlib
import json
import logging
import os
import secrets
import threading
import time
import urllib.request
from datetime import datetime, timezone

log = logging.getLogger("hits")
SITE = os.getenv("HIT_SITE", "")
HUB = os.getenv("HIT_HUB", "https://collectandcrawl.cloud")
KEY = os.getenv("HIT_KEY", "")
EVERY = 600
SKIP = ("bot", "crawl", "spider", "slurp", "preview", "fetch", "monitor", "curl", "python", "wget", "http", "scan", "check",
        "probe", "uptime", "pingdom", "headless", "phantom", "lighthouse", "java", "go-", "axios", "node", "libwww", "okhttp",
        "facebookexternalhit", "twitter", "slack", "discord", "whatsapp", "telegram", "google", "bing", "yandex", "baidu",
        "duckduck", "semrush", "ahrefs", "mj12", "petal", "censys", "shodan", "zgrab", "nmap", "masscan", "expanse")

_lock = threading.Lock()
_day = ""
_salt = b""
_seen: set[str] = set()
_pending: dict[str, list[int]] = {}  # day -> [views, uniques] not yet sent
_started = False


def _today() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def record(request) -> None:
    global _day, _salt, _seen
    if not (KEY and SITE):
        return
    ua = request.headers.get("user-agent", "")
    low = ua.lower()
    # Real people use a browser (Mozilla/...) and ask for a web page. Scripts, scanners, uptime checkers and previews do not.
    if not ua.startswith("Mozilla/") or any(w in low for w in SKIP):
        return
    if "text/html" not in request.headers.get("accept", ""):
        return
    if request.headers.get("sec-fetch-mode", "navigate") != "navigate" or request.headers.get("purpose", "") == "prefetch":
        return
    ip = request.headers.get("fly-client-ip") or (request.client.host if request.client else "")
    with _lock:
        d = _today()
        if d != _day:
            _day, _salt, _seen = d, secrets.token_bytes(16), set()
        h = hashlib.sha256(_salt + ip.encode() + b"|" + ua.encode()).hexdigest()
        p = _pending.setdefault(d, [0, 0])
        p[0] += 1
        if h not in _seen:
            _seen.add(h)
            p[1] += 1
    _ensure_thread()


def _flush() -> None:
    with _lock:
        batch = {d: v[:] for d, v in _pending.items() if v[0]}
        _pending.clear()
    for d, (views, uniques) in batch.items():
        try:
            req = urllib.request.Request(HUB.rstrip("/") + "/api/hits", method="POST",
                                         data=json.dumps({"site": SITE, "day": d, "views": views, "uniques": uniques}).encode(),
                                         headers={"Content-Type": "application/json", "X-Hit-Key": KEY, "User-Agent": "crawler-hits"})
            urllib.request.urlopen(req, timeout=10).read()
        except Exception as e:  # keep the counts and try again next time
            log.warning("hit report failed: %s", type(e).__name__)
            with _lock:
                p = _pending.setdefault(d, [0, 0]); p[0] += views; p[1] += uniques


def _ensure_thread() -> None:
    global _started
    if _started:
        return
    _started = True

    def loop():
        while True:
            time.sleep(EVERY)
            _flush()
    threading.Thread(target=loop, daemon=True, name="hits").start()
