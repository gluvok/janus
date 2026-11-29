import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PROJECT_REGISTRY } from "@/lib/projects";
import manifest from "./manifest";

const ICON = { src: "/icon-192.png", sizes: "192x192", type: "image/png" };

describe("manifest shortcuts", () => {
  const shortcuts = manifest().shortcuts ?? [];

  it("offers Entries and Weighments with the app icon", () => {
    expect(shortcuts).toEqual([
      { name: "Entries", short_name: "Entries", url: "/projects/entries", icons: [ICON] },
      { name: "Weighments", short_name: "Weighments", url: "/projects/weighments", icons: [ICON] },
    ]);
  });

  it("points every shortcut at a real project page", () => {
    expect(existsSync("app/projects/[project]/page.tsx")).toBe(true);
    for (const { url } of shortcuts) {
      const slug = url.match(/^\/projects\/([^/?#]+)$/)?.[1] ?? "";
      expect(PROJECT_REGISTRY).toHaveProperty(slug);
    }
  });

  it("uses an icon file that exists", () => {
    expect(existsSync(`public${ICON.src}`)).toBe(true);
  });
});
