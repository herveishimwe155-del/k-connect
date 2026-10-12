// The live-bus snapshot through the website's own address, shared for 3 seconds by Vercel's network.
// However many riders have the map open, the database then answers about once every 3 seconds per
// region instead of once every 5 seconds per phone. Phones use it when NEXT_PUBLIC_LIVE_VIA_SITE=1
// (see src/lib/live.ts and README "Growing"); otherwise they ask the database directly.
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/api.ts";

export async function GET() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/kc_live`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: "{}",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(String(res.status));
    return new Response(await res.text(), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=0, s-maxage=3, stale-while-revalidate=5",
      },
    });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
