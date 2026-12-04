import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth, homePathFor } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { NotificationBell } from "@/components/notification-bell";
import { HOTLINE_PLACEHOLDER, OFFICIAL_EMAIL, SUPPORT_HOURS, getPlatformSocials } from "@/lib/contact";
import { BrandPill } from "@/components/social-brand";
import { groupPages, headerNavPages, isReservedSlug, navPages, settingText, useContentNav, usePlatformSettings } from "@/lib/content";

const links = [
  { to: "/", label: "Home" },
  { to: "/about", label: "About" },
  { to: "/how-it-works", label: "How It Works" },
  { to: "/vendors", label: "Vendors" },
  { to: "/contact", label: "Contact" },
] as const;

// Paths the built-in links already cover, so a page promoted to the header is not listed twice.
const LINKED_PATHS = links.map((link) => link.to as string);

/**
 * A header page stored in the database. Every page has a route — the built-in ones, the legal
 * pages at `/legal/<slug>`, pages whose slug is already an app route at `/p/<slug>`, and
 * anything else through the generic `/$slug` route — so they all navigate client-side.
 */
function HeaderPageLink({
  page,
  href,
  active,
  className,
  onClick,
}: {
  page: { slug: string; title: string; nav_label: string | null; group_name: string };
  href: string;
  active: boolean;
  className: string;
  onClick?: () => void;
}) {
  const label = page.nav_label ?? page.title;
  // One colour class at a time, so the active page never ends up with two text colours.
  const classes = active ? `${className} font-semibold text-foreground` : `${className} text-muted-foreground`;

  if (page.group_name === "Legal") {
    return <Link to="/legal/$slug" params={{ slug: page.slug }} className={classes} onClick={onClick}>{label}</Link>;
  }
  if (isReservedSlug(page.slug)) {
    return <Link to="/p/$slug" params={{ slug: page.slug }} className={classes} onClick={onClick}>{label}</Link>;
  }
  if (href === "/about") return <Link to="/about" className={classes} onClick={onClick}>{label}</Link>;
  if (href === "/how-it-works") return <Link to="/how-it-works" className={classes} onClick={onClick}>{label}</Link>;
  if (href === "/contact") return <Link to="/contact" className={classes} onClick={onClick}>{label}</Link>;
  if (href === "/") return <Link to="/" className={classes} onClick={onClick}>{label}</Link>;

  // Everything else renders through the generic content route at `/<slug>`.
  return <Link to="/$slug" params={{ slug: page.slug }} className={classes} onClick={onClick}>{label}</Link>;
}

