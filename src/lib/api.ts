// Tiny client for K-connect's database functions (Supabase PostgREST RPC) — no SDK needed.
// The publishable key is meant to be public: every function checks its own token or passcode.

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://gjvaizfocwbcbgonqtan.supabase.co";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY ?? "sb_publishable_iuYcvmHxw6uPgIQFp6vJrw_eZymezx9";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}, opts: { signal?: AbortSignal; keepalive?: boolean } = {}): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(args),
    signal: opts.signal,
    keepalive: opts.keepalive,
    cache: "no-store",
  });
  if (!res.ok) throw new ApiError(`${fn}: ${res.status} ${(await res.text()).slice(0, 200)}`, res.status);
  return (await res.json()) as T;
}

/** Shape returned by most write functions. */
export interface RpcResult {
  ok: boolean;
  error?: string;
  [k: string]: unknown;
}
