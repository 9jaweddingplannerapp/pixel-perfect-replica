import { createFileRoute } from "@tanstack/react-router";
import { PublicPage, PageTitle } from "@/components/page";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About — 9Ja Wedding Planner" },
      { name: "description", content: "Why we built a planning platform for Nigerian weddings." },
      { property: "og:title", content: "About 9Ja Wedding Planner" },
      { property: "og:description", content: "A planning platform and vendor marketplace for Nigerian weddings." },
    ],
  }),
  component: () => (
    <PublicPage>
      <PageTitle eyebrow="About us" title="Built for Nigerian celebrations">
        Introductions, traditional rites, church or court ceremonies, receptions and aso ebi — Nigerian weddings have many moving parts.
      </PageTitle>
      <div className="mx-auto max-w-2xl space-y-5 px-4 text-base leading-relaxed text-muted-foreground">
        <p>9Ja Wedding Planner brings your planning into one place. Each wedding plan keeps its own budget, checklist, guests, team, vendors and bookings, so nothing gets mixed up.</p>
        <p>Our AI assistant uses the details you save to suggest a plan, estimated budget and timeline. Its costs are always estimates — never confirmed quotes.</p>
        <p>Vendors are reviewed before they appear in search, and we only ever show genuine information that vendors provide themselves.</p>
      </div>
    </PublicPage>
  ),
});
