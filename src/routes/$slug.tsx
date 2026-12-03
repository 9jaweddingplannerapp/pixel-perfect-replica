import { createFileRoute, notFound } from "@tanstack/react-router";
import { ContentPageBody, ContentPageError, ContentPageUnavailable } from "@/components/content-page-view";
import { contentMeta, contentPageQuery, rendersAtSlug, useContentPage } from "@/lib/content";

export const Route = createFileRoute("/$slug")({
  // Every page an admin creates renders here, at `/<slug>`. The loader primes the query the
  // component reads so the head carries the real copy. A missing, unpublished or
  // differently-pathed slug is the router's 404; a query that *failed* is left to bubble up to
  // the error panel, because an outage is not a missing page.
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(contentPageQuery(params.slug));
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
  errorComponent: ContentPageError,
  component: ContentPageView,
});

function ContentPageView() {
  const { slug } = Route.useParams();
  const { data, isLoading } = useContentPage(slug);
  if (!data) return <ContentPageUnavailable loading={isLoading} />;
  return <ContentPageBody page={data.page} sections={data.sections} />;
}
