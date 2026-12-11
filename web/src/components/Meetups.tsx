import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import type { Show } from "../lib/api";
import { acctCall, connectUrl, SITE, useAccount } from "../lib/account";

interface Person { id: number; name: string; note: string; trade: string; mine: boolean }
interface Info { going: number; trade: number; me: { going: boolean; trade: string | null; note: string }; people: Person[] | null }

export function Meetups({ s }: { s: Show }) {
  const acct = useAccount();
  const show = s.id.replace(/[^A-Za-z0-9._:-]/g, "-").slice(0, 80);
  const [name, setName] = useState<string | null | undefined>(undefined);
  const [nameIn, setNameIn] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [note, setNote] = useState("");
  const [trade, setTrade] = useState("");
  const [msg, setMsg] = useState("");
  const upcoming = s.event_status === "scheduled" && s.end_date >= new Date().toISOString().slice(0, 10);
  const load = () => acctCall(`/api/meetups?site=${SITE}&show=${encodeURIComponent(show)}`).then((d: Info) => { setInfo(d); setNote(d.me.note); setTrade(d.me.trade ?? ""); }).catch(() => {});
  useEffect(() => {
    if (!acct.connected || !upcoming) return;
    acctCall("/api/profile").then((p: { name: string | null }) => setName(p.name)).catch(() => setName(null));
    load();
  }, [acct.connected, show]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!upcoming) return null;
  const err = (e: unknown) => setMsg(e instanceof Error ? e.message : "Something went wrong.");
  const put = (kind: "going" | "trade", text: string) => acctCall("/api/meetups", "PUT", { site: SITE, show, kind, text, end_date: s.end_date }).then(load);
  const remove = (kind: string) => acctCall(`/api/meetups?site=${SITE}&show=${encodeURIComponent(show)}&kind=${kind}`, "DELETE").then(load);
  return (
    <section className="card space-y-3 p-4" aria-label="Who's going">
      <h2 className="flex items-center gap-2 font-semibold"><Users size={16} /> Going to this show?</h2>
      {!acct.connected ? (
        <p className="text-sm text-zinc-400">Say you're going and see who else is, using an anonymous display name. <a className="text-amber-300 underline" href={connectUrl}>Sign in with your Collect &amp; Crawl account</a>.</p>
      ) : name === undefined ? <p className="text-sm text-zinc-500">Loading…</p> : !name ? (
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); acctCall("/api/profile", "PUT", { name: nameIn }).then((p: { name: string }) => { setName(p.name); setMsg(""); }).catch(err); }}>
          <input className="min-w-[10rem] flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm" value={nameIn} onChange={(e) => setNameIn(e.target.value)} maxLength={24} placeholder="Pick a display name (not your email)" aria-label="Display name" />
          <button className="btn" type="submit">Save name</button>
        </form>
      ) : (
        <>
          <p className="text-sm text-zinc-400">{info ? `${info.going} going · ${info.trade} bringing items to trade` : ""} <span className="text-zinc-500">· you're “{name}”</span></p>
          <div className="space-y-2">
            <input className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm" value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder="Where to find you (e.g. table 14, near the entrance)" aria-label="Where to find you" />
            <input className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm" value={trade} onChange={(e) => setTrade(e.target.value)} maxLength={140} placeholder="Bringing or looking for (optional)" aria-label="Bringing or looking for" />
            <div className="flex flex-wrap gap-2">
              <button className="btn" onClick={() => { setMsg(""); put("going", note).then(() => (trade.trim() ? put("trade", trade) : info?.me.trade != null ? remove("trade") : undefined)).then(() => setMsg("Saved.")).catch(err); }}>{info?.me.going ? "Update" : "I'm going"}</button>
              {info?.me.going && <button className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 hover:bg-white/5" onClick={() => { remove("going").then(() => remove("trade")).then(() => setMsg("Removed.")).catch(err); }}>Not going</button>}
            </div>
          </div>
          {info?.people ? (
            <ul className="divide-y divide-white/5 text-sm" aria-label="People going">
              {info.people.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 py-2">
                  <span><b className="text-zinc-100">{p.name}</b>{p.note && <span className="text-zinc-400"> · {p.note}</span>}{p.trade && <span className="block text-sm text-amber-200">Trade: {p.trade}</span>}</span>
                  {!p.mine && <button className="shrink-0 text-sm text-zinc-500 underline hover:text-zinc-300" onClick={() => { if (confirm("Report this entry? It's hidden after a few reports.")) acctCall("/api/meetups/report", "POST", { id: p.id }).then(() => setMsg("Reported. Thank you.")).catch(err); }}>Report</button>}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-zinc-500">Mark yourself as going to see who else is.</p>}
        </>
      )}
      {msg && <p className="text-sm text-amber-200" role="status">{msg}</p>}
      <p className="text-sm text-zinc-500">Anonymous names only. No messages, links or emails: find each other at the show. Meet in public and use your own judgment when trading. Entries disappear after the show.</p>
    </section>
  );
}
