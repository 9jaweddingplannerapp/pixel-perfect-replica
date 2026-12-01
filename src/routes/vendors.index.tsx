import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { PublicPage, PageTitle, Empty } from "@/components/page";
import { VendorFilters, useCategories, type Filters } from "@/components/vendor-filters";
import { VendorCard, useVendorSearch } from "@/components/vendor-card";
import { ExternalVendorCard } from "@/components/external-vendor-mailbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { searchExternalVendors } from "@/lib/external-directory";
import { emptySearchHint } from "@/lib/vendor-search";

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
  const [filters, setFilters] = useState<Filters>({});
  const cats = useCategories();
  const { data, isLoading, error } = useVendorSearch(filters);
  const externalResults = searchExternalVendors(filters);

  return (
    <PublicPage>
      <PageTitle eyebrow="Vendors" title="Find your wedding vendors">
        Approved, registered vendors plus an external directory of Nigerian businesses that are not on the platform yet.
      </PageTitle>
      <div className="mx-auto max-w-6xl px-4">
        <Tabs defaultValue="platform">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="platform">Platform Vendors</TabsTrigger>
            <TabsTrigger value="external">External Directory & Discovery</TabsTrigger>
          </TabsList>

          <TabsContent value="platform" className="space-y-4 pt-4">
            <p className="text-sm text-muted-foreground">Only approved, registered vendors appear here.</p>
            <VendorFilters value={filters} onChange={setFilters} categories={cats.data ?? []} resultCount={data?.length} />
            {isLoading && <p className="text-muted-foreground">Loading vendors…</p>}
            {error && <p className="text-destructive">Couldn't load vendors. Please try again.</p>}
            {data && data.length === 0 && <Empty title="No vendors match yet">{emptySearchHint(filters)}</Empty>}
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {data?.map((v) => <VendorCard key={v.id} v={v} />)}
            </div>
          </TabsContent>

          <TabsContent value="external" className="space-y-4 pt-4">
            <div className="rounded-2xl border border-dashed border-gold/60 bg-secondary/40 p-4 text-sm text-muted-foreground">
              External recommendations are <strong>not registered or vetted</strong> on 9Ja Wedding Planner. Sign in, open a
              wedding plan and use “Contact via Mailbox” to send a tracked inquiry.
            </div>
            <VendorFilters value={filters} onChange={setFilters} categories={cats.data ?? []} resultCount={externalResults.length} resultNoun={`external listing${externalResults.length === 1 ? "" : "s"}`} />
            <p className="text-sm text-muted-foreground">
              External listings do not carry platform ratings or verification, so those two filters apply to the platform tab only.
            </p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {externalResults.map((v) => (
                <ExternalVendorCard
                  key={v.id}
                  vendor={v}
                  footer={<Link to="/login" className="text-xs text-primary underline">Sign in to contact via mailbox</Link>}
                />
              ))}
            </div>
            {externalResults.length === 0 && (
              <Empty title="No external listings match">
                {emptySearchHint({ ...filters, minRating: undefined, verifiedOnly: undefined })}
              </Empty>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </PublicPage>
  );
}
