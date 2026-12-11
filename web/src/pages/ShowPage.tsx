import { useQuery } from "@tanstack/react-query";
import { Meetups } from "../components/Meetups";
import { StarButton } from "../components/StarButton";
import { VisitButton } from "../components/VisitButton";
import { CalendarDays, CalendarPlus, ExternalLink, MapPin, Share2, Ticket } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { MapView } from "../components/MapView";
import { api, CATEGORY_LABELS, dateRange, type Show } from "../lib/api";

const ics = (t: string) => t.replace(/\\/g, "\\\\").replace(/[,;]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
const nextDay = (d: string) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10).replace(/-/g, ""); };
function downloadIcs(s: Show) {
  const where = [s.venue, s.address, `${s.city}, ${s.state_abbrev} ${s.zip}`].filter(Boolean).join(", ");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RecordCrawl//EN", "BEGIN:VEVENT", `UID:${s.id}@recordcrawl`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
    `DTSTART;VALUE=DATE:${s.start_date.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${nextDay(s.end_date)}`, `SUMMARY:${ics(s.name)}`, `LOCATION:${ics(where)}`,
    `DESCRIPTION:${ics(`Confirm dates with the organizer.${s.url ? " " + s.url : ""}`)}`, "END:VEVENT", "END:VCALENDAR"];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" }));
  a.download = `${s.id}.ics`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function ShowPage() {
  const { id = "" } = useParams();
  const [copied, setCopied] = useState(false);
  const q = useQuery({ queryKey: ["show", id], queryFn: () => api.show(id) });
  if (q.isLoading) return <p className="text-zinc-400">Loading…</p>;
  if (q.error || !q.data) return <p className="text-zinc-400">Show not found. <Link className="text-rose-300" to="/search">Find shows</Link></p>;
  const s = q.data;
  const addr = [s.address, `${s.city}, ${s.state_abbrev} ${s.zip}`].filter(Boolean).join(", ");
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <article className="space-y-4">
        <Link to="/search" className="text-sm text-rose-300 hover:underline">← All shows</Link>
        {s.event_type === "auction" && <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-sm font-medium text-cyan-200">Auction</span>}
        <div className="flex items-start justify-between gap-3"><h1 className="text-3xl font-bold tracking-tight">{s.name}</h1><StarButton s={s} /></div>
        <div><VisitButton s={s} /></div>
        {s.event_status !== "scheduled" && <p className="rounded bg-red-500/15 p-2 text-sm font-semibold uppercase text-red-300">{s.event_status}</p>}
        <ul className="space-y-2 text-zinc-300">
          <li className="flex gap-2"><CalendarDays size={18} className="mt-0.5 text-rose-400" /> {dateRange(s.start_date, s.end_date)}</li>
          <li className="flex gap-2"><MapPin size={18} className="mt-0.5 text-rose-400" /> <span>{s.venue && <b>{s.venue}<br /></b>}{addr}</span></li>
          {s.admission && <li className="flex gap-2"><Ticket size={18} className="mt-0.5 text-rose-400" /> Admission: {s.admission}</li>}
          {s.table_count && <li className="pl-7">About {s.table_count.toLocaleString()} tables</li>}
        </ul>
        <div className="flex flex-wrap gap-1.5">{s.categories.map((c) => <span key={c} className="chip">{CATEGORY_LABELS[c] ?? c}</span>)}</div>
        {s.description && <p className="text-zinc-300">{s.description}</p>}
        {s.organizer && <p className="text-sm text-zinc-400">Organizer: {s.organizer}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn !bg-transparent !text-rose-300 ring-1 ring-rose-400/40" onClick={() => downloadIcs(s)}><CalendarPlus size={16} /> Add to calendar</button>
          <button type="button" className="btn !bg-transparent !text-rose-300 ring-1 ring-rose-400/40" onClick={async () => {
            const data = { title: s.name, text: `${s.name}, ${dateRange(s.start_date, s.end_date)} in ${s.city}, ${s.state_abbrev}`, url: location.href };
            if (navigator.share) { try { await navigator.share(data); } catch { /* cancelled */ } }
            else { await navigator.clipboard?.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); }
          }}><Share2 size={16} /> {copied ? "Link copied" : "Share"}</button>
        </div>
        {s.url && <a className="btn" href={s.url} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink size={16} /> Organizer's page</a>}
        {s.source === "listing" && <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">Unconfirmed date. This one comes from a listing site, not the organizer's own page. Check with the organizer before you go.</p>}
        <p className="text-sm text-zinc-500">{s.last_verified ? `Last verified ${s.last_verified}.` : "Not yet verified."} Always confirm with the organizer.</p>
        <Meetups s={s} />
        <p className="text-sm text-zinc-500"><a className="underline hover:text-zinc-300" href={`https://collectandcrawl.cloud/feedback?from=recordcrawl.cloud&show=${encodeURIComponent(s.id)}&name=${encodeURIComponent(s.name)}`}>Report a problem with this listing</a></p>
      </article>
      <MapView className="h-80 lg:h-[420px]" places={[s]} />
    </div>
  );
}
