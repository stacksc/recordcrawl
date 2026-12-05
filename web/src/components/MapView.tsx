import L from "leaflet";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import { useEffect, useRef } from "react";
import type { Center, Show } from "../lib/api";

export type View = [number, number, number, number]; // south, west, north, east

// Shows starting within a week glow and pulse; the hovered or selected pin gets a brighter ring.
const soonCutoff = () => { const d = new Date(); d.setDate(d.getDate() + 7); return d.toISOString().slice(0, 10); };
const dot = (hot: boolean, soon = false) =>
  L.divIcon({
    className: "",
    html: `<span class="pin${soon ? " pin-soon" : ""}${hot ? " pin-hot" : ""}"></span>`,
    iconSize: [18, 18], iconAnchor: [9, 9],
  });

/**
 * Interactive map. Reports back what the visitor does: `onSelect` when a pin is clicked (null when the empty map is
 * clicked) and `onViewChange` when they pan or zoom (null whenever the map re-fits itself to new results).
 */
export function MapView({ places, center, radiusMi, highlightId, selectedId, onSelect, onViewChange, onHoverPin, className = "" }: {
  places: Show[]; center?: Center | null; radiusMi?: number | null; highlightId?: string | null; selectedId?: string | null;
  onSelect?: (id: string | null) => void; onViewChange?: (v: View | null) => void;
  onHoverPin?: (id: string | null) => void; className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>();
  const cluster = useRef<L.MarkerClusterGroup>();
  const extras = useRef<L.LayerGroup>();
  const markers = useRef(new Map<string, L.Marker>());
  const placeById = useRef(new Map<string, Show>());
  const programmatic = useRef(false);
  const timer = useRef<number>();
  // Callbacks live in refs so the map isn't rebuilt every time the parent re-renders.
  const cb = useRef({ onSelect, onViewChange, onHoverPin });
  cb.current = { onSelect, onViewChange, onHoverPin };

  useEffect(() => {
    const m = L.map(el.current!, { scrollWheelZoom: false, zoomControl: false }).setView([39.5, -98.35], 4);
    L.control.zoom({ position: "bottomright" }).addTo(m);
    // OpenStreetMap tiles (free, no key); the dark look comes from a CSS filter on the tile pane.
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18, attribution: "© OpenStreetMap contributors",
    }).addTo(m);
    cluster.current = L.markerClusterGroup({
      maxClusterRadius: 45, showCoverageOnHover: false,
      iconCreateFunction: (c) => {
        const n = c.getChildCount();
        const s = n < 10 ? 34 : n < 50 ? 42 : 50;
        return L.divIcon({ html: `<span class="clus">${n}</span>`, className: "", iconSize: [s, s] });
      },
    }).addTo(m);
    extras.current = L.layerGroup().addTo(m);
    map.current = m;
    // Wheel zoom only after the visitor clicks the map, so the page still scrolls normally.
    m.on("click", () => { m.scrollWheelZoom.enable(); cb.current.onSelect?.(null); });
    m.on("mouseout", () => m.scrollWheelZoom.disable());
    m.on("moveend", () => {
      window.clearTimeout(timer.current);
      if (programmatic.current) return cb.current.onViewChange?.(null);
      timer.current = window.setTimeout(() => {
        const b = m.getBounds();
        cb.current.onViewChange?.([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()]);
      }, 200);
    });
    return () => { window.clearTimeout(timer.current); m.remove(); };
  }, []);

  useEffect(() => {
    const m = map.current, cg = cluster.current, ex = extras.current;
    if (!m || !cg || !ex) return;
    cg.clearLayers(); ex.clearLayers(); markers.current.clear(); placeById.current = new Map(places.map((x) => [x.id, x]));
    const pts: L.LatLngExpression[] = [];
    const cutoff = soonCutoff();
    for (const p of places) {
      const mk = L.marker([p.lat, p.lon], { icon: dot(false, p.start_date <= cutoff), title: p.name });
      const pop = document.createElement("div");
      const a = document.createElement("a");
      a.href = `/show/${p.id}`; a.textContent = p.name; a.style.fontWeight = "600";
      const sub = document.createElement("div");
      sub.textContent = `${p.start_date} · ${p.city}, ${p.state_abbrev}`; sub.style.opacity = "0.7";
      pop.append(a, sub);
      mk.bindPopup(pop, { autoPan: false });
      mk.on("mouseover", () => cb.current.onHoverPin?.(p.id));
      mk.on("mouseout", () => cb.current.onHoverPin?.(null));
      mk.on("click", (e) => { L.DomEvent.stopPropagation(e); cb.current.onSelect?.(p.id); });
      markers.current.set(p.id, mk);
      cg.addLayer(mk);
      pts.push([p.lat, p.lon]);
    }
    programmatic.current = true;
    try {
      if (center) {
        if (radiusMi) {
          L.circle([center.lat, center.lon], { radius: radiusMi * 1609.34, color: "#fb7185", weight: 1.5, dashArray: "6 6", fillColor: "#fb7185", fillOpacity: 0.05 }).addTo(ex);
        }
        L.marker([center.lat, center.lon], { icon: L.divIcon({ className: "", html: '<span class="pin-center"></span>', iconSize: [16, 16], iconAnchor: [8, 8] }), interactive: false }).addTo(ex);
        m.fitBounds(L.latLng(center.lat, center.lon).toBounds((radiusMi ?? 25) * 2.2 * 1609.34), { maxZoom: 12, animate: false });
      } else if (pts.length) {
        m.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 11, animate: false });
      }
    } finally {
      programmatic.current = false;
    }
    cb.current.onViewChange?.(null);
  }, [places, center, radiusMi]);

  useEffect(() => {
    markers.current.forEach((mk, id) => {
      const hot = id === highlightId || id === selectedId;
      const soon = (placeById.current.get(id)?.start_date ?? "9") <= soonCutoff();
      mk.setIcon(dot(hot, soon)).setZIndexOffset(hot ? 1000 : 0);
      if (id === selectedId && !mk.isPopupOpen()) mk.openPopup();
    });
    if (!selectedId) map.current?.closePopup();
  }, [highlightId, selectedId, places]);

  useEffect(() => {
    // Leaflet gives marker and cluster icons role="button" without a name: label them for screen readers.
    const root = el.current;
    if (!root) return;
    const fix = () => root.querySelectorAll<HTMLElement>('.leaflet-marker-icon[role="button"]:not([aria-label])').forEach((n) => {
      const t = n.getAttribute("title"), c = n.textContent?.trim();
      n.setAttribute("aria-label", t || (c ? `${c} places here, zoom in` : "Map marker"));
    });
    fix();
    const mo = new MutationObserver(fix);
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  return <div ref={el} className={`rounded-xl border border-slate-700/60 ${className}`} />;
}
