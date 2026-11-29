import type { MetadataRoute } from "next";

const BACKGROUND = "#f7f6f2"; // --background in globals.css, and the icons' fill
const SHORTCUT_ICONS = [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }];

/** Installable app manifest. iPhones only allow web push for sites added to the Home Screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mesto",
    short_name: "Mesto",
    start_url: "/",
    display: "standalone",
    background_color: BACKGROUND,
    theme_color: BACKGROUND,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    // Long-press the app icon. Logged-out taps land on the login page via proxy.ts.
    shortcuts: [
      { name: "Entries", short_name: "Entries", url: "/entries", icons: SHORTCUT_ICONS },
      { name: "Weighments", short_name: "Weighments", url: "/weighments", icons: SHORTCUT_ICONS },
    ],
  };
}
