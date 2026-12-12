/**
 * Browser half of installable push: register the service worker, ask for permission, save the
 * subscription for this device, and forget it again.
 *
 * The public VAPID key is the only key the browser gets (`VITE_VAPID_PUBLIC_KEY`). Without it
 * the switch says push is not configured and the in-app notification centre keeps working.
 */

import { supabase } from "@/integrations/supabase/client";

export const PUSH_ENABLED_KEY = "9ja:push-enabled";

export function urlBase64ToUint8Array(value: string): Uint8Array {
  const normalised = value.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  const padded = normalised + "=".repeat((4 - (normalised.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export function publicVapidKey(): string {
  return (import.meta.env["VITE_VAPID_PUBLIC_KEY"] as string | undefined)?.trim() ?? "";
}

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
}

export function pushConfigured(): boolean {
  return pushSupported() && publicVapidKey().length > 0;
}

/** The JSON the database stores for one device. */
export function subscriptionPayload(sub: PushSubscription): {
  endpoint: string;
  p256dh: string;
  auth: string;
} | null {
  const json = sub.toJSON();
  const p256dh = json.keys?.["p256dh"];
  const auth = json.keys?.["auth"];
  if (!json.endpoint || !p256dh || !auth) return null;
  return { endpoint: json.endpoint, p256dh, auth };
}

async function registerWorker(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/sw.js");
  return existing ?? (await navigator.serviceWorker.register("/sw.js"));
}

/** Ask the browser, register the worker and save this device. */
export async function enablePush(): Promise<{ ok: boolean; message: string }> {
  if (!pushConfigured()) {
    return { ok: false, message: "Phone alerts are not configured on this deployment yet." };
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { ok: false, message: "The browser did not allow notifications. You can change that in its settings." };
  }

  const registration = await registerWorker();
  const existing = await registration.pushManager.getSubscription();
  const sub =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicVapidKey()) as unknown as BufferSource,
    }));

  const payload = subscriptionPayload(sub);
  if (!payload) return { ok: false, message: "This browser returned an incomplete subscription." };

  const { data: me } = await supabase.auth.getUser();
  if (!me.user) return { ok: false, message: "Sign in again to turn on phone alerts." };

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: me.user.id,
      endpoint: payload.endpoint,
      p256dh: payload.p256dh,
      auth: payload.auth,
      user_agent: navigator.userAgent.slice(0, 300),
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" },
  );
  if (error) return { ok: false, message: error.message };

  window.localStorage.setItem(PUSH_ENABLED_KEY, "1");
  return { ok: true, message: "Phone alerts are on for this device." };
}

/** Stop alerts on this device and drop the saved subscription. */
export async function disablePush(): Promise<{ ok: boolean; message: string }> {
  window.localStorage.removeItem(PUSH_ENABLED_KEY);
  if (!pushSupported()) return { ok: true, message: "Phone alerts are off for this device." };

  const registration = await navigator.serviceWorker.getRegistration("/sw.js");
  const sub = await registration?.pushManager.getSubscription();
  if (sub) {
    await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe().catch(() => {});
  }
  return { ok: true, message: "Phone alerts are off for this device." };
}

export async function pushEnabledHere(): Promise<boolean> {
  if (!pushSupported()) return false;
  if (window.localStorage.getItem(PUSH_ENABLED_KEY) !== "1") return false;
  const registration = await navigator.serviceWorker.getRegistration("/sw.js");
  return !!(await registration?.pushManager.getSubscription());
}
