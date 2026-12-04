import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Clock, Mail, MapPin, MessageCircle, Send, Phone } from "lucide-react";
import { PublicPage, PageTitle } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { selectClass } from "@/components/vendor-filters";
import { enabledSections, parseCards, sectionOf, useContentPage, usePlatformSettings, type ContentCard } from "@/lib/content";
import { BrandPill } from "@/components/social-brand";
import {
  HOTLINE_PLACEHOLDER,
  OFFICE,
  OFFICIAL_EMAIL,
  OFFICIAL_EMAIL_HREF,
  SUPPORT_HOURS,
  getPlatformSocials,
  inquiryMailto,
} from "@/lib/contact";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact — 9Ja Wedding Planner" },
      { name: "description", content: "Contact the 9Ja Wedding Planner team in Lagos, Nigeria by email or the contact form. Support runs Monday to Saturday, 8:00 AM – 6:00 PM WAT." },
      { property: "og:title", content: "Contact 9Ja Wedding Planner" },
      { property: "og:description", content: "Questions about planning or joining as a vendor? Reach us here." },
    ],
  }),
  component: Contact,
});

const TOPICS = ["Planning a wedding", "Vendor application", "Booking or payment issue", "Partnership", "Something else"];

// Shown until the seeded page loads, and if the page is ever emptied.
const FALLBACK_INTRO = {
  eyebrow: "Contact",
  heading: "We'd love to hear from you",
  body: "Real people, Nigerian wedding expertise. Reach the 9Ja Wedding Planner team directly.",
};

const FALLBACK_CHANNELS: ContentCard[] = [
  { title: "Official email", text: OFFICIAL_EMAIL, label: "Replies within one business day.", href: OFFICIAL_EMAIL_HREF },
  { title: "Support hotline", text: HOTLINE_PLACEHOLDER, label: "Placeholder number until the support line goes live.", href: null },
  { title: "Office", text: OFFICE, label: "Visits by appointment only.", href: null },
  { title: "Support hours", text: SUPPORT_HOURS, label: "Closed on Sundays and public holidays.", href: null },
];

const CHANNEL_ICONS = [Mail, Phone, MapPin, Clock];

function Channel({ channel, index }: { channel: ContentCard; index: number }) {
  const Icon = CHANNEL_ICONS[index % CHANNEL_ICONS.length];
  const className = `flex items-start gap-3 rounded-2xl border border-border bg-card p-5 shadow-elegant${
    channel.href ? " transition hover:border-gold" : ""
  }`;
  const body = (
    <>
      <Icon className="mt-0.5 h-5 w-5 text-gold" />
      <div>
        <p className="text-xs uppercase tracking-wider text-muted-foreground">{channel.title}</p>
        <p className="font-display text-lg font-semibold break-all">{channel.text}</p>
        {channel.label && <p className="text-xs text-muted-foreground">{channel.label}</p>}
      </div>
    </>
  );

  return channel.href ? (
    <a href={channel.href} className={className}>{body}</a>
  ) : (
    <div className={className}>{body}</div>
  );
}

function Contact() {
  const [form, setForm] = useState({ name: "", email: "", topic: TOPICS[0], message: "" });
  const { data } = useContentPage("contact");
  const sections = enabledSections(data?.sections ?? []);
  const intro = sectionOf(sections, "intro") ?? sectionOf(sections, "hero");
  const channelsSection =
    sectionOf(sections, "channels") ?? sections.find((section) => section.kind === "cards" || section.kind === "features");
  const parsed = parseCards(channelsSection?.body);
  const channels = parsed.length > 0 ? parsed : FALLBACK_CHANNELS;
  const settings = usePlatformSettings();
  const socials = getPlatformSocials(settings.data?.values);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [key]: e.target.value });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || form.message.trim().length < 10) {
      return toast.error("Add your name, email and a message of at least 10 characters.");
    }
    window.location.href = inquiryMailto(form);
    toast.success(`Opening your email app addressed to ${OFFICIAL_EMAIL}.`);
  }

  return (
    <PublicPage>
      <PageTitle eyebrow={intro?.eyebrow || FALLBACK_INTRO.eyebrow} title={intro?.heading || FALLBACK_INTRO.heading}>
        {intro?.body || FALLBACK_INTRO.body}
      </PageTitle>

      <div className="mx-auto grid max-w-5xl gap-6 px-4 pb-16 md:grid-cols-[1fr_1.2fr]">
        <div className="space-y-3">
          {channels.map((channel, index) => (
            <Channel key={`${channel.title}-${index}`} channel={channel} index={index} />
          ))}
          {socials.length > 0 && (
            <div className="rounded-2xl bg-secondary/60 p-5">
              <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">Follow our journey</p>
              <div className="flex flex-wrap gap-2">
                {socials.map((s) => (
                  <BrandPill key={s.network} network={s.network} label={s.label} href={s.url} />
                ))}
              </div>
            </div>
          )}
        </div>

        <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-elegant">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-gold" />
            <h2 className="text-2xl font-semibold">Send us a message</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Your name</Label>
              <Input value={form.name} onChange={set("name")} required />
            </div>
            <div>
              <Label>Your email</Label>
              <Input type="email" value={form.email} onChange={set("email")} required />
            </div>
          </div>
          <div>
            <Label>Topic</Label>
            <select className={selectClass} value={form.topic} onChange={set("topic")}>
              {TOPICS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>Message</Label>
            <Textarea rows={7} value={form.message} onChange={set("message")} required placeholder="Tell us what you need help with…" />
          </div>
          <Button type="submit" className="w-full">
            <Send className="h-4 w-4" /> Send to {OFFICIAL_EMAIL}
          </Button>
          <p className="text-xs text-muted-foreground">
            The form opens your email app with the message ready to send to our official inbox, so nothing is lost if you are offline.
          </p>
        </form>
      </div>
    </PublicPage>
  );
}
