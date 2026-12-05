import { X } from "lucide-react";
import { useRef } from "react";

/** Text input with a visible clear (×) button; Escape clears too. */
export function ClearableInput({ value, onChange, onClear, showClear, className = "", ...rest }: {
  value: string; onChange: (v: string) => void; onClear: () => void; showClear?: boolean; className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const ref = useRef<HTMLInputElement>(null);
  const clear = () => { onClear(); ref.current?.focus(); };
  return (
    <div className={`relative ${className}`}>
      <input ref={ref} {...rest} value={value} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape" && (value || showClear)) { e.preventDefault(); clear(); } rest.onKeyDown?.(e); }}
        className="input !pr-9" />
      {(showClear ?? value !== "") && (
        <button type="button" onClick={clear} aria-label="Clear" title="Clear"
          className="absolute inset-y-0 right-1.5 my-auto flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 hover:bg-slate-700/60 hover:text-white">
          <X size={14} />
        </button>
      )}
    </div>
  );
}
