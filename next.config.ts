import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

// Browser security rules for every page. Map pictures and data come from several public services
// (OpenFreeMap, Esri, AWS terrain tiles, Supabase), so images and connections may use any https address;
// scripts only come from K-connect itself, and no other site may put K-connect inside a frame.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https: wss:${dev ? " ws:" : ""}`,
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "manifest-src 'self'",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // location and the camera (agents scan ticket QR codes) only for K-connect itself; no microphone or payment features
  { key: "Permissions-Policy", value: "geolocation=(self), camera=(self), microphone=(), payment=(), usb=(), interest-cohort=()" },
];

const nextConfig: NextConfig = {
  // no "N" badge in development: it covers the map in screenshots (errors still show)
  devIndicators: false,
  poweredByHeader: false,
  // conductors became drivers (Oct 2026): old links in WhatsApp messages and printed sheets keep working
  redirects() {
    return [
      { source: "/conductor", destination: "/driver", permanent: true },
      { source: "/conductors", destination: "/drivers", permanent: true },
    ];
  },
  headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
