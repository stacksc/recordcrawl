import { Star } from "lucide-react";
import type { Show } from "../lib/api";
import { connectUrl, useAccount } from "../lib/account";

export function StarButton({ s }: { s: Show }) {
  const a = useAccount();
  const on = a.isStarred(s.id);
  const label = !a.connected ? "Sign in to save shows" : on ? "Remove from saved shows" : "Save this show";
  const click = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (!a.connected) { location.href = connectUrl; return; }
    a.toggleStar(s);
  };
  return (
    <button type="button" onClick={click} aria-label={label} aria-pressed={on} title={label}
      className={`shrink-0 rounded-full p-1.5 transition hover:bg-white/10 ${on ? "text-amber-300" : "text-zinc-500 hover:text-amber-200"}`}>
      <Star size={16} fill={on ? "currentColor" : "none"} />
    </button>
  );
}
