/** Public address of the site (set NEXT_PUBLIC_SITE_URL when a custom domain is connected). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://k-connect-sigma.vercel.app").replace(/\/$/, "");
