import { createFileRoute } from "@tanstack/react-router";
import { PublicPage, PageTitle } from "@/components/page";
import { Button } from "@/components/ui/button";
import { enabledSections, parseCards, sectionOf, useContentPage, type ContentCard } from "@/lib/content";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How It Works — 9Ja Wedding Planner" },
      { name: "description", content: "Create a wedding plan, get AI guidance, manage your budget and book vendors." },
      { property: "og:title", content: "How 9Ja Wedding Planner works" },
      { property: "og:description", content: "Four simple steps from engagement to the big day." },
    ],
  }),
  component: HowItWorks,
});

// Shown until the seeded page loads, and if the page is ever emptied.
const FALLBACK_INTRO = { eyebrow: "How it works", heading: "From engagement to 'I do'" };

const FALLBACK_STEPS: ContentCard[] = [
  { title: "Create your account", text: "Register as a client with your email. Confirm it and you're in.", label: null, href: null },
  { title: "Start a wedding plan", text: "Add couple names, hashtag, date, location, guest count and budget. You can run more than one plan.", label: null, href: null },
  { title: "Plan with AI", text: "Get an estimated budget, vendor list, timeline and checklist tailored to traditional, white or combined weddings.", label: null, href: null },
  { title: "Track & book", text: "Track every naira, manage guests and your team, save vendors and send booking requests.", label: null, href: null },
];

const FALLBACK_CTA = { label: "PLAN MY WEDDING", href: "/register/couple" };

function HowItWorks() {
  const { data } = useContentPage("how-it-works");
  const sections = enabledSections(data?.sections ?? []);
  const intro = sectionOf(sections, "intro") ?? sectionOf(sections, "hero");
  const stepsSection =
    sectionOf(sections, "steps") ?? sections.find((section) => section.kind === "features" || section.kind === "cards");
  const ctaSection = sectionOf(sections, "cta") ?? sections.find((section) => section.kind === "cta");

  const cards = parseCards(stepsSection?.body);
  const steps = cards.length > 0 ? cards : FALLBACK_STEPS;
  const cta = {
    label: ctaSection?.cta_label || FALLBACK_CTA.label,
    href: ctaSection?.cta_href || FALLBACK_CTA.href,
  };

  return (
    <PublicPage>
      <PageTitle eyebrow={intro?.eyebrow || FALLBACK_INTRO.eyebrow} title={intro?.heading || FALLBACK_INTRO.heading}>
        {intro?.body}
      </PageTitle>
      <ol className="mx-auto grid max-w-4xl gap-5 px-4 md:grid-cols-2">
        {steps.map((step, index) => (
          <li key={step.title} className="rounded-2xl border border-border bg-card p-6">
            <span className="font-display text-4xl text-gold">0{index + 1}</span>
            <h3 className="mt-2 text-2xl font-semibold">{step.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
          </li>
        ))}
      </ol>
      <div className="mt-10 text-center">
        <Button asChild size="lg"><a href={cta.href}>{cta.label}</a></Button>
      </div>
    </PublicPage>
  );
}
