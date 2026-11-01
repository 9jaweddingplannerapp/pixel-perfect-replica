import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage, PageTitle } from "@/components/page";
import { Button } from "@/components/ui/button";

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

const steps = [
  ["Create your account", "Register as a client with your email. Confirm it and you're in."],
  ["Start a wedding plan", "Add couple names, hashtag, date, location, guest count and budget. You can run more than one plan."],
  ["Plan with AI", "Get an estimated budget, vendor list, timeline and checklist tailored to traditional, white or combined weddings."],
  ["Track & book", "Track every naira, manage guests and your team, save vendors and send booking requests."],
];

function HowItWorks() {
  return (
    <PublicPage>
      <PageTitle eyebrow="How it works" title="From engagement to 'I do'" />
      <ol className="mx-auto grid max-w-4xl gap-5 px-4 md:grid-cols-2">
        {steps.map(([t, d], i) => (
          <li key={t} className="rounded-2xl border border-border bg-card p-6">
            <span className="font-display text-4xl text-gold">0{i + 1}</span>
            <h3 className="mt-2 text-2xl font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{d}</p>
          </li>
        ))}
      </ol>
      <div className="mt-10 text-center">
        <Button asChild size="lg"><Link to="/register/client">PLAN MY WEDDING</Link></Button>
      </div>
    </PublicPage>
  );
}
