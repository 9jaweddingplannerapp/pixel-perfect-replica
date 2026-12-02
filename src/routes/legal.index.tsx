import { createFileRoute, Link } from "@tanstack/react-router";
import { useContentPages, groupPages, type ContentPage } from "@/lib/content";
import { PublicPage } from "@/components/page";

export const Route = createFileRoute("/legal/")({
  head: () => ({
    meta: [
      { title: "Legal & policies — 9Ja Wedding Planner" },
      { name: "description", content: "Privacy, terms, cookies, payments, vendor terms and the data protection notice for 9Ja Wedding Planner." },
    ],
  }),
  component: LegalHub,
});

function LegalHub() {
  const { data, isLoading } = useContentPages();
  const groups = groupPages((data ?? []).filter((page: ContentPage) => page.published && page.group_name === "Legal"));

  return (
    <PublicPage>
      <div className="mx-auto max-w-3xl px-4 py-14">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">Legal</p>
        <h1 className="mt-2 text-4xl font-semibold md:text-5xl">Policies & terms</h1>
        <p className="mt-3 text-muted-foreground">
          How 9Ja Wedding Planner handles your data, bookings and payments. Money moves directly between couples and
          vendors; the platform records the agreement and never holds or releases funds.
        </p>

        {isLoading && <p className="mt-8 text-muted-foreground">Loading policies…</p>}
        {!isLoading && groups.length === 0 && <p className="mt-8 text-muted-foreground">No policies are published yet.</p>}

        {groups.map((group) => (
          <section key={group.group} className="mt-10">
            <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{group.group}</h2>
            <ul className="mt-3 divide-y divide-border">
              {group.pages.map((page) => (
                <li key={page.id} className="py-4">
                  <Link to="/legal/$slug" params={{ slug: page.slug }} className="text-xl font-semibold hover:text-primary">
                    {page.title}
                  </Link>
                  {page.summary && <p className="mt-1 text-sm text-muted-foreground">{page.summary}</p>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </PublicPage>
  );
}
