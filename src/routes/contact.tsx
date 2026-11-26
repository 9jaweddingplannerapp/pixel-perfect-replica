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
import {
  HOTLINE_PLACEHOLDER,
  OFFICE,
  OFFICIAL_EMAIL,
  OFFICIAL_EMAIL_HREF,
  SOCIAL_LINKS,
  SUPPORT_HOURS,
  inquiryMailto,
} from "@/lib/contact";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact — 9Ja Wedding Planner" },
      { name: "description", content: "Contact the 9Ja Wedding Planner team in Lagos, Nigeria by email, WhatsApp or the contact form. Support runs Monday to Saturday, 8:00 AM – 6:00 PM WAT." },
      { property: "og:title", content: "Contact 9Ja Wedding Planner" },
      { property: "og:description", content: "Questions about planning or joining as a vendor? Reach us here." },
    ],
  }),
  component: Contact,
});

const TOPICS = ["Planning a wedding", "Vendor application", "Booking or payment issue", "Partnership", "Something else"];

function Contact() {
  const [form, setForm] = useState({ name: "", email: "", topic: TOPICS[0], message: "" });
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
      <PageTitle eyebrow="Contact" title="We'd love to hear from you">
        Real people, Nigerian wedding expertise. Reach the 9Ja Wedding Planner team directly.
      </PageTitle>

      <div className="mx-auto grid max-w-5xl gap-6 px-4 pb-16 md:grid-cols-[1fr_1.2fr]">
        <div className="space-y-3">
          <a href={OFFICIAL_EMAIL_HREF} className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5 shadow-elegant transition hover:border-gold">
            <Mail className="mt-0.5 h-5 w-5 text-gold" />
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Official email</p>
              <p className="font-display text-lg font-semibold break-all">{OFFICIAL_EMAIL}</p>
              <p className="text-xs text-muted-foreground">Replies within one business day.</p>
            </div>
          </a>
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5 shadow-elegant">
            <Phone className="mt-0.5 h-5 w-5 text-gold" />
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Hotline / WhatsApp</p>
              <p className="font-display text-lg font-semibold">{HOTLINE_PLACEHOLDER}</p>
              <p className="text-xs text-muted-foreground">Placeholder number until the support line goes live.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5 shadow-elegant">
            <MapPin className="mt-0.5 h-5 w-5 text-gold" />
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Office</p>
              <p className="font-display text-lg font-semibold">{OFFICE}</p>
              <p className="text-xs text-muted-foreground">Visits by appointment only.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5 shadow-elegant">
            <Clock className="mt-0.5 h-5 w-5 text-gold" />
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Support hours</p>
              <p className="font-display text-lg font-semibold">{SUPPORT_HOURS}</p>
              <p className="text-xs text-muted-foreground">Closed on Sundays and public holidays.</p>
            </div>
          </div>
          <div className="rounded-2xl bg-secondary/60 p-5">
            <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">Follow us</p>
            <div className="flex flex-wrap gap-2">
              {SOCIAL_LINKS.map((s) => (
                <a key={s.label} href={s.href} target="_blank" rel="noreferrer" className="rounded-full border border-border bg-card px-3 py-1 text-xs hover:border-gold">
                  {s.label}
                </a>
              ))}
            </div>
          </div>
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
