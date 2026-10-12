import { handleGps } from "../handler.ts";

// /api/gps/<private key> — what trackers are given in the control centre (GPS trackers)
export async function GET(req: Request, ctx: RouteContext<"/api/gps/[key]">) {
  return handleGps(req, (await ctx.params).key);
}
export async function POST(req: Request, ctx: RouteContext<"/api/gps/[key]">) {
  return handleGps(req, (await ctx.params).key);
}
