import { createFileRoute } from "@tanstack/react-router";
import { Wallet, Users, Sparkles, CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicPage } from "@/components/page";
import { contentMeta, contentPageQuery, enabledSections, parseCards, sectionOf, useContentPage, type ContentCard, type ContentSection } from "@/lib/content";
import hero from "@/assets/hero-couple.jpg";

const FALLBACK_META = {
  title: "9Ja Wedding Planner — Plan Your Nigerian Wedding Smarter",
  description: "Plan your wedding, manage your budget, discover the right vendors, and organize your big day from one intelligent platform.",
};

export const Route = createFileRoute("/")({
  // Primes the query the page component reads, so the head gets the seeded hero copy.
  loader: ({ context }) => context.queryClient.ensureQueryData(contentPageQuery("home")).catch(() => null),
  head: ({ loaderData }) => {
    const meta = loaderData ? contentMeta(loaderData.page, loaderData.sections, FALLBACK_META.description) : FALLBACK_META;
    return {
      meta: [
        { title: meta.title },
        { name: "description", content: meta.description },
        { property: "og:title", content: meta.title },
        { property: "og:description", content: meta.description },
      ],
    };
  },
  component: Home,
});

const ICONS = [Sparkles, Wallet, Users, CalendarCheck];

// Used until the seeded content page loads, or if it is ever emptied.
const FALLBACK_HERO = {
  eyebrow: "Traditional · White · Both",
  heading: "Plan Your Nigerian Wedding Smarter.",
  body: "Plan your wedding, manage your budget, discover the right vendors, and organize your big day from one intelligent platform.",
  cta_label: "Plan My Wedding",
  cta_href: "/register/couple",
};

const FALLBACK_FEATURES: ContentCard[] = [
  { title: "AI wedding plan", text: "Get a planning overview, estimated budget, timeline and checklist built from your own details.", label: null, href: null },
  { title: "Budget tracker", text: "Track estimates, actual costs, payments and balances in naira.", label: null, href: null },
  { title: "Find vendors", text: "Search approved caterers, MCs, makeup artists, event planners and more by city and state.", label: null, href: null },
  { title: "Stay organised", text: "Checklist, guest list, wedding team and booking requests — one plan at a time.", label: null, href: null },
];

// Two paths only: couples plan, vendors and planners sell. Planners register as vendors and
// pick `Event Planner` as their category, so they share one journey.
const FALLBACK_JOIN: ContentCard[] = [
  { title: "For couples", text: "Create a wedding plan, get AI guidance, track spending and request bookings from vendors.", label: "Plan my wedding", href: "/register/couple" },
  { title: "For vendors & planners", text: "Showcase your services to couples across Nigeria, manage booking requests, and run whole weddings for clients.", label: "List your business", href: "/register/vendor" },
];

function Hero({ eyebrow, heading, body, cta }: { eyebrow: string; heading: string; body: string; cta: { label: string; href: string } }) {
  // The last "Smarter" keeps the gold accent whatever the admin writes before it.
  const accent = heading.match(/\sSmarter\.?$/i);
  const head = accent ? heading.slice(0, accent.index) : heading;
  return (
    <section className="relative overflow-hidden bg-gradient-emerald text-primary-foreground">
      <div className="pattern-adire absolute inset-0 opacity-40" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 md:grid-cols-2 md:py-24">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{eyebrow}</p>
          <h1 className="mt-4 text-5xl font-semibold leading-[1.05] md:text-6xl">
            {head}
            {accent && <span className="text-gold">{accent[0]}</span>}
          </h1>
          <p className="mt-5 max-w-md text-base opacity-85">{body}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button asChild variant="gold" size="lg"><a href={cta.href}>{cta.label}</a></Button>
            {/* `outline` paints a solid light background, which made white-on-white text over the
                emerald hero. `ivory` is translucent; the border and text stay legible. */}
            <Button
              asChild
              variant="ivory"
              size="lg"
              className="border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
            >
              <a href="/register/vendor">Join as a Vendor</a>
            </Button>
          </div>
        </div>
        <div className="relative">
          <div className="absolute -inset-3 rounded-[2rem] border border-gold/40" />
          <img src={hero} alt="Nigerian couple in emerald and gold traditional attire" width={1280} height={1536} className="relative aspect-[4/5] w-full rounded-[1.6rem] object-cover shadow-elegant" />
        </div>
      </div>
    </section>
  );
}

