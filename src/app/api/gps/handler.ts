// GPS trackers in buses send their positions to /api/gps/<private key>; K-connect shows the bus LIVE on
// its route. The key is a tracker's own private key, or the fleet key used by a tracking server
// (then the tracker's ID tells the buses apart). See src/core/gps-parse.ts for the accepted formats.
import { parseGps } from "@/core/gps-parse.ts";
import { rpc, type RpcResult } from "@/lib/api.ts";

const json = (o: unknown, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });

export async function handleGps(req: Request, key: string | null): Promise<Response> {
  if (!key || key.length < 16) return json({ ok: false, error: "forbidden" }, 403);
  const url = new URL(req.url);
  let body: Record<string, unknown> | null = null;
  if (req.method === "POST") {
    const text = (await req.text().catch(() => "")).slice(0, 8000);
    const type = req.headers.get("content-type") ?? "";
    if (type.includes("json") || text.trimStart().startsWith("{")) {
      try {
        body = JSON.parse(text);
      } catch {
        return json({ ok: false, error: "bad_json" }, 400);
      }
    } else if (text) {
      // form-encoded OsmAnd posts
      for (const [k, v] of new URLSearchParams(text)) url.searchParams.set(k, v);
    }
  }
  const fix = parseGps(url.searchParams, body);
  if (!fix) return json({ ok: false, error: "no_position" }, 400);
  try {
    const r = await rpc<RpcResult>("kc_gps", {
      p_key: key,
      p_unique: fix.id,
      p_lat: fix.lat,
      p_lon: fix.lon,
      p_speed: fix.speed,
      p_heading: fix.heading,
      p_accuracy: fix.accuracy,
      p_fix: fix.time ? fix.time.toISOString() : null,
    });
    return json(r, r.error === "forbidden" || r.error === "wrong_device" ? 403 : r.error === "unknown_device" ? 404 : 200);
  } catch {
    // trackers retry on their own: say "try again later" rather than lose the connection
    return json({ ok: false, error: "unavailable" }, 503);
  }
}
