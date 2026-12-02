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
