import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { PageTitle, PublicPage } from "@/components/page";
import { Button } from "@/components/ui/button";
import {
  contentMeta,
  contentPageQuery,
  describeBody,
  enabledSections,
  parseCards,
  rendersAtSlug,
  useContentPage,
  type ContentCard,
  type ContentSection,
} from "@/lib/content";

export const Route = createFileRoute("/$slug")({
  // Every page an admin creates renders here, at `/<slug>`. The loader primes the query the
  // component reads so the head carries the real copy, and turns an unknown, unpublished or
  // differently-pathed slug into the router's 404 instead of a blank page.
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(contentPageQuery(params.slug)).catch(() => null);
    if (!data || !rendersAtSlug(data.page, params.slug)) throw notFound();
    return data;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [] };
    const meta = contentMeta(loaderData.page, loaderData.sections);
    return {
      meta: [
        { title: meta.title },
        { name: "description", content: meta.description },
        { property: "og:title", content: meta.title },
        { property: "og:description", content: meta.description },
      ],
    };
  },
  component: ContentPageView,
});

function Prose({ body }: { body: string | null }) {
  return (
    <div className="mt-3 space-y-3">
      {describeBody(body).map((block, index) =>
        block.type === "p" ? (
          <p key={index}>{block.text}</p>
        ) : (
          <ul key={index} className="list-disc space-y-1 pl-5">
            {block.items.map((item) => <li key={item}>{item}</li>)}
          </ul>
        ),
      )}
    </div>
  );
}

function CardGrid({ cards }: { cards: ContentCard[] }) {
  return (
    <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card, index) => (
        <div key={`${card.title}-${index}`} className="rounded-2xl border border-border bg-card p-6 shadow-elegant">
          <h3 className="text-2xl font-semibold">{card.title}</h3>
          {card.text && <p className="mt-1 text-sm text-muted-foreground">{card.text}</p>}
          {card.label && card.href && (
            <Button asChild variant="outline" size="sm" className="mt-4">
              <a href={card.href}>{card.label}</a>
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}

function Section({ section }: { section: ContentSection }) {
  if (section.kind === "features" || section.kind === "cards") {
    const cards = parseCards(section.body);
    if (!cards.length) return null;
    return (
      <section className="mx-auto max-w-5xl px-4 py-10">
        {section.eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">{section.eyebrow}</p>
        )}
        {section.heading && <h2 className="mt-2 text-center text-3xl font-semibold">{section.heading}</h2>}
        <CardGrid cards={cards} />
      </section>
    );
  }

  if (section.kind === "cta") {
    return (
      <section className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded-3xl bg-gradient-emerald p-8 text-primary-foreground md:p-12">
          {section.eyebrow && (
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{section.eyebrow}</p>
          )}
          {section.heading && <h2 className="mt-2 text-3xl font-semibold md:text-4xl">{section.heading}</h2>}
          {section.body && <p className="mt-3 max-w-2xl text-sm opacity-85">{section.body}</p>}
          {section.cta_label && section.cta_href && (
            <Button asChild variant="gold" className="mt-6">
              <a href={section.cta_href}>{section.cta_label}</a>
            </Button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-8">
      {section.eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">{section.eyebrow}</p>}
      {section.heading && <h2 className="mt-2 text-3xl font-semibold">{section.heading}</h2>}
      <div className="text-muted-foreground">
        <Prose body={section.body} />
      </div>
    </section>
  );
}

function ContentPageView() {
  const { slug } = Route.useParams();
  const { data, isLoading } = useContentPage(slug);
  const sections = enabledSections(data?.sections ?? []);
  const hero = sections.find((section) => section.kind === "hero" || section.key === "hero");
  const rest = sections.filter((section) => section.id !== hero?.id);

  if (!data) {
    return (
      <PublicPage>
        <div className="mx-auto max-w-2xl px-4 py-20 text-center">
          {isLoading ? (
            <p className="text-muted-foreground">Loading…</p>
          ) : (
            <>
              <h1 className="text-3xl font-semibold">This page is not published</h1>
              <p className="mt-2 text-muted-foreground">
                It may have been unpublished or moved. <Link to="/" className="text-primary underline">Go home</Link>.
              </p>
            </>
          )}
        </div>
      </PublicPage>
    );
  }

  return (
    <PublicPage>
      <PageTitle eyebrow={hero?.eyebrow ?? undefined} title={hero?.heading || data.page.title}>
        <p>{hero?.body || data.page.summary}</p>
        {hero?.cta_label && hero?.cta_href && (
          <div className="mt-6">
            <Button asChild size="lg">
              <a href={hero.cta_href}>{hero.cta_label}</a>
            </Button>
          </div>
        )}
      </PageTitle>

      {rest.map((section) => <Section key={section.id} section={section} />)}

      <p className="mx-auto max-w-3xl px-4 pb-16 text-sm text-muted-foreground">
        Questions? Email <a href="mailto:9jaweddingplanner@gmail.com" className="text-primary underline">9jaweddingplanner@gmail.com</a>.
      </p>
    </PublicPage>
  );
}
