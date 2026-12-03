import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Pages, sections and platform settings edited in the admin portal. The tables are
 * seeded by migration `0023`; anonymous visitors can read published pages and enabled
 * sections only, so the public site and the admin editor share one source of truth.
 */
export type ContentSectionKind = "hero" | "text" | "features" | "cards" | "cta";

export type ContentPage = {
  id: string;
  slug: string;
  title: string;
  group_name: string;
  nav_label: string | null;
  nav_location: "header" | "footer" | "none";
  summary: string | null;
  sort: number;
  published: boolean;
  updated_at: string;
  updated_by: string | null;
};

export type ContentSection = {
  id: string;
  page_id: string;
  key: string;
  kind: ContentSectionKind;
  eyebrow: string | null;
  heading: string | null;
  body: string | null;
  cta_label: string | null;
  cta_href: string | null;
  sort: number;
  enabled: boolean;
};

export type ContentCard = { title: string; text: string; label: string | null; href: string | null };
export type BodyBlock = { type: "p"; text: string } | { type: "ul"; items: string[] };

export const CONTENT_SECTION_KINDS: ContentSectionKind[] = ["hero", "text", "features", "cards", "cta"];
export const NAV_LOCATIONS = ["header", "footer", "none"] as const;

/** Landing first, then the grouped legal pages, then everything else alphabetically. */
const GROUP_ORDER = ["Landing", "Legal", "Company"];

function bySort<T extends { sort: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.sort - b.sort);
}

/** Groups pages (published or not) for the admin list and the public legal hub. */
export function groupPages(pages: ContentPage[]): { group: string; pages: ContentPage[] }[] {
  const groups = new Map<string, ContentPage[]>();
  for (const page of pages) groups.set(page.group_name, [...(groups.get(page.group_name) ?? []), page]);

  return [...groups]
    .sort(([a], [b]) => {
      const ai = GROUP_ORDER.indexOf(a);
      const bi = GROUP_ORDER.indexOf(b);
      if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) || a.localeCompare(b);
      return a.localeCompare(b);
    })
    .map(([group, rows]) => ({ group, pages: bySort(rows) }));
}

/** Published pages that should appear in the site navigation, in order. */
export function navPages(pages: ContentPage[], location: "header" | "footer"): ContentPage[] {
  return bySort(pages.filter((p) => p.published && p.nav_location === location && (p.nav_label ?? "").trim() !== ""));
}

/**
 * Pages marked `nav_location = 'header'`, with their public path, skipping any path the
 * built-in header links already cover so a page is never listed twice.
 */
export function headerNavPages(pages: ContentPage[], takenPaths: string[] = []): { page: ContentPage; href: string }[] {
  return navPages(pages, "header")
    .map((page) => ({ page, href: contentPath(page) }))
    .filter((item) => !takenPaths.includes(item.href));
}

/** Only enabled sections, in reading order. */
export function enabledSections(sections: ContentSection[]): ContentSection[] {
  return bySort(sections.filter((s) => s.enabled));
}

export function sectionOf(sections: ContentSection[], key: string): ContentSection | undefined {
  return sections.find((s) => s.key === key);
}

/**
 * One card per line: `Title | Text | Button label | /href`. Only the title is required,
 * so a section can grow from plain lines into linked cards without a schema change.
 */
export function parseCards(body: string | null | undefined): ContentCard[] {
  if (!body) return [];
  return body
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [title = "", text = "", label = "", href = ""] = line.split("|").map((part) => part.trim());
      return { title, text, label: label || null, href: href || null };
    })
    .filter((card) => card.title.length > 0);
}

/**
 * Free text for the legal pages: blank-line or line-separated paragraphs, with any run of
 * `- ` lines becoming one bullet list.
 */
export function describeBody(body: string | null | undefined): BodyBlock[] {
  if (!body) return [];
  const blocks: BodyBlock[] = [];
  let bullets: string[] = [];

  const flush = () => {
    if (bullets.length) {
      blocks.push({ type: "ul", items: bullets });
      bullets = [];
    }
  };

  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("- ")) {
      bullets.push(line.slice(2).trim());
      continue;
    }
    flush();
    blocks.push({ type: "p", text: line });
  }
  flush();
  return blocks;
}

/**
 * The one page query. Route loaders prime this cache before the head is built, and the
 * components read it back through `useContentPage`. `null` when nothing is published.
 */
export function contentPageQuery(slug: string) {
  return {
    queryKey: ["content-page", slug],
    queryFn: async () => {
      const { data: page, error } = await supabase.from("content_pages").select("*").eq("slug", slug).maybeSingle();
      if (error) throw error;
      if (!page) return null;
      const { data: sections, error: sectionError } = await supabase
        .from("content_sections")
        .select("*")
        .eq("page_id", page.id)
        .order("sort");
      if (sectionError) throw sectionError;
      return { page: page as ContentPage, sections: (sections ?? []) as ContentSection[] };
    },
  };
}

/** Published pages and their sections for one slug. `null` when nothing is published. */
export function useContentPage(slug: string) {
  return useQuery(contentPageQuery(slug));
}

