import { CalendarDays, MapPin, Ticket } from "lucide-react";
import { Link } from "react-router-dom";
import { StarButton } from "./StarButton";
import { CATEGORY_LABELS, dateRange, type Show } from "../lib/api";

export function ShowCard({ s, onHover, lit = false }: { s: Show; onHover?: (id: string | null) => void; lit?: boolean }) {
  return (
    <Link to={`/show/${s.id}`} onMouseEnter={() => onHover?.(s.id)} onMouseLeave={() => onHover?.(null)}
      onFocus={() => onHover?.(s.id)} onBlur={() => onHover?.(null)}
      className={`card card-hover block p-4 ${lit ? "!border-cyan-400/50" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold text-zinc-100">{s.name}</h3>
        <div className="flex shrink-0 items-center gap-1">
          {s.distance_mi != null && <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-sm font-medium text-rose-300">{s.distance_mi} mi</span>}
          <StarButton s={s} />
        </div>
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-sm text-rose-200"><CalendarDays size={14} /> {dateRange(s.start_date, s.end_date)}
        {s.event_status !== "scheduled" && <span className="ml-2 rounded bg-red-500/20 px-1.5 text-sm uppercase text-red-300">{s.event_status}</span>}</div>
      <div className="mt-0.5 flex items-center gap-1.5 text-sm text-zinc-400"><MapPin size={12} /> {[s.venue, `${s.city}, ${s.state_abbrev}`].filter(Boolean).join(" · ")}</div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {s.source === "listing" && <span title="Date comes from a listing site. Confirm with the organizer." className="rounded-full bg-amber-500/15 px-2 py-0.5 text-sm font-medium text-amber-300">Unconfirmed date</span>}
        {s.event_type === "auction" && <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-sm font-medium text-cyan-200">Auction</span>}
        {s.categories.map((c) => <span key={c} className="chip">{CATEGORY_LABELS[c] ?? c}</span>)}
        {s.admission && <span className="ml-auto flex items-center gap-1 text-sm text-zinc-400"><Ticket size={12} /> {s.admission}</span>}
      </div>
    </Link>
  );
}