const DEFAULT_TAGLINE = "Plan your Nigerian wedding smarter — budget, vendors and every detail in one place.";
const DEFAULT_LEGAL_NOTE =
  "9Ja Wedding Planner records your plans, bookings and payment milestones. Money moves directly between you and your vendors — the platform never holds or releases funds.";

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-gold font-display text-lg font-bold text-gold-foreground">9</span>
      <span className="font-display text-xl font-semibold leading-none">
        9Ja <span className="text-gold">Wedding</span> Planner
      </span>
    </Link>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const { user, roles, isAdmin } = useAuth();
  const navigate = useNavigate();
  const nav = useContentNav();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const extraLinks = headerNavPages(nav.data ?? [], LINKED_PATHS);

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Logo />
        <nav className="hidden items-center gap-6 md:flex">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="text-sm text-muted-foreground hover:text-foreground" activeProps={{ className: "text-foreground font-semibold" }} activeOptions={{ exact: l.to === "/" }}>
              {l.label}
            </Link>
          ))}
          {extraLinks.map((item) => (
            <HeaderPageLink
              key={item.page.id}
              page={item.page}
              href={item.href}
              active={pathname === item.href}
              className="text-sm hover:text-foreground"
            />
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <>
              <NotificationBell />
              {isAdmin && <Button asChild variant="ghost" size="sm"><Link to="/admin">Admin</Link></Button>}
              <Button asChild size="sm"><Link to={homePathFor(roles)}>My dashboard</Link></Button>
              <Button variant="outline" size="sm" onClick={signOut}>Sign out</Button>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm"><Link to="/login">Login</Link></Button>
              <Button asChild size="sm"><Link to="/register">Register</Link></Button>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 md:hidden">{user && <NotificationBell />}
        <button aria-label="Menu" onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-border bg-background px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            {links.map((l) => (
              <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="py-1 text-base">{l.label}</Link>
            ))}
            {extraLinks.map((item) => (
              <HeaderPageLink
                key={item.page.id}
                page={item.page}
                href={item.href}
                active={pathname === item.href}
                className="py-1 text-base"
                onClick={() => setOpen(false)}
              />
            ))}
            <div className="mt-2 flex gap-2">
              {user ? (
                <>
                  <Button asChild className="flex-1"><Link to={homePathFor(roles)} onClick={() => setOpen(false)}>My dashboard</Link></Button>
                  <Button variant="outline" onClick={signOut}>Sign out</Button>
                </>
              ) : (
                <>
                  <Button asChild variant="outline" className="flex-1"><Link to="/login" onClick={() => setOpen(false)}>Login</Link></Button>
                  <Button asChild className="flex-1"><Link to="/register" onClick={() => setOpen(false)}>Register</Link></Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  const nav = useContentNav();
  const settings = usePlatformSettings();
  const values = settings.data?.values;
  const tagline = settingText(values, "site.tagline", DEFAULT_TAGLINE);
  const legalNote = settingText(values, "site.footer_note", DEFAULT_LEGAL_NOTE);
  const supportEmail = settingText(values, "site.support_email", OFFICIAL_EMAIL);
  const supportHours = settingText(values, "site.support_hours", SUPPORT_HOURS);
  const footerPages = navPages(nav.data ?? [], "footer");
  const legalGroups = groupPages(footerPages);
  const socials = getPlatformSocials(values);

  return (
    <footer className="mt-20 bg-gradient-emerald text-primary-foreground">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-4">
        <div>
          <p className="font-display text-2xl">9Ja Wedding Planner</p>
          <p className="mt-2 text-sm opacity-80">{tagline}</p>
          {socials.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {socials.map((s) => (
                <BrandPill key={s.network} network={s.network} label={s.label} href={s.url} />
              ))}
            </div>
          )}
        </div>
        <div className="text-sm">
          <p className="mb-2 font-semibold text-gold">Explore</p>
          <div className="flex flex-col gap-1 opacity-90">
            <Link to="/how-it-works">How It Works</Link>
            <Link to="/vendors">Find Vendors</Link>
            <Link to="/register/vendor">Join as a Vendor</Link>
          </div>
        </div>
        <div className="text-sm">
          <p className="mb-2 font-semibold text-gold">Contact</p>
          <div className="flex flex-col gap-1 opacity-90">
            <a href={`mailto:${supportEmail}`} className="break-all underline">{supportEmail}</a>
            <span>{supportHours}</span>
            <span>{HOTLINE_PLACEHOLDER}</span>
            <Link to="/contact" className="underline">Send us a message</Link>
          </div>
        </div>
        <div className="text-sm">
          <p className="mb-2 font-semibold text-gold">Official contact</p>
          <div className="rounded-xl border border-gold/40 bg-primary-foreground/5 p-3">
            <p className="text-xs uppercase tracking-wider text-gold">9Ja Wedding Planner</p>
            <p className="mt-1 break-all">{supportEmail}</p>
            <p className="text-xs opacity-80">Lagos, Nigeria · Mon – Sat, 8:00 AM – 6:00 PM WAT</p>
          </div>
        </div>
      </div>

      {legalGroups.length > 0 && (
        <div className="mx-auto max-w-6xl border-t border-primary-foreground/15 px-4 py-6">
          {legalGroups.map((group) => (
            <div key={group.group} className="py-1 text-xs">
              <p className="mb-1 font-semibold uppercase tracking-[0.18em] text-gold">{group.group}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 opacity-90">
                {group.pages.map((page) => (
                  <Link key={page.id} to="/legal/$slug" params={{ slug: page.slug }} className="underline-offset-2 hover:text-gold hover:underline">
                    {page.nav_label ?? page.title}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mx-auto max-w-6xl px-4 pb-2 text-center text-xs opacity-70">
        <p className="mx-auto max-w-3xl">{legalNote}</p>
        <p className="mt-2">
          <Link to="/legal" className="underline">All policies</Link> · © {new Date().getFullYear()} 9Ja Wedding Planner
        </p>
      </div>
      <div className="py-4" />
    </footer>
  );
}
