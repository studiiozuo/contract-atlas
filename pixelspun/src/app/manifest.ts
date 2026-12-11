import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PixelSpun Clipping Workforce",
    short_name: "PixelSpun",
    description: "Turn content into capital.",
    start_url: "/",
    display: "standalone",
    background_color: "#080D17",
    theme_color: "#080D17",
    orientation: "portrait",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
