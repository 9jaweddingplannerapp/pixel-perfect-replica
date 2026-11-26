import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth, homePathFor } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { NotificationBell } from "@/components/notification-bell";
import { HOTLINE_PLACEHOLDER, OFFICIAL_EMAIL, OFFICIAL_EMAIL_HREF, SOCIAL_LINKS, SUPPORT_HOURS } from "@/lib/contact";

const links = [
  { to: "/", label: "Home" },
  { to: "/about", label: "About" },
  { to: "/how-it-works", label: "How It Works" },
  { to: "/vendors", label: "Vendors" },
  { to: "/contact", label: "Contact" },
] as const;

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
  return (
    <footer className="mt-20 bg-gradient-emerald text-primary-foreground">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-4">
        <div>
          <p className="font-display text-2xl">9Ja Wedding Planner</p>
          <p className="mt-2 text-sm opacity-80">Plan your Nigerian wedding smarter — budget, vendors and every detail in one place.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {SOCIAL_LINKS.map((s) => (
              <a key={s.label} href={s.href} target="_blank" rel="noreferrer" className="rounded-full border border-primary-foreground/25 px-3 py-1 text-xs opacity-90 hover:border-gold hover:text-gold">
                {s.label}
              </a>
            ))}
          </div>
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
            <a href={OFFICIAL_EMAIL_HREF} className="break-all underline">{OFFICIAL_EMAIL}</a>
            <span>{SUPPORT_HOURS}</span>
            <span>{HOTLINE_PLACEHOLDER}</span>
            <Link to="/contact" className="underline">Send us a message</Link>
          </div>
        </div>
        <div className="text-sm">
          <p className="mb-2 font-semibold text-gold">Official contact</p>
          <div className="rounded-xl border border-gold/40 bg-primary-foreground/5 p-3">
            <p className="text-xs uppercase tracking-wider text-gold">9Ja Wedding Planner</p>
            <p className="mt-1 break-all">{OFFICIAL_EMAIL}</p>
            <p className="text-xs opacity-80">Lagos, Nigeria · Mon – Sat, 8:00 AM – 6:00 PM WAT</p>
          </div>
        </div>
      </div>
      <p className="border-t border-primary-foreground/15 py-4 text-center text-xs opacity-70">© {new Date().getFullYear()} 9Ja Wedding Planner</p>
    </footer>
  );
}
