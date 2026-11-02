import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PublicPage, PageTitle, Empty } from "@/components/page";
import { VendorFilters, useCategories, type Filters } from "@/components/vendor-filters";
import { VendorCard, useVendorSearch } from "@/components/vendor-card";

export const Route = createFileRoute("/vendors/")({
  head: () => ({
    meta: [
      { title: "Find Wedding Vendors in Nigeria — 9Ja Wedding Planner" },
      { name: "description", content: "Search approved event planners, caterers, makeup artists, photographers, MCs and more by city and state." },
      { property: "og:title", content: "Find Nigerian wedding vendors" },
      { property: "og:description", content: "Search approved wedding vendors by category, city and state." },
    ],
  }),
  component: VendorsPage,
});

function VendorsPage() {
  const [f, setF] = useState<Filters>({});
  const cats = useCategories();
  const { data, isLoading, error } = useVendorSearch(f);
  return (
    <PublicPage>
      <PageTitle eyebrow="Vendors" title="Find your wedding vendors">Only approved, registered vendors appear here.</PageTitle>
      <div className="mx-auto max-w-6xl px-4">
        <VendorFilters value={f} onChange={setF} categories={cats.data ?? []} />
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading && <p className="text-muted-foreground">Loading vendors…</p>}
          {error && <p className="text-destructive">Couldn't load vendors. Please try again.</p>}
        </div>
        {data && data.length === 0 && <Empty title="No vendors match yet">Try a different category or location. New vendors are joining and being reviewed.</Empty>}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data?.map((v) => <VendorCard key={v.id} v={v} />)}
        </div>
      </div>
    </PublicPage>
  );
}
