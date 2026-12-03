import { describe, expect, it } from "vitest";
import {
  COMPANY_CONTENT_SLUGS,
  contentMeta,
  contentPath,
  describeBody,
  groupPages,
  headerNavPages,
  isReservedSlug,
  navPages,
  parseCards,
  rendersAtPrefixedSlug,
  rendersAtSlug,
  settingText,
  slugHint,
  type ContentPage,
  type ContentSection,
} from "./content";

function page(over: Partial<ContentPage>): ContentPage {
  return {
    id: over.slug ?? "id",
    slug: "page",
    title: "Page",
    group_name: "Legal",
    nav_label: "Page",
    nav_location: "footer",
    summary: null,
    sort: 10,
    published: true,
    updated_at: "2026-12-02T00:00:00Z",
    updated_by: null,
    ...over,
  };
}

describe("groupPages", () => {
  it("puts Landing before Legal and sorts within a group", () => {
    const groups = groupPages([
      page({ slug: "terms", title: "Terms", sort: 20 }),
      page({ slug: "home", title: "Home", group_name: "Landing", nav_location: "none", sort: 0 }),
      page({ slug: "privacy", title: "Privacy", sort: 10 }),
    ]);
    expect(groups.map((g) => g.group)).toEqual(["Landing", "Legal"]);
    expect(groups[1].pages.map((p) => p.slug)).toEqual(["privacy", "terms"]);
  });

  it("keeps unpublished pages in the list for the admin editor", () => {
    const groups = groupPages([page({ slug: "draft", published: false })]);
    expect(groups[0].pages).toHaveLength(1);
  });
});

describe("navPages", () => {
  it("only returns published pages with a label in that location", () => {
    const pages = [
      page({ slug: "privacy", sort: 20 }),
      page({ slug: "terms", sort: 10 }),
      page({ slug: "draft", published: false }),
      page({ slug: "hidden", nav_location: "none" }),
      page({ slug: "unlabelled", nav_label: null }),
    ];
    expect(navPages(pages, "footer").map((p) => p.slug)).toEqual(["terms", "privacy"]);
    expect(navPages(pages, "header")).toEqual([]);
  });
});

describe("headerNavPages", () => {
  it("returns published header pages with their path and skips covered routes", () => {
    const pages = [
      page({ slug: "privacy", title: "Privacy", nav_location: "header", sort: 20 }),
      page({ slug: "about", title: "About", group_name: "Company", nav_location: "header", sort: 10 }),
      page({ slug: "contact", title: "Contact", group_name: "Company", nav_location: "header", sort: 30 }),
      page({ slug: "terms", title: "Terms", nav_location: "footer" }),
      page({ slug: "draft", title: "Draft", nav_location: "header", published: false }),
    ];
    const links = headerNavPages(pages, ["/about", "/contact"]);
    expect(links.map((item) => [item.href, item.page.title])).toEqual([["/legal/privacy", "Privacy"]]);
  });
});

describe("parseCards", () => {
  it("splits one card per line on pipes", () => {
    expect(parseCards("For couples | Create a plan | Plan my wedding | /register/couple\nFor vendors | List services")).toEqual([
      { title: "For couples", text: "Create a plan", label: "Plan my wedding", href: "/register/couple" },
      { title: "For vendors", text: "List services", label: null, href: null },
    ]);
  });

  it("ignores blank lines and empty titles", () => {
    expect(parseCards("\n\n | no title\n")).toEqual([]);
    expect(parseCards(null)).toEqual([]);
  });
});

describe("describeBody", () => {
  it("turns paragraphs into text blocks and a run of dashes into one list", () => {
    const blocks = describeBody("First paragraph.\n- one\n- two\nSecond paragraph.");
    expect(blocks).toEqual([
      { type: "p", text: "First paragraph." },
      { type: "ul", items: ["one", "two"] },
      { type: "p", text: "Second paragraph." },
    ]);
  });

  it("returns nothing for empty copy", () => {
    expect(describeBody("  ")).toEqual([]);
    expect(describeBody(undefined)).toEqual([]);
  });
});

describe("enabledSections ordering is handled by the page hook", () => {
  it("exposes a stable kind list for the editor", async () => {
    const { enabledSections } = await import("./content");
    const sections = [
      { id: "b", page_id: "p", key: "b", kind: "text", eyebrow: null, heading: "B", body: null, cta_label: null, cta_href: null, sort: 2, enabled: true },
      { id: "a", page_id: "p", key: "a", kind: "hero", eyebrow: null, heading: "A", body: null, cta_label: null, cta_href: null, sort: 1, enabled: true },
      { id: "c", page_id: "p", key: "c", kind: "cta", eyebrow: null, heading: "C", body: null, cta_label: null, cta_href: null, sort: 3, enabled: false },
    ] satisfies ContentSection[];
    expect(enabledSections(sections).map((s) => s.key)).toEqual(["a", "b"]);
  });
});

