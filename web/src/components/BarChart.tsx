import { useEffect, useState } from "react";

/** Horizontal bar chart in plain HTML/CSS. Rows are links/buttons when `onPick` is given. */
export function BarChart({ rows, onPick, format = (n) => n.toLocaleString(), active }: {
  rows: { key: string; label: string; value: number }[]; onPick?: (key: string) => void;
  format?: (n: number) => string; active?: string | null;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const [grown, setGrown] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setGrown(true)); return () => cancelAnimationFrame(t); }, []);
  return (
    <ul className="-mx-1 space-y-1.5">
      {rows.map((r) => {
        const inner = (
          <>
            <span className="w-28 shrink-0 truncate text-left text-xs text-zinc-300 sm:w-32">{r.label}</span>
            <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-slate-800/80">
              <span className="bar absolute inset-y-0 left-0 rounded-full" style={{ width: grown ? `${(r.value / max) * 100}%` : 0 }} />
            </span>
            <span className="w-12 shrink-0 text-right text-xs tabular-nums text-zinc-400">{format(r.value)}</span>
          </>
        );
        return (
          <li key={r.key}>
            {onPick ? (
              <button type="button" onClick={() => onPick(r.key)} aria-pressed={active === r.key}
                className={`group flex w-full items-center gap-3 rounded-md px-1 py-0.5 transition hover:bg-rose-500/10 ${active === r.key ? "bg-rose-500/15" : ""}`}>{inner}</button>
            ) : (
              <div className="flex items-center gap-3 px-1 py-0.5">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
