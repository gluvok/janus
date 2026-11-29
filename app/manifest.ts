import type { MetadataRoute } from "next";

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
  };
}
