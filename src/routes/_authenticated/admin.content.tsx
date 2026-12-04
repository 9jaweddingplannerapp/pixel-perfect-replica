import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { BrandPill } from "@/components/social-brand";
import { SOCIAL_NETWORKS, normaliseSocialUrl, socialEnabledKey, socialSettingKey } from "@/lib/contact";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { AdminPage } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTENT_SECTION_KINDS,
  NAV_LOCATIONS,
  contentPath,
  groupPages,
  isReservedSlug,
  slugHint,
  usePlatformSettings,
  type ContentPage,
  type ContentSection,
  type ContentSectionKind,
} from "@/lib/content";

export const Route = createFileRoute("/_authenticated/admin/content")({
  component: ContentAdmin,
});

const PAGE_GROUPS = ["Landing", "Legal", "Company"];
const selectClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

function refresh(qc: ReturnType<typeof useQueryClient>) {
  for (const key of [["admin-content-pages"], ["admin-content-sections"], ["content-page"], ["content-pages"], ["content-nav"]]) {
    qc.invalidateQueries({ queryKey: key });
  }
}

function PageForm({ page }: { page: ContentPage }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    title: page.title,
    group_name: page.group_name,
    nav_label: page.nav_label ?? "",
    nav_location: page.nav_location,
    summary: page.summary ?? "",
    sort: String(page.sort),
    published: page.published,
  });
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase
      .from("content_pages")
      .update({
        title: form.title.trim(),
        group_name: form.group_name.trim() || "Legal",
        nav_label: form.nav_label.trim() || null,
        nav_location: form.nav_location,
        summary: form.summary.trim() || null,
        sort: Number(form.sort) || 0,
        published: form.published,
      })
      .eq("id", page.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Page saved");
    refresh(qc);
  }

  return (
    <form onSubmit={save} className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-display text-xl">{page.title}</p>
          <p className="text-xs text-muted-foreground">{contentPath(page)} · {page.group_name}</p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs ${page.published ? "bg-accent" : "bg-secondary"}`}>
          {page.published ? "Published" : "Draft"}
        </span>
      </div>

      {isReservedSlug(page.slug) && (
        <p className="mt-3 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-xs text-muted-foreground">
          <strong className="text-foreground">“/{page.slug}” is a built-in page of the app.</strong> This page is published at{" "}
          {contentPath(page)} instead, so the built-in screen keeps its own URL. Links from the site header already point there.
        </p>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div><Label>Title</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></div>
        <div>
          <Label>Group</Label>
          <input list="content-groups" className={selectClass} value={form.group_name} onChange={(e) => setForm({ ...form, group_name: e.target.value })} />
          <datalist id="content-groups">{PAGE_GROUPS.map((g) => <option key={g} value={g} />)}</datalist>
        </div>
        <div><Label>Nav label</Label><Input value={form.nav_label} onChange={(e) => setForm({ ...form, nav_label: e.target.value })} placeholder="Privacy Policy" /></div>
        <div>
          <Label>Navigation</Label>
          <select className={selectClass} value={form.nav_location} onChange={(e) => setForm({ ...form, nav_location: e.target.value as ContentPage["nav_location"] })}>
            {NAV_LOCATIONS.map((location) => <option key={location} value={location}>{location}</option>)}
          </select>
        </div>
        <div><Label>Sort order</Label><Input type="number" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} /></div>
        <div className="flex items-end gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} />
            Published
          </label>
        </div>
        <div className="sm:col-span-2"><Label>Summary</Label><Textarea rows={2} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></div>
      </div>

      <Button type="submit" className="mt-3" disabled={busy}>{busy ? "Saving…" : "Save page"}</Button>
    </form>
  );
}

function SectionForm({ section }: { section: ContentSection }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    kind: section.kind,
    eyebrow: section.eyebrow ?? "",
    heading: section.heading ?? "",
    body: section.body ?? "",
    cta_label: section.cta_label ?? "",
    cta_href: section.cta_href ?? "",
    sort: String(section.sort),
    enabled: section.enabled,
  });
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const { error } = await supabase
      .from("content_sections")
      .update({
        kind: form.kind,
        eyebrow: form.eyebrow.trim() || null,
        heading: form.heading.trim() || null,
        body: form.body.trim() || null,
        cta_label: form.cta_label.trim() || null,
        cta_href: form.cta_href.trim() || null,
        sort: Number(form.sort) || 0,
        enabled: form.enabled,
      })
      .eq("id", section.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Section saved");
    refresh(qc);
  }

  async function remove() {
    if (!confirm(`Delete the "${section.key}" section?`)) return;
    const { error } = await supabase.from("content_sections").delete().eq("id", section.id);
    if (error) return toast.error(error.message);
    toast.success("Section deleted");
    refresh(qc);
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{section.key} <span className="text-xs font-normal text-muted-foreground">· {section.kind}</span></p>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1 text-xs">
            <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> Enabled
          </label>
          <Button type="button" size="sm" variant="ghost" onClick={remove} aria-label="Delete section"><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>

      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Kind</Label>
          <select className={selectClass} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as ContentSectionKind })}>
            {CONTENT_SECTION_KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
          </select>
        </div>
        <div><Label>Sort order</Label><Input type="number" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} /></div>
        <div><Label>Eyebrow</Label><Input value={form.eyebrow} onChange={(e) => setForm({ ...form, eyebrow: e.target.value })} /></div>
        <div><Label>Heading</Label><Input value={form.heading} onChange={(e) => setForm({ ...form, heading: e.target.value })} /></div>
        <div className="sm:col-span-2">
          <Label>Body</Label>
          <Textarea rows={8} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Plain text. Lines starting with “- ” become a bullet list. In a features or cards section write one card per
            line as <code>Title | Text | Button label | /href</code>. On the contact page the third part is the small note
            under the value and the fourth is the link.
          </p>
        </div>
        <div><Label>Button label</Label><Input value={form.cta_label} onChange={(e) => setForm({ ...form, cta_label: e.target.value })} /></div>
        <div><Label>Button link</Label><Input value={form.cta_href} onChange={(e) => setForm({ ...form, cta_href: e.target.value })} placeholder="/register/couple" /></div>
      </div>

      <Button type="button" className="mt-3" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save section"}</Button>
    </div>
  );
}

function AddSection({ pageId }: { pageId: string }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ key: "", kind: "text" as ContentSectionKind, heading: "" });
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const key = form.key.trim().toLowerCase();
    if (!/^[a-z0-9-]+$/.test(key)) return toast.error("Use lowercase letters, numbers and dashes for the key.");
    setBusy(true);
    const { error } = await supabase.from("content_sections").insert({
      page_id: pageId,
      key,
      kind: form.kind,
      heading: form.heading.trim() || null,
      sort: 999,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Section added");
    setForm({ key: "", kind: "text", heading: "" });
    refresh(qc);
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-dashed border-border bg-card/60 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold"><Plus className="h-4 w-4 text-gold" /> Add a section</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        <div><Label>Key</Label><Input value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} placeholder="refunds" required /></div>
        <div>
          <Label>Kind</Label>
          <select className={selectClass} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as ContentSectionKind })}>
            {CONTENT_SECTION_KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
          </select>
        </div>
        <div><Label>Heading</Label><Input value={form.heading} onChange={(e) => setForm({ ...form, heading: e.target.value })} /></div>
      </div>
      <Button type="submit" size="sm" variant="outline" className="mt-3" disabled={busy}>{busy ? "Adding…" : "Add section"}</Button>
    </form>
  );
}

function AddPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState({ slug: "", title: "", group_name: "Legal", nav_location: "footer" });
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const slug = form.slug.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) return toast.error("Use lowercase letters, numbers and dashes for the slug.");
    setBusy(true);
    const { error } = await supabase.from("content_pages").insert({
      slug,
      title: form.title.trim(),
      group_name: form.group_name.trim() || "Legal",
      nav_label: form.title.trim(),
      nav_location: form.nav_location,
      sort: 999,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Page created");
    setForm({ slug: "", title: "", group_name: "Legal", nav_location: "footer" });
    refresh(qc);
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-dashed border-border bg-card/60 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold"><Plus className="h-4 w-4 text-gold" /> New page</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Slug</Label>
          <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="community-guidelines" required />
          {form.slug.trim() && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              Published at <code>{isReservedSlug(form.slug) ? `/p/${form.slug.trim().toLowerCase()}` : `/${form.slug.trim().toLowerCase()}`}</code>
            </p>
          )}
          {slugHint(form.slug) && (
            <p role="status" className="mt-2 rounded-lg border border-gold/50 bg-gold/10 px-2 py-1.5 text-[11px] text-foreground">
              {slugHint(form.slug)}
            </p>
          )}
        </div>
        <div><Label>Title</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></div>
        <div>
          <Label>Group</Label>
          <input list="content-groups-new" className={selectClass} value={form.group_name} onChange={(e) => setForm({ ...form, group_name: e.target.value })} />
          <datalist id="content-groups-new">{PAGE_GROUPS.map((g) => <option key={g} value={g} />)}</datalist>
        </div>
        <div>
          <Label>Navigation</Label>
          <select className={selectClass} value={form.nav_location} onChange={(e) => setForm({ ...form, nav_location: e.target.value })}>
            {NAV_LOCATIONS.map((location) => <option key={location} value={location}>{location}</option>)}
          </select>
        </div>
      </div>
      <Button type="submit" size="sm" variant="outline" className="mt-3" disabled={busy}>{busy ? "Creating…" : "Create page"}</Button>
    </form>
  );
}

/**
 * Friendly editor for the `social.*` settings: a branded row per network, a URL field with
 * inline validation and a shown/hidden toggle that keeps the URL for later.
 */
function SocialChannels() {
  const settings = usePlatformSettings();
  const values = settings.data?.values;

  return (
    <section className="mt-6 rounded-2xl border border-border bg-card p-4">
      <h2 className="font-semibold">Social channels</h2>
      <p className="text-xs text-muted-foreground">
        Shown in the footer and on the contact page. A channel with no URL is left out; switching one off keeps the URL so you
        can bring it back. Eloity sits alongside Instagram, TikTok and Facebook for Nigerian vendors.
      </p>
      {settings.isLoading && <p className="mt-3 text-sm text-muted-foreground">Loading channels…</p>}
      <div className="mt-2 divide-y divide-border">
        {SOCIAL_NETWORKS.map((meta) => {
          const url = values?.[socialSettingKey(meta.network)];
          const enabled = values?.[socialEnabledKey(meta.network)] !== false;
          return (
            <SocialChannelRow
              key={`${meta.network}:${typeof url === "string" ? url : ""}:${enabled}`}
              meta={meta}
              url={typeof url === "string" ? url : ""}
              enabled={enabled}
            />
          );
        })}
      </div>
    </section>
  );
}

function SocialChannelRow({
  meta,
  url,
  enabled,
}: {
  meta: (typeof SOCIAL_NETWORKS)[number];
  url: string;
  enabled: boolean;
}) {
  const qc = useQueryClient();
  const [value, setValue] = useState(url);
  const [on, setOn] = useState(enabled);
  const [busy, setBusy] = useState(false);
  const clean = value.trim();
  const valid = clean === "" || normaliseSocialUrl(clean) !== null;

  async function persist(next: { url?: string; enabled?: boolean }) {
    const nextUrl = (next.url ?? value).trim();
    const nextOn = next.enabled ?? on;
    if (nextUrl && !normaliseSocialUrl(nextUrl)) {
      return toast.error(`Enter a full URL for ${meta.label}, e.g. ${meta.hint}`);
    }
    setBusy(true);
    const { error } = await supabase.from("platform_settings").upsert(
      [
        { key: socialSettingKey(meta.network), value: nextUrl, label: meta.label, group_name: "Social" },
        { key: socialEnabledKey(meta.network), value: nextOn, label: `${meta.label} shown`, group_name: "Social" },
      ],
      { onConflict: "key" },
    );
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(nextOn ? `${meta.label} saved` : `${meta.label} hidden`);
    qc.invalidateQueries({ queryKey: ["platform-settings"] });
  }

  return (
    <div className="flex flex-wrap items-center gap-3 py-3">
      <BrandPill network={meta.network} label={meta.label} />
      <div className="min-w-56 flex-1">
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={meta.hint}
          aria-label={`${meta.label} URL`}
          aria-invalid={!valid}
        />
        {!valid && <p className="mt-1 text-[11px] text-destructive">Enter a full URL, e.g. {meta.hint}</p>}
      </div>
      <Button type="button" size="sm" variant="outline" onClick={() => persist({ url: value })} disabled={busy || !valid}>
        {busy ? "Saving…" : "Save"}
      </Button>
      <Button
        type="button"
        size="sm"
        variant={on ? "default" : "ghost"}
        aria-pressed={on}
        onClick={() => {
          const next = !on;
          setOn(next);
          persist({ enabled: next });
        }}
        disabled={busy}
      >
        {on ? "Shown" : "Hidden"}
      </Button>
    </div>
  );
}

function SettingRow({ row }: { row: { key: string; label: string; group_name: string; value: unknown } }) {
  const qc = useQueryClient();
  const [text, setText] = useState(JSON.stringify(row.value));
  const [busy, setBusy] = useState(false);

  async function save() {
    let parsed: Json;
    try {
      parsed = JSON.parse(text) as Json;
    } catch {
      return toast.error("That is not valid JSON. Wrap plain text in quotes.");
    }
    if (parsed === null) return toast.error("Setting values cannot be null.");
    setBusy(true);
    const { error } = await supabase.from("platform_settings").update({ value: parsed }).eq("key", row.key);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Setting saved");
    qc.invalidateQueries({ queryKey: ["platform-settings"] });
  }

  return (
    <div className="flex flex-wrap items-end gap-2 border-t border-border py-3 first:border-t-0">
      <div className="min-w-48 flex-1">
        <p className="text-sm font-medium">{row.label}</p>
        <p className="text-[11px] text-muted-foreground">{row.group_name} · <code>{row.key}</code></p>
      </div>
      <Input className="flex-[2]" value={text} onChange={(e) => setText(e.target.value)} />
      <Button type="button" size="sm" variant="outline" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
    </div>
  );
}

function ContentAdmin() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const settings = usePlatformSettings();

  const pages = useQuery({
    queryKey: ["admin-content-pages"],
    queryFn: async () => {
      const { data, error } = await supabase.from("content_pages").select("*").order("group_name").order("sort");
      if (error) throw error;
      return (data ?? []) as ContentPage[];
    },
  });

  const sections = useQuery({
    queryKey: ["admin-content-sections"],
    queryFn: async () => {
      const { data, error } = await supabase.from("content_sections").select("*").order("sort");
      if (error) throw error;
      return (data ?? []) as ContentSection[];
    },
  });

  const current = pages.data?.find((page) => page.id === selectedId) ?? pages.data?.[0];
  const groups = groupPages(pages.data ?? []);
  const currentSections = (sections.data ?? [])
    .filter((section) => section.page_id === current?.id)
    .sort((a, b) => a.sort - b.sort);

  return (
    <AdminPage
      title="Pages & content"
      subtitle="The public pages — landing, legal, about, how it works and contact — with their sections, plus the site-wide settings. Everything here is stored in the database and shown on the site immediately."
    >
      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-3">
            <p className="px-1 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Pages</p>
            {groups.map((group) => (
              <div key={group.group} className="mb-3">
                <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-gold">{group.group}</p>
                <div className="space-y-0.5">
                  {group.pages.map((page) => (
                    <button
                      key={page.id}
                      onClick={() => setSelectedId(page.id)}
                      className={`block w-full rounded-lg px-2 py-1.5 text-left text-sm ${current?.id === page.id ? "bg-accent font-semibold" : "hover:bg-accent/60"}`}
                    >
                      {page.title}
                      <span className="ml-1 text-[10px] text-muted-foreground">
                        {page.published ? "" : "draft"} {page.nav_location !== "none" ? `· ${page.nav_location}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {pages.isLoading && <p className="px-1 text-sm text-muted-foreground">Loading…</p>}
          </div>
          <AddPage />
        </div>

        <div className="space-y-4">
          {current ? (
            <>
              <PageForm key={current.id} page={current} />
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Sections</p>
                <div className="mt-2 space-y-3">
                  {currentSections.map((section) => <SectionForm key={section.id} section={section} />)}
                  {currentSections.length === 0 && <p className="text-sm text-muted-foreground">This page has no sections yet.</p>}
                </div>
              </div>
              <AddSection pageId={current.id} />
            </>
          ) : (
            <p className="text-muted-foreground">Create a page to start.</p>
          )}
        </div>
      </div>

      <SocialChannels />

      <section className="mt-6 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-semibold">Platform settings</h2>
        <p className="text-xs text-muted-foreground">
          Site-wide values used by the footer and the legal pages. Values are JSON: wrap text in quotes, use true/false for
          toggles. Social channels are edited above, not as raw values here.
        </p>
        <div className="mt-2">
          {(settings.data?.rows ?? [])
            .filter((row) => !row.key.startsWith("social."))
            .map((row) => <SettingRow key={row.key} row={row} />)}
          {settings.isLoading && <p className="text-sm text-muted-foreground">Loading settings…</p>}
        </div>
      </section>
    </AdminPage>
  );
}
