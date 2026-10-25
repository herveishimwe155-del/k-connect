import type { MetadataRoute } from "next";
import { SITE_URL } from "@/site/url.ts";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/driver", "/agent", "/start", "/api", "/book", "/tickets", "/trips"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
