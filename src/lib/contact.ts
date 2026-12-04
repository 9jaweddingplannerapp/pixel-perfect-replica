// Official contact details. The support number is a placeholder until the line is provisioned.
// The platform does not publish WhatsApp numbers: couple-vendor conversations belong in the
// in-app booking chat, where the booking, payment and message history stay together.
export const OFFICIAL_EMAIL = "9jaweddingplanner@Gmail.com";
export const OFFICIAL_EMAIL_HREF = `mailto:${OFFICIAL_EMAIL}`;
export const SUPPORT_HOURS = "Monday – Saturday, 8:00 AM – 6:00 PM WAT";
export const HOTLINE_PLACEHOLDER = "+234 800 000 0000 (support line — coming soon)";
export const OFFICE = "Lagos, Nigeria";

export const SOCIAL_LINKS = [
  { label: "Instagram", href: "https://instagram.com/9jaweddingplanner" },
  { label: "TikTok", href: "https://tiktok.com/@9jaweddingplanner" },
  { label: "Facebook", href: "https://facebook.com/9jaweddingplanner" },
] as const;

/**
 * The platform's own social profiles, stored one key per network in `platform_settings`
 * (migration `0031`) under `group_name = 'Social'` and edited at `/admin/content`.
 *
 * `social.<network>` holds the URL, `social.<network>.enabled` hides a channel without losing
 * the URL an admin typed. A blank URL is deliberately omitted rather than replaced with a
 * fallback — the built-in defaults only stand in while the settings are still loading.
 */
export const SOCIAL_NETWORKS = [
  { network: "eloity", label: "Eloity", hint: "https://eloity.com/yourbrand", fallback: "https://eloity.com/9jaweddingplanner" },
  { network: "instagram", label: "Instagram", hint: "https://instagram.com/yourbrand", fallback: "https://instagram.com/9jaweddingplanner" },
  { network: "tiktok", label: "TikTok", hint: "https://tiktok.com/@yourbrand", fallback: "https://tiktok.com/@9jaweddingplanner" },
  { network: "facebook", label: "Facebook", hint: "https://facebook.com/yourbrand", fallback: "https://facebook.com/9jaweddingplanner" },
  { network: "x", label: "X / Twitter", hint: "https://x.com/yourbrand", fallback: "" },
  { network: "youtube", label: "YouTube", hint: "https://youtube.com/@yourbrand", fallback: "" },
] as const;

export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number]["network"];

export interface PlatformSocial {
  network: SocialNetwork;
  label: string;
  url: string;
  enabled: boolean;
}

export function socialSettingKey(network: string): string {
  return `social.${network}`;
}

export function socialEnabledKey(network: string): string {
  return `social.${network}.enabled`;
}

/** A full http(s) URL, with a bare domain accepted; anything else is rejected. */
export function normaliseSocialUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

/**
 * The channels the site should render. `values` is the key→value map from
 * `usePlatformSettings()`; `undefined` means the settings have not loaded yet, which is when
 * the built-in fallbacks keep the header and footer from jumping.
 */
export function getPlatformSocials(
  values: Record<string, unknown> | undefined,
  options: { fallback?: boolean } = {},
): PlatformSocial[] {
  const loaded = values !== undefined;
  const socials: PlatformSocial[] = [];
  for (const meta of SOCIAL_NETWORKS) {
    const enabled = values?.[socialEnabledKey(meta.network)] !== false;
    if (!enabled) continue;
    const url = normaliseSocialUrl(values?.[socialSettingKey(meta.network)]);
    if (url) {
      socials.push({ network: meta.network, label: meta.label, url, enabled: true });
      continue;
    }
    if (!loaded && (options.fallback ?? true) && meta.fallback) {
      socials.push({ network: meta.network, label: meta.label, url: meta.fallback, enabled: true });
    }
  }
  return socials;
}

export type InquiryDraft = { name: string; email: string; topic: string; message: string };

// The contact form hands the message to the couple's own email app addressed to the official inbox.
export function inquiryMailto({ name, email, topic, message }: InquiryDraft): string {
  const subject = `[9Ja Wedding Planner] ${topic || "General enquiry"} — ${name || "Website visitor"}`;
  const body = [
    `Name: ${name}`,
    `Reply-to: ${email}`,
    `Topic: ${topic}`,
    "",
    message,
    "",
    "Sent from the 9Ja Wedding Planner contact form.",
  ].join("\n");
  return `mailto:${OFFICIAL_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
