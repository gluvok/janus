import type { MetadataRoute } from "next";
import { ProjectSlug } from "@/lib/constants/enums";
import { PROJECT_REGISTRY } from "@/lib/projects";

const SHORTCUT_ICONS = [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }];

/** Installable app manifest. iPhones only allow web push for sites added to the Home Screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "gluvok Dashboard",
    short_name: "gluvok",
    start_url: "/",
    display: "standalone",
    background_color: "#f9fbf8", // same hex as the icons
    theme_color: "#f9fbf8",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    // Long-press the app icon. Logged-out taps land on the login page via proxy.ts.
    shortcuts: [ProjectSlug.ENTRIES, ProjectSlug.WEIGHMENTS].map((slug) => ({
      name: PROJECT_REGISTRY[slug].name,
      short_name: PROJECT_REGISTRY[slug].name,
      url: `/projects/${slug}`,
      icons: SHORTCUT_ICONS,
    })),
  };
}
