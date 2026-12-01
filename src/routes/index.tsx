import { createFileRoute, Link } from "@tanstack/react-router";
import { Wallet, Users, Sparkles, CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicPage } from "@/components/page";
import hero from "@/assets/hero-couple.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "9Ja Wedding Planner — Plan Your Nigerian Wedding Smarter" },
      { name: "description", content: "Plan your wedding, manage your budget, discover the right vendors, and organize your big day from one intelligent platform." },
      { property: "og:title", content: "9Ja Wedding Planner — Plan Your Nigerian Wedding Smarter" },
      { property: "og:description", content: "Budget, vendors, guests and AI planning for traditional and white weddings in Nigeria." },
    ],
  }),
  component: Home,
});

const features = [
  { icon: Sparkles, title: "AI wedding plan", text: "Get a planning overview, estimated budget, timeline and checklist built from your own details." },
  { icon: Wallet, title: "Budget tracker", text: "Track estimates, actual costs, payments and balances in naira." },
  { icon: Users, title: "Find vendors", text: "Search approved caterers, MCs, makeup artists, event planners and more by city and state." },
  { icon: CalendarCheck, title: "Stay organised", text: "Checklist, guest list, wedding team and booking requests — one plan at a time." },
];

function Home() {
  return (
    <PublicPage>
      <section className="relative overflow-hidden bg-gradient-emerald text-primary-foreground">
        <div className="pattern-adire absolute inset-0 opacity-40" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 md:grid-cols-2 md:py-24">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Traditional · White · Both</p>
            <h1 className="mt-4 text-5xl font-semibold leading-[1.05] md:text-6xl">
              Plan Your Nigerian Wedding <span className="text-gold">Smarter.</span>
            </h1>
            <p className="mt-5 max-w-md text-base opacity-85">
              Plan your wedding, manage your budget, discover the right vendors, and organize your big day from one intelligent platform.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button asChild variant="gold" size="lg"><Link to="/register/couple">PLAN MY WEDDING</Link></Button>
              <Button asChild variant="ivory" size="lg"><Link to="/register/planner">JOIN AS AN EVENT PLANNER</Link></Button>
              <Button asChild variant="outline" size="lg" className="border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/10">
                <Link to="/register/vendor">LIST MY BUSINESS</Link>
              </Button>
            </div>
          </div>
          <div className="relative">
            <div className="absolute -inset-3 rounded-[2rem] border border-gold/40" />
            <img src={hero} alt="Nigerian couple in emerald and gold traditional attire" width={1280} height={1536} className="relative aspect-[4/5] w-full rounded-[1.6rem] object-cover shadow-elegant" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-center text-4xl font-semibold">Everything for the big day</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.title} className="rounded-2xl border border-border bg-card p-6 shadow-elegant">
              <f.icon className="h-6 w-6 text-gold" />
              <h3 className="mt-4 text-2xl font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <h2 className="text-center text-3xl font-semibold">Three ways to join</h2>
        <p className="mt-2 text-center text-sm text-muted-foreground">One account, and you can add another workspace later.</p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl bg-secondary p-8">
            <h3 className="text-3xl font-semibold">For couples</h3>
            <p className="mt-2 text-muted-foreground">Create a wedding plan, get AI guidance, track spending and request bookings from vendors.</p>
            <Button asChild className="mt-6"><Link to="/register/couple">Plan my wedding</Link></Button>
          </div>
          <div className="rounded-2xl border border-gold/40 p-8">
            <h3 className="text-3xl font-semibold">For event planners</h3>
            <p className="mt-2 text-muted-foreground">Run whole weddings for clients with multi-client plans, budgets and handover codes.</p>
            <Button asChild variant="outline" className="mt-6"><Link to="/register/planner">Join as an event planner</Link></Button>
          </div>
          <div className="rounded-2xl bg-gradient-emerald p-8 text-primary-foreground">
            <h3 className="text-3xl font-semibold">For vendors</h3>
            <p className="mt-2 opacity-85">Showcase your services to couples planning across Nigeria and manage booking requests.</p>
            <Button asChild variant="gold" className="mt-6"><Link to="/register/vendor">List my business</Link></Button>
          </div>
        </div>
      </section>
    </PublicPage>
  );
}
