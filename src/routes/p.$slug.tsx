import { createFileRoute, notFound } from "@tanstack/react-router";
import { ContentPageBody, ContentPageError, ContentPageUnavailable } from "@/components/content-page-view";
import { contentMeta, contentPageQuery, rendersAtPrefixedSlug, useContentPage } from "@/lib/content";

export const Route = createFileRoute("/p/$slug")({
  // The URL of a content page whose slug is already a built-in route (`/vendors`, `/plans`…).
  // The built-in screen keeps `/<slug>`, so the page is published here instead of being created
  // and then never reachable.
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(contentPageQuery(params.slug));
    if (!data || !rendersAtPrefixedSlug(data.page, params.slug)) throw notFound();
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
  component: PrefixedContentPageView,
});

function PrefixedContentPageView() {
  const { slug } = Route.useParams();
  const { data, isLoading } = useContentPage(slug);
  if (!data) return <ContentPageUnavailable loading={isLoading} />;
  return <ContentPageBody page={data.page} sections={data.sections} />;
}