export function useContentPages() {
  return useQuery({
    queryKey: ["content-pages"],
    queryFn: async () => {
      const { data, error } = await supabase.from("content_pages").select("*").order("group_name").order("sort");
      if (error) throw error;
      return (data ?? []) as ContentPage[];
    },
  });
}

export function useContentNav() {
  return useQuery({
    queryKey: ["content-nav"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("content_pages")
        .select("*")
        .eq("published", true)
        .in("nav_location", ["header", "footer"])
        .order("sort");
      if (error) throw error;
      return (data ?? []) as ContentPage[];
    },
  });
}

/** Flat key → value map of the platform settings, with a typed string helper. */
export function usePlatformSettings() {
  return useQuery({
    queryKey: ["platform-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("platform_settings").select("*").order("group_name").order("key");
      if (error) throw error;
      const rows = data ?? [];
      const values: Record<string, unknown> = {};
      for (const row of rows) values[row.key] = row.value;
      return { rows, values };
    },
  });
}

/**
 * Top-level URLs the app itself owns. A page may hold one of these slugs, but the built-in
 * route always answers first at `/<slug>`, so such a page is published at `/p/<slug>` and the
 * admin editor says so — otherwise the page would be created and then never reachable.
 */
export const RESERVED_SLUGS = [
  "admin",
  "claim",
  "forgot-password",
  "invites",
  "legal",
  "login",
  "p",
  "plans",
  "register",
  "reset-password",
  "settings",
  "vendor",
  "vendors",
] as const;

/** True for a slug a built-in route already serves, so `/<slug>` cannot be a content page. */
export function isReservedSlug(slug: string): boolean {
  return (RESERVED_SLUGS as readonly string[]).includes(slug.trim().toLowerCase());
}

/** The seeded Company pages, which have a route of their own at `/<slug>`. */
export const COMPANY_CONTENT_SLUGS = ["about", "how-it-works", "contact"] as const;

/**
 * Public URL of a page: legal pages live under `/legal/<slug>`, the landing page is `/`, the
 * seeded company pages render at `/<slug>`, and a page whose slug is already a built-in route
 * renders at `/p/<slug>` so the two never fight over one URL.
 */
export function contentPath(page: Pick<ContentPage, "slug" | "group_name">): string {
  const slug = page.slug.trim().toLowerCase();
  if (page.group_name === "Legal") return `/legal/${slug}`;
  if (page.group_name === "Landing" || slug === "home") return "/";
  if (isReservedSlug(slug)) return `/p/${slug}`;
  return `/${slug}`;
}

/**
 * Why a slug needs the `/p/<slug>` URL, or `null` when the bare slug is free. The admin editor
 * shows this as the slug is typed so a page is never created onto a route that would hide it.
 */
export function slugHint(slug: string): string | null {
  const clean = slug.trim().toLowerCase();
  if (!clean || clean === "home" || !isReservedSlug(clean)) return null;
  return `“/${clean}” is a built-in page of the app, so this page will be published at /p/${clean}. The built-in /${clean} keeps its own screen.`;
}

/**
 * True when a page belongs at the catch-all `/<slug>` route — the pages an admin creates in
 * the editor, and the seeded Company pages. Legal pages live under `/legal/<slug>` and the
 * landing page at `/`, so the bare slug only serves a page whose `contentPath()` agrees,
 * which keeps one page from answering at two URLs.
 */
export function rendersAtSlug(
  page: Pick<ContentPage, "slug" | "group_name" | "published">,
  slug: string,
): boolean {
  return page.published && page.slug === slug && contentPath(page) === `/${slug}`;
}

/**
 * The same check for the `/p/<slug>` route, which serves the pages whose slug is a built-in
 * route. A page only ever renders at the one URL `contentPath()` gives it.
 */
export function rendersAtPrefixedSlug(
  page: Pick<ContentPage, "slug" | "group_name" | "published">,
  slug: string,
): boolean {
  return page.published && page.slug === slug && contentPath(page) === `/p/${slug}`;
}

const SITE_NAME = "9Ja Wedding Planner";

type MetaSource = Pick<ContentPage, "title" | "summary">;
type MetaSection = Pick<ContentSection, "key" | "kind" | "heading" | "body" | "enabled">;

/**
 * The head title and description of a content page. A page with a hero (the landing page)
 * uses the hero heading and body; a page without one (the legal pages) uses its own title
 * and summary. `fallbackDescription` covers a page whose copy is empty.
 */
export function contentMeta(
  page: MetaSource,
  sections: MetaSection[] = [],
  fallbackDescription = "",
): { title: string; description: string } {
  const hero = sections.find((section) => section.enabled && (section.key === "hero" || section.kind === "hero"));
  const heading = (hero?.heading ?? "").trim().replace(/\.$/, "") || page.title.trim();
  const description = (hero?.body ?? "").trim() || (page.summary ?? "").trim() || fallbackDescription;

  return {
    title: heading.toLowerCase().includes(SITE_NAME.toLowerCase()) ? heading : `${heading} — ${SITE_NAME}`,
    description,
  };
}

/** Reads a setting that is expected to be a string (emails, hours, taglines). */
export function settingText(values: Record<string, unknown> | undefined, key: string, fallback: string): string {
  const value = values?.[key];
  return typeof value === "string" && value.trim() ? value : fallback;
}
