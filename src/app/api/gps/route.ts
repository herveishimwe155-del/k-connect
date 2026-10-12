import { handleGps } from "./handler.ts";

// /api/gps?key=<private key> — for trackers that can't put the key in the path
export async function GET(req: Request) {
  return handleGps(req, new URL(req.url).searchParams.get("key"));
}
export async function POST(req: Request) {
  return handleGps(req, new URL(req.url).searchParams.get("key"));
}
