import { describe, expect, it } from "vitest";
import { b64uDecode, b64uEncode, encryptPayload, generateVapidKeys, vapidAuth } from "./webpush.ts";

describe("web push", () => {
  it("matches the RFC 8291 example (Appendix A)", async () => {
    const body = await encryptPayload(
      new TextEncoder().encode("When I grow up, I want to be a watermelon"),
      "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
      "BTBZMqHH6r4Tts7J_aSIgg",
      {
        asPrivateB64: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
        asPublicB64: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
        salt: b64uDecode("DGv6ra1nlYgDCS1FRnbzlw"),
      },
    );
    expect(b64uEncode(body)).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });

  it("signs a VAPID token the public key verifies", async () => {
    const keys = await generateVapidKeys();
    expect(b64uDecode(keys.publicKey)).toHaveLength(65);
    const header = await vapidAuth("https://fcm.googleapis.com/fcm/send/abc", keys, "mailto:test@example.com", 1_800_000_000);
    const m = header.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/)!;
    expect(m).toBeTruthy();
    expect(JSON.parse(new TextDecoder().decode(b64uDecode(m[2])))).toMatchObject({ aud: "https://fcm.googleapis.com", sub: "mailto:test@example.com" });
    const pub = await crypto.subtle.importKey("raw", b64uDecode(m[4]) as BufferSource, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, b64uDecode(m[3]) as BufferSource, new TextEncoder().encode(`${m[1]}.${m[2]}`));
    expect(ok).toBe(true);
  });
});
