import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // no "N" badge in development: it covers the map in screenshots (errors still show)
  devIndicators: false,
};

export default nextConfig;
