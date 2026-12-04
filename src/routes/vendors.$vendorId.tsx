import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PublicPage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { VendorActions } from "@/components/vendor-actions";
import { PortfolioGallery, ServicesList } from "@/components/vendor-portfolio";
import { ReviewsList } from "@/components/vendor-reviews";
import { PUBLIC_VENDOR_COLUMNS } from "@/lib/vendor-search";
import { OFFICIAL_EMAIL, OFFICIAL_EMAIL_HREF } from "@/lib/contact";
import { BrandPill } from "@/components/social-brand";
import { detectSocialBrand } from "@/lib/vendor-verification";
import type { Database } from "@/integrations/supabase/types";

type VendorRow = Database["public"]["Tables"]["vendors"]["Row"];

export const Route = createFileRoute("/vendors/$vendorId")({
  head: () => ({
    meta: [
      { title: "Vendor profile — 9Ja Wedding Planner" },
      { name: "description", content: "View this wedding vendor's services, categories and service areas." },
      { property: "og:title", content: "Wedding vendor on 9Ja Wedding Planner" },
      { property: "og:description", content: "Services, categories and service areas." },
    ],
  }),
  component: VendorProfile,
});

function VendorProfile() {
  const { vendorId } = Route.useParams();
  const { user, isClient } = useAuth();
  const { data: v, isLoading } = useQuery({
    queryKey: ["vendor", vendorId],
    queryFn: async () => {
      // Public columns only — phone stays behind sign-in (see PUBLIC_VENDOR_COLUMNS).
      const { data, error } = await supabase.from("vendors").select(PUBLIC_VENDOR_COLUMNS).eq("id", vendorId).maybeSingle();
      if (error) throw error;
      return data as unknown as VendorRow | null;
    },
  });

  return (
    <PublicPage>
      <div className="mx-auto max-w-4xl px-4 py-10">
        {isLoading && <p>Loading…</p>}
        {!isLoading && !v && <p>This vendor profile isn't available.</p>}
        {v && (
          <>
            <div className="rounded-3xl bg-gradient-emerald p-8 text-primary-foreground">
              <div className="flex items-center gap-4">
                <div className="grid h-16 w-16 place-items-center rounded-full bg-gradient-gold font-display text-3xl text-gold-foreground">{v.business_name[0]}</div>
                <div>
                  <h1 className="text-4xl font-semibold">{v.business_name}</h1>
                  <p className="flex items-center gap-1 text-sm opacity-80"><MapPin className="h-4 w-4" />{[v.city, v.state].filter(Boolean).join(", ")}</p>
                </div>
              </div>
              {v.status !== "approved" && <p className="mt-4 rounded-md bg-ivory/15 px-3 py-2 text-sm">Status: {v.status} — not visible to the public yet.</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {v.categories.map((c) => <span key={c} className="rounded-full border border-gold/50 px-3 py-0.5 text-xs">{c}</span>)}
              </div>
            </div>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              <div className="space-y-6 md:col-span-2">
                <section>
                  <h2 className="text-2xl font-semibold">About</h2>
                  <p className="mt-2 whitespace-pre-line text-muted-foreground">{v.description || "No description provided yet."}</p>
                </section>
                {v.service_areas && <section><h2 className="text-2xl font-semibold">Service areas</h2><p className="mt-2 text-muted-foreground">{v.service_areas}</p></section>}
                <section><h2 className="text-2xl font-semibold">Services</h2><div className="mt-2"><ServicesList vendorId={v.id} /></div></section>
                <section><h2 className="text-2xl font-semibold">Portfolio</h2><PortfolioGallery vendorId={v.id} /></section>
                <section><h2 className="text-2xl font-semibold">Reviews</h2><div className="mt-2"><ReviewsList vendorId={v.id} /></div></section>
                {v.price_range && <section><h2 className="text-2xl font-semibold">Pricing</h2><p className="mt-2 text-muted-foreground">{v.price_range} (provided by vendor)</p></section>}
              </div>
              <aside className="space-y-4 rounded-2xl border border-border bg-card p-5">
                {v.social_links.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold">Online</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {v.social_links.map((s) => {
                        const brand = detectSocialBrand(s);
                        return (
                          <BrandPill
                            key={s}
                            network={brand.key}
                            label={brand.key === "website" ? s.replace(/^https?:\/\//, "").replace(/\/$/, "") : brand.brand}
                            href={s}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
                {user && isClient ? (
                  <VendorActions vendor={v} />
                ) : !user ? (
                  <Button asChild className="w-full"><Link to="/login">Sign in to save or book</Link></Button>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  Phone numbers are shared only with confirmed bookings. Questions for the platform? Email{" "}
                  <a href={OFFICIAL_EMAIL_HREF} className="text-primary underline">{OFFICIAL_EMAIL}</a>. Bookings, payments
                  and messages stay on 9Ja Wedding Planner.
                </p>
              </aside>
            </div>
          </>
        )}
      </div>
    </PublicPage>
  );
}
