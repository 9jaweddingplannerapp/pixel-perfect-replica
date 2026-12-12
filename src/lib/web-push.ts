/**
 * Web Push sender: VAPID signing (RFC 8292) and `aes128gcm` payload encryption (RFC 8291),
 * written against the standard Web Crypto API so the deployment needs no extra package.
 *
 * The keys come from the environment, never the client:
 *   VAPID_PUBLIC_KEY   base64url, 65-byte uncompressed P-256 point
 *   VAPID_PRIVATE_KEY  base64url, 32-byte P-256 scalar
 *   VAPID_SUBJECT      `mailto:` address the push service can contact
 *
 * `encryptPushPayload` accepts an ephemeral keypair so a test can decrypt what it produced.
 */

const encoder = new TextEncoder();

export type PushKeys = { endpoint: string; p256dh: string; auth: string };
export type VapidConfig = { publicKey: string; privateKey: string; subject: string };

export function base64UrlToBytes(value: string): Uint8Array {
  const normalised = value.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  const padded = normalised + "=".repeat((4 - (normalised.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function asBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** VAPID keys are read once per call so a restart picks up a new key pair. */
export function vapidFromEnv(env: Record<string, string | undefined> = process.env): VapidConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  return {
    publicKey,
    privateKey,
    subject: env.VAPID_SUBJECT?.trim() || "mailto:9jaweddingplanner@gmail.com",
  };
}

/**
 * Encrypt one payload for one device. The returned `publicKey` and `salt` are the header the
 * push service needs; the test uses them to decrypt.
 */
export async function encryptPushPayload(
  payload: string,
  p256dh: string,
  auth: string,
  ephemeral?: CryptoKeyPair,
): Promise<{ body: Uint8Array; publicKey: Uint8Array; salt: Uint8Array }> {
  const uaPublic = base64UrlToBytes(p256dh);
  const authSecret = base64UrlToBytes(auth);
  const pair =
    ephemeral ??
    (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]));

  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", asBuffer(uaPublic), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, pair.privateKey, 256));

  const salt = crypto.getRandomValues(new Uint8Array(16));

  // RFC 8291: IKM = HKDF(auth_secret, ecdh_secret, "WebPush: info\0" || ua_public || as_public).
  const sharedKey = await crypto.subtle.importKey("raw", asBuffer(shared), "HKDF", false, ["deriveBits"]);
  const ikm = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: asBuffer(authSecret),
        info: asBuffer(concat(encoder.encode("WebPush: info\0"), uaPublic, asPublic)),
      },
      sharedKey,
      256,
    ),
  );

  const ikmKey = await crypto.subtle.importKey("raw", asBuffer(ikm), "HKDF", false, ["deriveBits"]);
  const cek = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: asBuffer(salt), info: asBuffer(encoder.encode("Content-Encoding: aes128gcm\0")) },
    ikmKey,
    128,
  );
  const nonce = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: asBuffer(salt), info: asBuffer(encoder.encode("Content-Encoding: nonce\0")) },
    ikmKey,
    96,
  );

  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const plaintext = concat(encoder.encode(payload), new Uint8Array([2]));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, asBuffer(plaintext)),
  );

  // aes128gcm header: salt(16) | record size(4, big endian) | id length(1) | key id(65).
  const header = concat(salt, new Uint8Array([0, 0, 0x10, 0]), new Uint8Array([asPublic.length]), asPublic);
  return { body: concat(header, cipher), publicKey: asPublic, salt };
}

/** The `Authorization` header the push service expects for a VAPID-signed request. */
export async function vapidAuthHeader(endpoint: string, vapid: VapidConfig, now: number = Date.now()): Promise<string> {
  let audience: string;
  try {
    audience = new URL(endpoint).origin;
  } catch {
    throw new Error("Invalid push endpoint");
  }
  const header = bytesToBase64Url(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = bytesToBase64Url(
    encoder.encode(JSON.stringify({ aud: audience, exp: Math.floor(now / 1000) + 12 * 3600, sub: vapid.subject })),
  );
  const signingInput = `${header}.${claims}`;
  const publicKey = base64UrlToBytes(vapid.publicKey);
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: bytesToBase64Url(publicKey.slice(1, 33)),
    y: bytesToBase64Url(publicKey.slice(33, 65)),
    d: vapid.privateKey,
  };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, asBuffer(encoder.encode(signingInput))),
  );
  return `vapid t=${signingInput}.${bytesToBase64Url(signature)}, k=${vapid.publicKey}`;
}

/** Send one notification to one device. Returns the HTTP status; throws only on a network error. */
export async function sendWebPush(
  keys: PushKeys,
  payload: Record<string, unknown>,
  vapid: VapidConfig,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: boolean; status: number; message: string }> {
  if (keys.endpoint !== `https://${keys.endpoint.replace(/^https:\/\//, "")}`) {
    return { ok: false, status: 0, message: "Push endpoints must use https" };
  }
  const { body } = await encryptPushPayload(JSON.stringify(payload), keys.p256dh, keys.auth);
  const authorization = await vapidAuthHeader(keys.endpoint, vapid);

  const response = await fetcher(keys.endpoint, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "normal",
    },
    body: body as unknown as BodyInit,
  });

  if (response.ok) return { ok: true, status: response.status, message: "" };
  const text = await response.text().catch(() => "");
  return { ok: false, status: response.status, message: text.slice(0, 200) || `Push service refused (${response.status})` };
}
