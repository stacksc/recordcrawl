import { Check, ChevronDown, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

export interface Option { value: string; label: string; hint?: string }

/** Styled dropdown that replaces the browser's native <select>. Keyboard: arrows, Enter, Esc, type to filter. */
export function Select({ value, onChange, options, name, label, searchable = false, className = "" }: {
  value: string; onChange: (v: string) => void; options: Option[]; name?: string; label: string;
  searchable?: boolean; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? options.filter((o) => o.label.toLowerCase().includes(t) || o.value.toLowerCase() === t) : options;
  }, [options, q]);
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  useEffect(() => { list.current?.children[active]?.scrollIntoView({ block: "nearest" }); }, [active, open]);

  const openMenu = () => { setQ(""); setActive(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const pick = (o: Option | undefined) => { if (o) onChange(o.value); setOpen(false); root.current?.querySelector("button")?.focus(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openMenu(); } return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, shown.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(shown[active]); }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key === "Tab") setOpen(false);
  };

  return (
    <div ref={root} className={`relative ${className}`} onKeyDown={onKey}>
      {name && <input type="hidden" name={name} value={value} />}
      <button type="button" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={id}
        onClick={() => (open ? setOpen(false) : openMenu())}
        className="input flex items-center justify-between gap-2 text-left">
        <span className={current && current.value ? "truncate" : "truncate text-zinc-500"}>{current?.label ?? label}</span>
        <ChevronDown size={16} className={`shrink-0 text-zinc-500 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="menu absolute left-0 z-40 mt-1.5 w-full min-w-44 overflow-hidden">
          {searchable && (
            <div className="flex items-center gap-2 border-b border-slate-700/60 px-3 py-2">
              <Search size={14} className="text-zinc-500" />
              <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} placeholder="Filter…"
                autoComplete="off" data-1p-ignore data-lpignore="true" aria-label={`Filter ${label}`}
                className="w-full bg-transparent text-sm outline-none placeholder:text-zinc-500" />
            </div>
          )}
          <ul ref={list} id={id} role="listbox" aria-label={label} className="scroll-thin max-h-64 overflow-auto p-1">
            {shown.length === 0 && <li className="px-3 py-2 text-sm text-zinc-500">No matches</li>}
            {shown.map((o, i) => (
              <li key={o.value} role="option" aria-selected={o.value === value}
                onMouseEnter={() => setActive(i)} onClick={() => pick(o)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-1.5 text-sm ${i === active ? "bg-rose-500/20 text-white" : "text-zinc-300"}`}>
                <span className="truncate">{o.label}</span>
                <span className="flex items-center gap-2 text-xs text-zinc-500">
                  {o.hint}{o.value === value && <Check size={14} className="text-rose-300" />}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
