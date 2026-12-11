import { CircleCheck, Circle } from "lucide-react";
import type { Show } from "../lib/api";
import { connectUrl, useAccount } from "../lib/account";

/** "I went here": adds the show to the visitor's private My crawls journal on Collect & Crawl. */
export function VisitButton({ s }: { s: Show }) {
  const a = useAccount();
  const on = a.isVisited(s.id);
  const label = !a.connected ? "Sign in to keep a journal of shows you've been to" : on ? "Remove from My crawls" : "Add to My crawls";
  const click = () => { if (!a.connected) { location.href = connectUrl; return; } a.toggleVisit(s); };
  return (
    <button type="button" onClick={click} aria-pressed={on} title={label} aria-label={label}
      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${on ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200" : "border-white/20 text-zinc-300 hover:border-amber-300 hover:text-amber-200"}`}>
      {on ? <CircleCheck size={16} /> : <Circle size={16} />} {on ? "You went here" : "I went here"}
    </button>
  );
}
