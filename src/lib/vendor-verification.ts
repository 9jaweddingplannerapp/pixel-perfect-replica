export const AUTO_APPROVAL_SECONDS = 40;

const KNOWN_SOCIAL_HOSTS = [
  /^(www\.)?instagram\.com$/i,
  /^(www\.)?tiktok\.com$/i,
  /^(www\.)?facebook\.com$/i,
  /^(www\.)?eloity\.com$/i,
];

// Accepts instagram.com/*, tiktok.com/*, facebook.com/*, eloity.com/* or any valid domain URL.
export function normalizeSocialLink(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function isKnownSocialHost(raw: string): boolean {
  const normalized = normalizeSocialLink(raw);
  if (!normalized) return false;
  const { hostname } = new URL(normalized);
  return KNOWN_SOCIAL_HOSTS.some((re) => re.test(hostname));
}

export function splitSocialLinks(input: string): string[] {
  return input.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
}

export function validateSocialLinks(input: string): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const raw of splitSocialLinks(input)) {
    const normalized = normalizeSocialLink(raw);
    if (normalized) valid.push(normalized);
    else invalid.push(raw);
  }
  return { valid, invalid };
}

// A profile enters the pipeline when at least one link is a social profile or a website.
export function hasVerifiableSocial(links: string[]): boolean {
  return links.some((link) => normalizeSocialLink(link) !== null);
}

export function autoApprovalDeadline(from: number = Date.now()): string {
  return new Date(from + AUTO_APPROVAL_SECONDS * 1000).toISOString();
}

export function secondsUntil(iso: string | null | undefined, now: number = Date.now()): number {
  if (!iso) return 0;
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return 0;
  return Math.max(0, Math.ceil((target - now) / 1000));
}

export function countdownProgress(remaining: number, total = AUTO_APPROVAL_SECONDS): number {
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - remaining / total));
}
