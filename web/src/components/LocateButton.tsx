import { LocateFixed } from "lucide-react";
import { useState } from "react";

/** "Use my location": asks the browser for coordinates and hands them back; shows a message if that fails. */
export function LocateButton({ onLocated, className = "" }: { onLocated: (lat: string, lon: string) => void; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locate = () => {
    setError("");
    if (!navigator.geolocation) return setError("Your browser can't share its location.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setBusy(false); onLocated(pos.coords.latitude.toFixed(4), pos.coords.longitude.toFixed(4)); },
      (err) => {
        setBusy(false);
        setError(err.code === 1
          ? "Location is blocked. Allow it for this site in your browser or phone settings (and turn on Location Services), or type a ZIP."
          : err.code === 3
            ? "Your phone took too long to find you. Try again, or type a ZIP."
            : "Couldn't get your location. Try again, open the site in Safari or Chrome (not inside another app), or type a ZIP.");
      },
      { timeout: 20_000, maximumAge: 5 * 60_000 },
    );
  };
  return (
    <span className={className}>
      <button type="button" onClick={locate} disabled={busy} className="inline-flex items-center gap-1.5 text-sm leading-none text-rose-300 hover:underline disabled:opacity-60">
        <LocateFixed size={14} className="shrink-0" /> <span>{busy ? "Locating…" : "Use my location"}</span>
      </button>
      {error && <span role="alert" className="ml-3 text-sm text-rose-200">{error}</span>}
    </span>
  );
}
