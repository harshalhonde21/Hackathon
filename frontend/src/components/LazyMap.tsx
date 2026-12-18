"use client";

import dynamic from "next/dynamic";

// Leaflet touches `window` on import, so it only renders in the browser.
export const LazyMap = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="grid h-[420px] place-items-center rounded-xl bg-stone-100 text-sm text-stone-500">Loading map…</div>,
});
export type { MapPoint } from "./MapView";
