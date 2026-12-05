import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShowCard } from "../components/ShowCard";
import { ClearableInput } from "../components/ClearableInput";
import { LocateButton } from "../components/LocateButton";
import { api, CATEGORY_LABELS, dateRange, qs } from "../lib/api";
import { snapRadius, useAccount } from "../lib/account";

export function HomePage() {
  const nav = useNavigate();
  const [near, setNear] = useState(() => localStorage.getItem("near") ?? "");
  const [applied, setApplied] = useState(near);
  const acct = useAccount();
  const homeRadius = snapRadius(acct.prefs?.radius, 250);
  useEffect(() => { const z = acct.prefs?.zip; if (z && !localStorage.getItem("near")) { setNear(z); setApplied(z); } }, [acct.prefs?.zip]);
  const stats = useQuery({ queryKey: ["stats"], queryFn: api.stats });
  const wk = useQuery({ queryKey: ["weekend", applied], queryFn: () => api.weekend(applied), enabled: !!applied });
  const soon = useQuery({
    queryKey: ["soon", applied, homeRadius], enabled: !!applied,
    queryFn: ({ signal }) => api.search(qs({ near: applied, radius: homeRadius, limit: 6, sort: "date" }), signal),
  });
  const nearest = useQuery({
    queryKey: ["nearest", applied], enabled: !!applied && !!soon.data && soon.data.total === 0,
    queryFn: ({ signal }) => api.search(qs({ near: applied, radius: 1000, limit: 6, sort: "distance" }), signal),
  });
  const states = useQuery({ queryKey: ["states"], queryFn: api.states });
  const next = useQuery({ queryKey: ["next"], queryFn: ({ signal }) => api.search(qs({ limit: 9, sort: "date" }), signal), enabled: !applied });
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const v = near.trim();
    if (!v) return nav("/search");
    localStorage.setItem("near", v);
    setApplied(v);
  };
  return (
    <div className="space-y-10">
      <section className="pt-6 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Find record fairs{stats.data?.auctions ? " and auctions" : ""} near you</h1>
        <p className="mx-auto mt-3 max-w-xl text-zinc-400">Vinyl record fairs, swap meets and music-collector shows. Search by ZIP, radius, state and date.</p>
        <form onSubmit={go} className="mx-auto mt-6 flex max-w-md gap-2">
          <ClearableInput className="flex-1" value={near} onChange={setNear} onClear={() => { setNear(""); setApplied(""); localStorage.removeItem("near"); }} placeholder="ZIP or City, ST" aria-label="ZIP or city" autoComplete="off" />
          <button className="btn whitespace-nowrap" type="submit"><Search size={16} /> Find shows</button>
        </form>
        <div className="mt-3"><LocateButton onLocated={(lat, lon) => nav(`/search?lat=${lat}&lon=${lon}&radius=100`)} /></div>
        {stats.data && <p className="mt-3 text-xs text-zinc-500">{stats.data.upcoming.toLocaleString()} upcoming shows{stats.data.auctions > 0 ? " and auctions" : ""} in {stats.data.states} states</p>}
      </section>
      {applied && (
        <section aria-live="polite">
          {wk.isLoading && <p className="text-zinc-400">Looking…</p>}
          {wk.error && <p className="text-red-300">{(wk.error as Error).message}</p>}
          {wk.data && (
            <>
              <div className="mb-3 flex items-end justify-between">
                <h2 className="text-lg font-semibold">This weekend near {wk.data.center.label} <span className="text-sm font-normal text-zinc-500">{dateRange(wk.data.from, wk.data.to)}</span></h2>
                <Link className="text-sm text-rose-300 hover:underline" to={`/search?near=${encodeURIComponent(applied)}`}>All upcoming →</Link>
              </div>
              {wk.data.hits.length === 0
                ? <p className="text-zinc-400">Nothing within 100 miles this weekend.</p>
                : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{wk.data.hits.map((s) => <ShowCard key={s.id} s={s} />)}</div>}
              <div className="mb-3 mt-8 flex items-end justify-between">
                <h2 className="text-lg font-semibold">Coming up within {homeRadius} miles</h2>
                {soon.data && soon.data.total > 0 && (<Link className="text-sm text-rose-300 hover:underline" to={`/search?near=${encodeURIComponent(applied)}&radius=${homeRadius}`}>See all {soon.data ? soon.data.total : ""} →</Link>)}
              </div>
              {soon.data && soon.data.hits.length === 0 && (
                <>
                  <p className="mb-3 text-zinc-400">Nothing within {homeRadius} miles yet. Here are the closest shows anywhere.</p>
                  {nearest.data && nearest.data.hits.length > 0 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{nearest.data.hits.map((s) => <ShowCard key={s.id} s={s} />)}</div>}
                  <p className="mt-3 text-sm"><Link className="text-rose-300" to="/search">Search the whole country</Link></p>
                </>
              )}
              {soon.data && soon.data.hits.length > 0 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{soon.data.hits.map((s) => <ShowCard key={s.id} s={s} />)}</div>}
            </>
          )}
        </section>
      )}
      {!applied && next.data && (
        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="text-lg font-semibold">Coming up next</h2>
            <Link className="text-sm text-rose-300 hover:underline" to="/search">See all {next.data.total} →</Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{next.data.hits.map((s) => <ShowCard key={s.id} s={s} />)}</div>
        </section>
      )}
      <section>
        <h2 className="mb-3 text-lg font-semibold">Browse by category</h2>
        <div className="flex flex-wrap gap-2">
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
            <Link key={k} to={`/search?category=${k}`} className="chip !px-3 !py-1.5 hover:border-rose-400 hover:text-rose-200">{v}</Link>
          ))}
        </div>
      </section>
      {states.data && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Browse by state</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {states.data.filter((x) => x.count > 0).sort((a, b) => a.name.localeCompare(b.name)).map((x) => (
              <Link key={x.abbrev} to={`/search?state=${x.abbrev}`} className="card card-hover flex items-center justify-between px-3 py-2 text-sm">
                <span className="truncate">{x.name}</span><span className="ml-2 text-xs tabular-nums text-rose-300">{x.count}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