function FeatureGrid({ heading, cards }: { heading: string; cards: ContentCard[] }) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16">
      <h2 className="text-center text-4xl font-semibold">{heading}</h2>
      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card, index) => {
          const Icon = ICONS[index % ICONS.length];
          return (
            <div key={card.title} className="rounded-2xl border border-border bg-card p-6 shadow-elegant">
              <Icon className="h-6 w-6 text-gold" />
              <h3 className="mt-4 text-2xl font-semibold">{card.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{card.text}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function JoinGrid({ heading, cards }: { heading: string; cards: ContentCard[] }) {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16">
      <h2 className="text-center text-3xl font-semibold">{heading}</h2>
      <p className="mt-2 text-center text-sm text-muted-foreground">One account, and you can add another workspace later.</p>
      <div className={`mt-8 grid gap-5 ${cards.length > 2 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {cards.map((card, index) => {
          const last = index === cards.length - 1;
          const tone = last
            ? "rounded-2xl bg-gradient-emerald p-8 text-primary-foreground"
            : index === 1
              ? "rounded-2xl border border-gold/40 p-8"
              : "rounded-2xl bg-secondary p-8";
          return (
            <div key={card.title} className={tone}>
              <h3 className="text-3xl font-semibold">{card.title}</h3>
              <p className={`mt-2 ${last ? "opacity-85" : "text-muted-foreground"}`}>{card.text}</p>
              {card.label && card.href && (
                <Button asChild className="mt-6" variant={last ? "gold" : index === 1 ? "outline" : "default"}>
                  <a href={card.href}>{card.label}</a>
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SectionBlock({ section }: { section: ContentSection }) {
  if (section.kind === "features" || section.kind === "cards") {
    const cards = parseCards(section.body);
    if (!cards.length) return null;
    const Grid = section.kind === "features" ? FeatureGrid : JoinGrid;
    return <Grid heading={section.heading ?? ""} cards={cards} />;
  }

  if (section.kind === "cta") {
    return (
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="rounded-3xl bg-gradient-emerald p-8 text-primary-foreground md:p-12">
          {section.eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{section.eyebrow}</p>}
          <h2 className="mt-2 text-3xl font-semibold md:text-4xl">{section.heading}</h2>
          {section.body && <p className="mt-3 max-w-2xl text-sm opacity-85">{section.body}</p>}
          {section.cta_label && section.cta_href && (
            <Button asChild variant="gold" className="mt-6"><a href={section.cta_href}>{section.cta_label}</a></Button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      {section.eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">{section.eyebrow}</p>}
      {section.heading && <h2 className="mt-2 text-3xl font-semibold">{section.heading}</h2>}
      {section.body && <p className="mt-3 whitespace-pre-line text-muted-foreground">{section.body}</p>}
    </section>
  );
}

function Home() {
  const { data } = useContentPage("home");
  const loaderData = Route.useLoaderData();
  // Use the route's serialized loader result during hydration. The browser query cache is
  // separate from the server cache, so it may initially contain only the fallback state.
  const content = data ?? loaderData;
  const sections = enabledSections(content?.sections ?? []);
  const heroSection = sectionOf(sections, "hero");
  const rest = sections.filter((section) => section.key !== "hero");

  const heroCopy = {
    eyebrow: heroSection?.eyebrow || FALLBACK_HERO.eyebrow,
    heading: heroSection?.heading || FALLBACK_HERO.heading,
    body: heroSection?.body || FALLBACK_HERO.body,
    cta: {
      label: heroSection?.cta_label || FALLBACK_HERO.cta_label,
      href: heroSection?.cta_href || FALLBACK_HERO.cta_href,
    },
  };

  return (
    <PublicPage>
      <Hero {...heroCopy} />
      {rest.length > 0 ? (
        rest.map((section) => <SectionBlock key={section.id} section={section} />)
      ) : (
        <>
          <FeatureGrid heading="Everything for the big day" cards={FALLBACK_FEATURES} />
          <JoinGrid heading="Three ways to join" cards={FALLBACK_JOIN} />
        </>
      )}
    </PublicPage>
  );
}
