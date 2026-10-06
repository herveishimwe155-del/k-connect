// Web Push (RFC 8291 message encryption + RFC 8188 aes128gcm + RFC 8292 VAPID) using only
// WebCrypto, so the same code runs in Node (tests) and Deno (Supabase Edge Function).

const te = new TextEncoder();

export function b64uEncode(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64uDecode(str: string): Uint8Array {
  const s = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const buf = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", buf(ikm), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: buf(salt), info: buf(info) }, key, length * 8));
}

/** Raw (65-byte uncompressed) P-256 public key → JWK x/y. */
function rawToXY(raw: Uint8Array): { x: string; y: string } {
  return { x: b64uEncode(raw.slice(1, 33)), y: b64uEncode(raw.slice(33, 65)) };
}

/**
 * Encrypt a push message for one subscription (RFC 8291, single aes128gcm record).
 * `opts` lets tests fix the server key pair and salt to reproduce the RFC example.
 */
export async function encryptPayload(
  plaintext: Uint8Array,
  uaPublicB64: string,
  authB64: string,
  opts: { asPrivateB64?: string; asPublicB64?: string; salt?: Uint8Array } = {},
): Promise<Uint8Array> {
  const uaPublic = b64uDecode(uaPublicB64);
  const auth = b64uDecode(authB64);
  let asPrivate: CryptoKey;
  let asPublic: Uint8Array;
  if (opts.asPrivateB64 && opts.asPublicB64) {
    asPublic = b64uDecode(opts.asPublicB64);
    asPrivate = await crypto.subtle.importKey(
      "jwk",
      { kty: "EC", crv: "P-256", d: opts.asPrivateB64, ...rawToXY(asPublic), ext: true },
      { name: "ECDH", namedCurve: "P-256" },
      false,
      ["deriveBits"],
    );
  } else {
    const kp = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    asPrivate = kp.privateKey;
    asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  }
  const uaKey = await crypto.subtle.importKey("raw", buf(uaPublic), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, asPrivate, 256));
  const ikm = await hkdf(auth, ecdh, concat(te.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", buf(cek), "AES-GCM", false, ["encrypt"]);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: buf(nonce) }, key, buf(concat(plaintext, new Uint8Array([2])))));
  const header = new Uint8Array(21 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, sealed);
}

export interface VapidKeys {
  /** base64url raw public key — the browser's applicationServerKey */
  publicKey: string;
  /** private key as JWK */
  privateJwk: JsonWebKey;
}

export async function generateVapidKeys(): Promise<VapidKeys> {
  const kp = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  return {
    publicKey: b64uEncode(new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey))),
    privateJwk: await crypto.subtle.exportKey("jwk", kp.privateKey),
  };
}

/** VAPID Authorization header value for a push service endpoint (RFC 8292). */
export async function vapidAuth(endpoint: string, keys: VapidKeys, subject: string, nowS = Math.floor(Date.now() / 1000)): Promise<string> {
  const header = b64uEncode(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64uEncode(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowS + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey("jwk", keys.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(`${header}.${claims}`)));
  return `vapid t=${header}.${claims}.${b64uEncode(sig)}, k=${keys.publicKey}`;
}

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Send one push message. Returns the push service's HTTP status (201 = accepted, 404/410 = gone). */
export async function sendPush(target: PushTarget, payload: unknown, keys: VapidKeys, subject: string, ttlS = 600): Promise<number> {
  const body = await encryptPayload(te.encode(JSON.stringify(payload)), target.p256dh, target.auth);
  const res = await fetch(target.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidAuth(target.endpoint, keys, subject),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(ttlS),
      Urgency: "high",
    },
    body: buf(body),
  });
  return res.status;
}
