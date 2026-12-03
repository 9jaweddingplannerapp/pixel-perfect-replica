import { createFileRoute } from "@tanstack/react-router";
import { PublicPage, PageTitle } from "@/components/page";
import { describeBody, enabledSections, sectionOf, useContentPage } from "@/lib/content";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About — 9Ja Wedding Planner" },
      { name: "description", content: "Why we built a planning platform for Nigerian weddings." },
      { property: "og:title", content: "About 9Ja Wedding Planner" },
      { property: "og:description", content: "A planning platform and vendor marketplace for Nigerian weddings." },
    ],
  }),
  component: About,
});

// Shown until the seeded page loads, and if the page is ever emptied.
const FALLBACK = {
  eyebrow: "About us",
  heading: "Built for Nigerian celebrations",
  intro:
    "Introductions, traditional rites, church or court ceremonies, receptions and aso ebi — Nigerian weddings have many moving parts.",
  paragraphs: [
    "9Ja Wedding Planner brings your planning into one place. Each wedding plan keeps its own budget, checklist, guests, team, vendors and bookings, so nothing gets mixed up.",
    "Our AI assistant uses the details you save to suggest a plan, estimated budget and timeline. Its costs are always estimates — never confirmed quotes.",
    "Vendors are reviewed before they appear in search, and we only ever show genuine information that vendors provide themselves.",
  ],
};

function About() {
  const { data } = useContentPage("about");
  const sections = enabledSections(data?.sections ?? []);
  const intro = sectionOf(sections, "intro") ?? sectionOf(sections, "hero");
  const rest = sections.filter((section) => section.id !== intro?.id);

  return (
    <PublicPage>
      <PageTitle eyebrow={intro?.eyebrow || FALLBACK.eyebrow} title={intro?.heading || FALLBACK.heading}>
        {intro?.body || FALLBACK.intro}
      </PageTitle>
      <div className="mx-auto max-w-2xl space-y-5 px-4 text-base leading-relaxed text-muted-foreground">
        {rest.length === 0
          ? FALLBACK.paragraphs.map((text) => <p key={text}>{text}</p>)
          : rest.map((section) => (
              <section key={section.id} className="space-y-3">
                {section.heading && <h2 className="text-2xl font-semibold text-foreground">{section.heading}</h2>}
                {describeBody(section.body).map((block, index) =>
                  block.type === "p" ? (
                    <p key={index}>{block.text}</p>
                  ) : (
                    <ul key={index} className="list-disc space-y-1 pl-5">
                      {block.items.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  ),
                )}
              </section>
            ))}
      </div>
    </PublicPage>
  );
}