describe("contentPath", () => {
  it("maps legal pages under the hub, the landing page to the root and company pages to their slug", () => {
    expect(contentPath({ slug: "privacy-policy", group_name: "Legal" })).toBe("/legal/privacy-policy");
    expect(contentPath({ slug: "home", group_name: "Landing" })).toBe("/");
    expect(contentPath({ slug: "how-it-works", group_name: "Company" })).toBe("/how-it-works");
  });
});

describe("rendersAtSlug", () => {
  it("serves a company page and a page the admin creates at its bare slug", () => {
    expect(rendersAtSlug(page({ slug: "about", group_name: "Company" }), "about")).toBe(true);
    expect(rendersAtSlug(page({ slug: "press", group_name: "Company" }), "press")).toBe(true);
  });

  it("keeps legal pages, the landing page and unpublished pages off the bare slug", () => {
    expect(rendersAtSlug(page({ slug: "privacy-policy" }), "privacy-policy")).toBe(false);
    expect(rendersAtSlug(page({ slug: "home", group_name: "Landing" }), "home")).toBe(false);
    expect(rendersAtSlug(page({ slug: "press", group_name: "Company", published: false }), "press")).toBe(false);
  });

  it("refuses a slug that does not match the page", () => {
    expect(rendersAtSlug(page({ slug: "about", group_name: "Company" }), "press")).toBe(false);
  });
});

describe("reserved slugs", () => {
  it("publishes a page whose slug is already an app route at /p/<slug>", () => {
    expect(contentPath(page({ slug: "vendors", group_name: "Company" }))).toBe("/p/vendors");
    expect(isReservedSlug("vendors")).toBe(true);
    expect(isReservedSlug("  Login ")).toBe(true);
    expect(isReservedSlug("press")).toBe(false);
  });

  it("keeps the bare URL for the company pages and the legal pages", () => {
    for (const slug of COMPANY_CONTENT_SLUGS) {
      expect(contentPath(page({ slug, group_name: "Company" }))).toBe(`/${slug}`);
      expect(isReservedSlug(slug)).toBe(false);
    }
    expect(contentPath(page({ slug: "privacy-policy" }))).toBe("/legal/privacy-policy");
  });

  it("renders a reserved slug only at /p/<slug>, never at the built-in route", () => {
    const collided = page({ slug: "vendors", group_name: "Company" });
    expect(rendersAtSlug(collided, "vendors")).toBe(false);
    expect(rendersAtPrefixedSlug(collided, "vendors")).toBe(true);
    expect(rendersAtPrefixedSlug(page({ slug: "about", group_name: "Company" }), "about")).toBe(false);
    expect(rendersAtPrefixedSlug(collided, "press")).toBe(false);
    expect(rendersAtPrefixedSlug(page({ slug: "vendors", group_name: "Company", published: false }), "vendors")).toBe(false);
  });

  it("explains the collision in the editor, and stays quiet for a free slug", () => {
    expect(slugHint("vendor")).toContain("/p/vendor");
    expect(slugHint("press")).toBeNull();
    expect(slugHint("")).toBeNull();
  });
});

describe("contentMeta", () => {
  it("uses a page's own title and summary when it has no hero", () => {
    const meta = contentMeta(
      { title: "Privacy Policy", summary: "What we collect and who can see it." },
      [
        { key: "who-we-are", kind: "text", heading: "Who we are", body: "Body copy.", enabled: true },
      ],
    );
    expect(meta).toEqual({
      title: "Privacy Policy — 9Ja Wedding Planner",
      description: "What we collect and who can see it.",
    });
  });

  it("prefers the hero heading and body for the landing page and drops a trailing full stop", () => {
    const meta = contentMeta(
      { title: "Home page", summary: "Admin-facing summary." },
      [
        { key: "hero", kind: "hero", heading: "Plan Your Nigerian Wedding Smarter.", body: "Budget, vendors and guests.", enabled: true },
      ],
    );
    expect(meta).toEqual({
      title: "Plan Your Nigerian Wedding Smarter — 9Ja Wedding Planner",
      description: "Budget, vendors and guests.",
    });
  });

  it("ignores a disabled hero and falls back to the route description when everything is empty", () => {
    const meta = contentMeta(
      { title: "Cookie Policy", summary: null },
      [{ key: "hero", kind: "hero", heading: "Draft hero", body: "Draft body", enabled: false }],
      "Fallback description.",
    );
    expect(meta).toEqual({ title: "Cookie Policy — 9Ja Wedding Planner", description: "Fallback description." });
  });
});

describe("settingText", () => {
  it("falls back when a setting is missing or blank", () => {
    expect(settingText({ "site.tagline": "Hello" }, "site.tagline", "Fallback")).toBe("Hello");
    expect(settingText({ "site.tagline": "  " }, "site.tagline", "Fallback")).toBe("Fallback");
    expect(settingText(undefined, "site.tagline", "Fallback")).toBe("Fallback");
  });
});
