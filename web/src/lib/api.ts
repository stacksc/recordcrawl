export interface Show {
  id: string; name: string; event_type: string; description: string | null; start_date: string; end_date: string; event_status: string;
  venue: string | null; address: string | null; city: string; state_abbrev: string; zip: string; lat: number; lon: number;
  admission: string | null; table_count: number | null; categories: string[]; organizer: string | null;
  url: string | null; series_id: string | null; last_verified: string | null; distance_mi: number | null; source?: string | null;
}
export interface Center { label: string; lat: number; lon: number; kind: string }
export interface SearchResults {
  total: number; center: Center | null; radius_mi: number | null; hits: Show[]; map_hits: Show[]; notice: string | null;
  facets: { month: [string, number][]; state: [string, number][]; category: [string, number][] };
}
export interface Insights { total: number; series: number; confirmed: number; by_state: [string, number][]; by_month: [string, number][]; by_organizer: [string, number][] }
export interface Stats { shows: number; upcoming: number; auctions: number; states: number; cities: number }
export interface Weekend { center: Center; from: string; to: string; hits: Show[] }
export interface Source { name: string; host: string; url: string; listings: number; auctions: number; last_verified: string | null }
export interface StateCount { abbrev: string; name: string; count: number }

export const CATEGORY_LABELS: Record<string, string> = {
  vinyl: "Vinyl records", cds: "CDs & tapes", audio: "Audio gear", memorabilia: "Music memorabilia", multi: "Multi-category",
};

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let msg = res.statusText;
    try { const d = (await res.json()).detail; msg = typeof d === "string" ? d : "Check the form and try again."; } catch { /* not json */ }
    throw new ApiError(res.status, msg);
  }
  return res.json();
}

export const qs = (o: Record<string, string | number | string[] | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) {
    if (Array.isArray(v)) v.forEach((x) => p.append(k, x));
    else if (v !== undefined && v !== "") p.set(k, String(v));
  }
  return p.toString();
};

export const api = {
  stats: () => call<Stats>("/api/stats"),
  insights: () => call<Insights>("/api/insights"),
  sources: () => call<Source[]>("/api/sources"),
  states: () => call<StateCount[]>("/api/states"),
  weekend: (near: string) => call<Weekend>(`/api/weekend?${qs({ near })}`),
  search: (query: string, signal?: AbortSignal) => call<SearchResults>(`/api/search?${query}`, { signal }),
  show: (id: string) => call<Show>(`/api/shows/${encodeURIComponent(id)}`),
};

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + "T12:00:00").toLocaleDateString("en-US", o);
export function dateRange(a: string, b: string) {
  if (a === b) return fmt(a, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const [ya, ma] = a.split("-"), [yb, mb, db] = b.split("-");
  const start = fmt(a, { month: "short", day: "numeric" });
  if (ya === yb && ma === mb) return `${start}–${Number(db)}, ${ya}`;
  return `${start}${ya === yb ? "" : `, ${ya}`} – ${fmt(b, { month: "short", day: "numeric" })}, ${yb}`;
}
export const monthLabel = (ym: string) => fmt(ym + "-01", { month: "short", year: "2-digit" });
