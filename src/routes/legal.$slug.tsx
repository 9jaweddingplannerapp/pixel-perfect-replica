import { createFileRoute, Link } from "@tanstack/react-router";
import { useContentPage, enabledSections, describeBody } from "@/lib/content";
import { PublicPage } from "@/components/page";
import { niceDate } from "@/lib/ng";

export const Route = createFileRoute("/legal/$slug")({
  head: () => ({
    meta: [
      { title: "Policy — 9Ja Wedding Planner" },
      { name: "description", content: "Privacy, terms and payment policies for 9Ja Wedding Planner." },
    ],
  }),
  component: LegalPage,
});

function LegalPage() {
  const { slug } = Route.useParams();
  const { data, isLoading } = useContentPage(slug);
  const sections = enabledSections(data?.sections ?? []);

  return (
    <PublicPage>
      <div className="mx-auto max-w-3xl px-4 py-14">
        <Link to="/legal" className="text-xs font-semibold uppercase tracking-[0.2em] text-gold hover:underline">
          Legal
        </Link>

        {isLoading && <p className="mt-6 text-muted-foreground">Loading…</p>}
        {!isLoading && !data && (
          <div className="mt-6">
            <h1 className="text-3xl font-semibold">This policy is not published</h1>
            <p className="mt-2 text-muted-foreground">
              It may have been unpublished. See <Link to="/legal" className="text-primary underline">all policies</Link>.
            </p>
          </div>
        )}

        {data && (
          <article>
            <h1 className="mt-2 text-4xl font-semibold md:text-5xl">{data.page.title}</h1>
            {data.page.summary && <p className="mt-3 text-muted-foreground">{data.page.summary}</p>}
            <p className="mt-2 text-xs text-muted-foreground">Last updated {niceDate(data.page.updated_at.slice(0, 10))}</p>

            {sections.map((section) => (
              <section key={section.id} className="mt-8">
                {section.heading && <h2 className="text-2xl font-semibold">{section.heading}</h2>}
                <div className="mt-2 space-y-3 text-muted-foreground">
                  {describeBody(section.body).map((block, index) =>
                    block.type === "p" ? (
                      <p key={index}>{block.text}</p>
                    ) : (
                      <ul key={index} className="list-disc space-y-1 pl-5">
                        {block.items.map((item) => <li key={item}>{item}</li>)}
                      </ul>
                    ),
                  )}
                </div>
              </section>
            ))}

            <p className="mt-10 text-sm text-muted-foreground">
              Questions about this policy? Email{" "}
              <a href="mailto:9jaweddingplanner@gmail.com" className="text-primary underline">9jaweddingplanner@gmail.com</a>.
            </p>
          </article>
        )}
      </div>
    </PublicPage>
  );
}
