import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";
import { PageTitle, PublicPage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import {
  describeBody,
  enabledSections,
  parseCards,
  type ContentCard,
  type ContentPage,
  type ContentSection,
} from "@/lib/content";

/**
 * The generic renderer behind `/<slug>` and `/p/<slug>`. Every section kind the admin editor
 * can create is drawn here, so a page made in the editor needs no code of its own.
 */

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

/** The whole page: hero first, then every other enabled section in `sort` order. */
export function ContentPageBody({ page, sections }: { page: ContentPage; sections: ContentSection[] }) {
  const ordered = enabledSections(sections);
  const hero = ordered.find((section) => section.kind === "hero" || section.key === "hero");
  const rest = ordered.filter((section) => section.id !== hero?.id);

  return (
    <PublicPage>
      <PageTitle eyebrow={hero?.eyebrow ?? undefined} title={hero?.heading || page.title}>
        <p>{hero?.body || page.summary}</p>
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

/**
 * A content query that failed is not a missing page. The loader lets the error through to this
 * panel (with a retry) so a database blip never tells a visitor their page does not exist.
 */
export function ContentPageError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "content_page" });
  }, [error]);

  return (
    <PublicPage>
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-3xl font-semibold">This page didn't load</h1>
        <p className="mt-2 text-muted-foreground">
          The page exists, but its content could not be fetched just now. Try again in a moment.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={() => { router.invalidate(); reset(); }}>Try again</Button>
          <Button asChild variant="outline"><Link to="/">Go home</Link></Button>
        </div>
      </div>
    </PublicPage>
  );
}

/** The page was unpublished or deleted between the visit and the query. */
export function ContentPageUnavailable({ loading = false }: { loading?: boolean }) {
  return (
    <PublicPage>
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        {loading ? (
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
