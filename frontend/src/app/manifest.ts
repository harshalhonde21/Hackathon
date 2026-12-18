import type { MetadataRoute } from "next";

// Lets people "Add to Home Screen" on their phone and open SpareNear like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SpareNear: find spare parts near you",
    short_name: "SpareNear",
    description: "Find the spare part your machine needs at factories, parts shops and repair shops near you in Nagpur.",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f3ef",
    theme_color: "#ea580c",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
