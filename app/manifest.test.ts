import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "./manifest";

const ICON = { src: "/icon-192.png", sizes: "192x192", type: "image/png" };

describe("web app manifest", () => {
  const m = manifest();

  it("installs as Mesto, standalone, from the start page", () => {
    expect(m).toMatchObject({ name: "Mesto", short_name: "Mesto", start_url: "/" });
    expect(m.display).toBe("standalone");
  });

  it("lists the 192 and 512 icons, and the files exist", () => {
    const sizes = (m.icons ?? []).map((i) => i.sizes);
    expect(sizes).toEqual(["192x192", "512x512"]);
    for (const { src } of m.icons ?? []) expect(existsSync(`public${src}`)).toBe(true);
  });

  describe("shortcuts", () => {
    const shortcuts = m.shortcuts ?? [];

    it("offers Entries and Weighments with the app icon", () => {
      expect(shortcuts).toEqual([
        { name: "Entries", short_name: "Entries", url: "/entries", icons: [ICON] },
        { name: "Weighments", short_name: "Weighments", url: "/weighments", icons: [ICON] },
      ]);
    });

    it("points every shortcut at a real page", () => {
      for (const { url } of shortcuts) expect(existsSync(`app${url}/page.tsx`)).toBe(true);
    });

    it("uses an icon file that exists", () => {
      expect(existsSync(`public${ICON.src}`)).toBe(true);
    });
  });
});
