import type { MetadataRoute } from "next";

/** Mesto is an internal dashboard: keep every page out of search engines. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
