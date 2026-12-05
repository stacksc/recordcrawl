import { snapRadius, useAccount } from "../lib/account";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BarChart } from "../components/BarChart";
import { ClearableInput } from "../components/ClearableInput";
import { LocateButton } from "../components/LocateButton";
import { MapView } from "../components/MapView";
import { Select } from "../components/Select";
import { ShowCard } from "../components/ShowCard";
import { api, CATEGORY_LABELS, monthLabel, qs, type StateCount } from "../lib/api";

const WHEN = [
  { value: "upcoming", label: "All upcoming" }, { value: "weekend", label: "This weekend" },
  { value: "30d", label: "Next 30 days" }, { value: "past", label: "Past shows" },
];
const RADII = [25, 50, 100, 250, 500].map((r) => ({ value: String(r), label: `${r} miles` }));

export function SearchPage() {
  const acct = useAccount();
  const defRadius = String(snapRadius(acct.prefs?.radius, 50));
  const [sp, setSp] = useSearchParams();
  const [hover, setHover] = useState<string | null>(null);
  const get = (k: string, d = "") => sp.get(k) ?? d;
  const cats = sp.getAll("category");
  const set = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) (v ? n.set(k, v) : n.delete(k));
    n.delete("offset");
    setSp(n, { replace: true });
  };
  const toggleCat = (c: string) => {
    const n = new URLSearchParams(sp);
    n.delete("category");
    (cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c]).forEach((x) => n.append("category", x));
    setSp(n, { replace: true });
  };
  const near = get("near"), lat = get("lat"), lon = get("lon");
  const located = !near && !!lat && !!lon;
  const [qInput, setQInput] = useState(get("q"));
  const apply = (nv: string, qv: string) => {
    const n = new URLSearchParams(sp);
    if (nv) { n.set("near", nv); n.delete("lat"); n.delete("lon"); } else n.delete("near");
    if (qv) n.set("q", qv); else n.delete("q");
    n.delete("offset");
    if (n.toString() !== sp.toString()) setSp(n, { replace: true });
  };
  const query = qs({ q: get("q"), near, lat: located ? lat : undefined, lon: located ? lon : undefined, radius: near || located ? get("radius", defRadius) : undefined, state: get("state"), when: get("when", "upcoming"), type: get("type"), category: cats, limit: 100 });
  const res = useQuery({ queryKey: ["search", query], queryFn: ({ signal }) => api.search(query, signal), placeholderData: (p) => p });
  const states = useQuery({ queryKey: ["states"], queryFn: api.states });
  const stateOpts = [{ value: "", label: "All states" }, ...(states.data ?? []).map((s: StateCount) => ({ value: s.abbrev, label: s.name, hint: String(s.count) }))];
  const d = res.data;
  const [nearInput, setNearInput] = useState(near);
  const stats = useQuery({ queryKey: ["stats"], queryFn: api.stats });

  return (
    <div className="space-y-5">
      <h1 className="sr-only">Find shows</h1>
      <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6" onSubmit={(e) => { e.preventDefault(); apply(nearInput.trim(), qInput.trim()); }}>
        <ClearableInput className="lg:col-span-2" value={nearInput} onChange={setNearInput} showClear={nearInput !== "" || located}
          onClear={() => { setNearInput(""); set({ near: null, lat: null, lon: null }); }}
          onBlur={() => { if (nearInput.trim() !== near) apply(nearInput.trim(), qInput.trim()); }}
          placeholder={located ? "Your location (type to change)" : "ZIP or City, ST"} aria-label="Near" autoComplete="off" />
        <Select label="Radius" value={get("radius", defRadius)} onChange={(v) => set({ radius: v })} options={RADII} />
        <Select label="When" value={get("when", "upcoming")} onChange={(v) => set({ when: v })} options={WHEN} />
        <Select label="State" value={get("state")} onChange={(v) => set({ state: v })} options={stateOpts} searchable />
        <ClearableInput value={qInput} onChange={setQInput} onClear={() => { setQInput(""); set({ q: null }); }}
          onBlur={() => { if (qInput.trim() !== get("q")) apply(nearInput.trim(), qInput.trim()); }}
          placeholder="Name, venue, promoter" aria-label="Keywords" autoComplete="off" />
      </form>
      <LocateButton onLocated={(la, lo) => { setNearInput(""); set({ near: null, lat: la, lon: lo }); }} />
      {!!stats.data?.auctions && (
      <div className="flex flex-wrap gap-2" role="group" aria-label="Type">
        {[["", "Shows & auctions"], ["show", "Shows"], ["auction", "Auctions"]].map(([k, v]) => (
          <button key={k} type="button" aria-pressed={get("type") === k} onClick={() => set({ type: k || null })}
            className={`chip cursor-pointer !px-3 !py-1 ${get("type") === k ? "!border-cyan-400 !bg-cyan-500/20 !text-cyan-200" : "hover:border-zinc-500"}`}>{v}</button>
        ))}
      </div>
      )}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Categories">
        {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
          <button key={k} type="button" aria-pressed={cats.includes(k)} onClick={() => toggleCat(k)}
            className={`chip cursor-pointer !px-3 !py-1 ${cats.includes(k) ? "!border-rose-400 !bg-rose-500/20 !text-rose-200" : "hover:border-zinc-500"}`}>{v}</button>
        ))}
      </div>
      {res.error && <p className="text-red-300">{(res.error as Error).message}</p>}
      {d && (
        <>
          <p className={`text-sm text-zinc-400 ${d.notice?.startsWith("No confirmed") ? "hidden" : ""}`} aria-live="polite">{d.total.toLocaleString()} results{d.center ? ` within ${d.radius_mi} mi of ${d.center.kind === "coords" ? "your location" : d.center.label}` : ""}</p>
          {d.notice && <p className="card p-4 text-zinc-300">{d.notice}</p>}
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <div className="space-y-3 lg:max-h-[640px] lg:overflow-auto lg:pr-1 scroll-thin">
              {d.hits.map((s) => <ShowCard key={s.id} s={s} onHover={setHover} lit={hover === s.id} />)}
            </div>
            <MapView className="h-[420px] lg:sticky lg:top-4 lg:h-[640px]" places={d.map_hits} center={d.center} radiusMi={d.radius_mi} highlightId={hover} onHoverPin={setHover} />
          </div>
          {d.total > 0 && (
            <div className="grid gap-5 md:grid-cols-3">
              <div className="card p-4"><h2 className="mb-3 text-sm font-semibold text-zinc-300">By month</h2>
                <BarChart rows={d.facets.month.map(([k, v]) => ({ key: k, label: monthLabel(k), value: v }))} /></div>
              <div className="card p-4"><h2 className="mb-3 text-sm font-semibold text-zinc-300">By state</h2>
                <BarChart rows={d.facets.state.slice(0, 8).map(([k, v]) => ({ key: k, label: k, value: v }))} onPick={(k) => set({ state: k })} active={get("state")} /></div>
              <div className="card p-4"><h2 className="mb-3 text-sm font-semibold text-zinc-300">By category</h2>
                <BarChart rows={d.facets.category.map(([k, v]) => ({ key: k, label: CATEGORY_LABELS[k] ?? k, value: v }))} onPick={toggleCat} /></div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
