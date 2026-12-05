import { useEffect, useState } from "react";
import type { Show } from "./api";

// Optional Collect & Crawl account: a token handed over from the hub after the user approves it. Everything works without it.
const HUB = "https://collectandcrawl.cloud";
export const SITE = "recordcrawl.cloud";
const TK = "cc_token";
const subs = new Set<() => void>();
let stars: Set<string> | null = null;
let prefs: { zip: string | null; radius: number | null } | null = null;

const m = /#cc_token=([\w-]+)/.exec(location.hash);
if (m) { localStorage.setItem(TK, m[1]); history.replaceState(null, "", location.pathname + location.search); }

export const RADII = [25, 50, 100, 250, 500];
export const snapRadius = (r: number | null | undefined, d: number) => (r ? RADII.reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a)) : d);
export const connectUrl = `${HUB}/connect?site=${SITE}`;
export const hasToken = () => !!localStorage.getItem(TK);
const notify = () => subs.forEach((f) => f());
const key = (id: string) => `${SITE}:${id}`.replace(/[^A-Za-z0-9._:-]/g, "-").slice(0, 80);

export async function acctCall(path: string, method = "GET", body?: unknown) {
  const res = await fetch(HUB + path, { method, headers: { Authorization: `Bearer ${localStorage.getItem(TK)}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401) { localStorage.removeItem(TK); stars = prefs = null; notify(); throw new Error("signed out"); }
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

let loading = false;
async function load() {
  if (!hasToken() || loading || stars) return;
  loading = true;
  try {
    const [s, p] = await Promise.all([acctCall("/api/stars"), acctCall("/api/prefs")]);
    stars = new Set((s.stars as { key: string }[]).map((x) => x.key)); prefs = p;
  } catch { /* offline or signed out: carry on without an account */ }
  loading = false; notify();
}

export function useAccount() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); load(); return () => { subs.delete(f); }; }, []);
  return {
    connected: hasToken(),
    prefs,
    isStarred: (id: string) => !!stars?.has(key(id)),
    async toggleStar(s: Show) {
      if (!stars) return;
      const k = key(s.id), on = stars.has(k);
      on ? stars.delete(k) : stars.add(k); notify();  // optimistic
      try {
        if (on) await acctCall(`/api/stars/${encodeURIComponent(k)}`, "DELETE");
        else await acctCall(`/api/stars/${encodeURIComponent(k)}`, "PUT", { site: SITE, name: s.name, date: s.start_date, place: `${s.city}, ${s.state_abbrev}`, url: `https://${SITE}/show/${s.id}` });
      } catch { on ? stars.add(k) : stars.delete(k); notify(); }
    },
  };
}
