import type { MetadataRoute } from "next";
import { readNetwork } from "@/site/network-stats.ts";
import { SITE_URL } from "@/site/url.ts";

export default function sitemap(): MetadataRoute.Sitemap {
  const net = readNetwork();
  const page = (path: string, priority: number, changeFrequency: "daily" | "weekly" | "monthly" = "weekly") => ({
    url: `${SITE_URL}${path}`,
    changeFrequency,
    priority,
  });
  return [
    page("/", 1),
    page("/map", 0.9, "daily"),
    page("/go", 0.8),
    page("/plan", 0.7),
    page("/routes", 0.7),
    page("/drivers", 0.6, "monthly"),
    page("/partners", 0.6, "monthly"),
    page("/privacy", 0.2, "monthly"),
    page("/terms", 0.2, "monthly"),
    page("/security", 0.3, "monthly"),
    ...net.parks.map((p) => page(`/park/${p.id}`, 0.6, "daily")),
    ...net.routes.map((r) => page(`/route/${encodeURIComponent(r.ref)}`, 0.5)),
    ...net.stops.map((s) => page(`/stop/${s.id}`, 0.3)),
  ];
}
