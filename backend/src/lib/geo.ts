/** Great-circle distance in km between two lat/lng points. */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Rough road travel time around Nagpur: road distance ~1.3x straight line, ~28 km/h average. */
export function travelMinutes(km: number): number {
  return Math.max(5, Math.round(((km * 1.3) / 28) * 60));
}

// Centre of Nagpur, used when a search has no location.
export const NAGPUR_CENTRE = { lat: 21.1458, lng: 79.0882 };
