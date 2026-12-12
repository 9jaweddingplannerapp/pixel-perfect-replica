import { describe, expect, it } from "vitest";
import {
  base64UrlToBytes,
  bytesToBase64Url,
  encryptPushPayload,
  vapidAuthHeader,
  vapidFromEnv,
} from "./web-push";

const encoder = new TextEncoder();

function buf(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function decodeJwtPart(part: string): Record<string, unknown> {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(part))) as Record<string, unknown>;
}

async function deviceKeys() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const p256dh = bytesToBase64Url(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
  const auth = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  return { pair, p256dh, auth };
}

describe("base64url helpers", () => {
  it("round-trips bytes", () => {
    const bytes = crypto.getRandomValues(new Uint8Array(40));
    expect(bytesToBase64Url(base64UrlToBytes(bytesToBase64Url(bytes)))).toBe(bytesToBase64Url(bytes));
  });
});

describe("encryptPushPayload", () => {
  it("writes the aes128gcm header the spec asks for", async () => {
    const { p256dh, auth } = await deviceKeys();
    const { body, publicKey, salt } = await encryptPushPayload("hello", p256dh, auth);
    expect(salt).toHaveLength(16);
    expect(publicKey).toHaveLength(65);
    // header 16 + 4 + 1 + 65 = 86 bytes, then "hello" + the 0x02 delimiter, then a 16-byte tag.
    expect(body.length).toBe(86 + 5 + 1 + 16);
  });

  it("produces different bytes for the same input", async () => {
    const { p256dh, auth } = await deviceKeys();
    const a = await encryptPushPayload("hello", p256dh, auth);
    const b = await encryptPushPayload("hello", p256dh, auth);
    expect(bytesToBase64Url(a.body)).not.toBe(bytesToBase64Url(b.body));
    expect(bytesToBase64Url(a.salt)).not.toBe(bytesToBase64Url(b.salt));
  });

  it("decrypts back to the payload with the device key", async () => {
    const device = await deviceKeys();
    const payload = JSON.stringify({ title: "New message", body: "Ada replied" });
    const { body } = await encryptPushPayload(payload, device.p256dh, device.auth);

    const salt = body.slice(0, 16);
    const idLength = body[20];
    const asPublic = body.slice(21, 21 + idLength);
    const cipher = body.slice(21 + idLength);
    expect(idLength).toBe(65);

    const ephemeralKey = await crypto.subtle.importKey("raw", buf(asPublic), { name: "ECDH", namedCurve: "P-256" }, false, []);
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: ephemeralKey }, device.pair.privateKey, 256));
    const devicePublic = new Uint8Array(await crypto.subtle.exportKey("raw", device.pair.publicKey));

    const sharedKey = await crypto.subtle.importKey("raw", buf(shared), "HKDF", false, ["deriveBits"]);
    const ikm = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt: buf(base64UrlToBytes(device.auth)),
          info: buf(new Uint8Array([...encoder.encode("WebPush: info\0"), ...devicePublic, ...asPublic])),
        },
        sharedKey,
        256,
      ),
    );
    const ikmKey = await crypto.subtle.importKey("raw", buf(ikm), "HKDF", false, ["deriveBits"]);
    const cek = await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt: buf(salt), info: buf(encoder.encode("Content-Encoding: aes128gcm\0")) },
      ikmKey,
      128,
    );
    const nonce = await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt: buf(salt), info: buf(encoder.encode("Content-Encoding: nonce\0")) },
      ikmKey,
      96,
    );
    const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
    const clear = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, aesKey, buf(cipher)));

    expect(new TextDecoder().decode(clear.slice(0, -1))).toBe(payload);
    expect(clear[clear.length - 1]).toBe(2);
  });
});

describe("vapidAuthHeader", () => {
  it("signs a JWT for the endpoint origin", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const rawPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const vapid = {
      publicKey: bytesToBase64Url(rawPublic),
      privateKey: jwk.d as string,
      subject: "mailto:test@example.com",
    };

    const header = await vapidAuthHeader("https://fcm.googleapis.com/push/abc", vapid);
    expect(header.startsWith("vapid t=")).toBe(true);
    expect(header).toContain(`, k=${vapid.publicKey}`);

    const token = header.slice("vapid t=".length).split(",")[0];
    const [jwtHeader, claims, signature] = token.split(".");
    expect(decodeJwtPart(jwtHeader)).toEqual({ typ: "JWT", alg: "ES256" });
    expect(decodeJwtPart(claims).aud).toBe("https://fcm.googleapis.com");
    expect(decodeJwtPart(claims).sub).toBe("mailto:test@example.com");
    expect(base64UrlToBytes(signature).length).toBe(64);
  });

  it("refuses a broken endpoint", async () => {
    await expect(vapidAuthHeader("not a url", { publicKey: "a", privateKey: "b", subject: "mailto:x@y.z" })).rejects.toThrow(
      "Invalid push endpoint",
    );
  });
});

describe("vapidFromEnv", () => {
  it("needs both keys", () => {
    expect(vapidFromEnv({})).toBeNull();
    expect(vapidFromEnv({ VAPID_PUBLIC_KEY: "a" })).toBeNull();
    expect(vapidFromEnv({ VAPID_PUBLIC_KEY: "a", VAPID_PRIVATE_KEY: "b" })?.subject).toBe(
      "mailto:9jaweddingplanner@gmail.com",
    );
  });
});
