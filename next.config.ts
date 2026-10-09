import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // no "N" badge in development: it covers the map in screenshots (errors still show)
  devIndicators: false,
  // conductors became drivers (Oct 2026): old links in WhatsApp messages and printed sheets keep working
  redirects() {
    return [
      { source: "/conductor", destination: "/driver", permanent: true },
      { source: "/conductors", destination: "/drivers", permanent: true },
    ];
  },
};

export default nextConfig;
