"use client";

import L from "leaflet";
import { useEffect } from "react";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  kind: "origin" | "match" | "equivalent" | "compatible" | "factory" | "dealer" | "repair";
  highlight?: boolean;
}

const COLORS: Record<MapPoint["kind"], string> = {
  origin: "#1c1917",
  match: "#15803d",
  equivalent: "#257de0",
  compatible: "#b45309",
  factory: "#57534e",
  dealer: "#ea580c",
  repair: "#7c3aed",
};

function pin(kind: MapPoint["kind"], highlight?: boolean) {
  const c = COLORS[kind];
  const size = highlight ? 34 : kind === "origin" ? 30 : 26;
  const inner = kind === "origin" ? '<circle cx="12" cy="10" r="3.2" fill="#fff"/>' : '<circle cx="12" cy="10" r="3" fill="#fff"/>';
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
    html: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="filter: drop-shadow(0 1px 2px rgb(0 0 0 / .35))"><path d="M12 2a8 8 0 0 0-8 8c0 6 8 12 8 12s8-6 8-12a8 8 0 0 0-8-8z" fill="${c}" stroke="#fff" stroke-width="1.5"/>${inner}</svg>`,
  });
}

function FitBounds({ points }: { points: MapPoint[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 13);
      return;
    }
    map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), { padding: [36, 36], maxZoom: 14 });
  }, [map, points]);
  return null;
}

export default function MapView({
  points,
  radius,
  height = 420,
  onSelect,
}: {
  points: MapPoint[];
  radius?: { lat: number; lng: number; km: number };
  height?: number;
  onSelect?: (id: string) => void;
}) {
  return (
    <MapContainer center={[21.1458, 79.0882]} zoom={11} style={{ height, width: "100%" }} scrollWheelZoom={false}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {radius && (
        <Circle center={[radius.lat, radius.lng]} radius={radius.km * 1000} pathOptions={{ color: "#ea580c", weight: 1, fillOpacity: 0.04, dashArray: "4 6" }} />
      )}
      {points.map((p) => (
        <Marker
          key={p.id}
          position={[p.lat, p.lng]}
          icon={pin(p.kind, p.highlight)}
          zIndexOffset={p.kind === "origin" ? 1000 : p.highlight ? 500 : 0}
          eventHandlers={onSelect ? { click: () => onSelect(p.id) } : undefined}
        >
          <Popup>
            <strong>{p.title}</strong>
            {p.subtitle && <div style={{ fontSize: 12, color: "#57534e" }}>{p.subtitle}</div>}
          </Popup>
        </Marker>
      ))}
      <FitBounds points={points} />
    </MapContainer>
  );
}

export const MAP_LEGEND: Array<{ kind: MapPoint["kind"]; label: string; color: string }> = (Object.keys(COLORS) as MapPoint["kind"][]).map((k) => ({
  kind: k,
  label: k,
  color: COLORS[k],
}));
