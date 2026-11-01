import { createFileRoute } from "@tanstack/react-router";
import { PublicPage, PageTitle } from "@/components/page";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact — 9Ja Wedding Planner" },
      { name: "description", content: "Get in touch with the 9Ja Wedding Planner team." },
      { property: "og:title", content: "Contact 9Ja Wedding Planner" },
      { property: "og:description", content: "Questions about planning or joining as a vendor? Reach us here." },
    ],
  }),
  component: () => (
    <PublicPage>
      <PageTitle eyebrow="Contact" title="We'd love to hear from you">
        Our contact email and phone number will be listed here soon.
      </PageTitle>
    </PublicPage>
  ),
});
