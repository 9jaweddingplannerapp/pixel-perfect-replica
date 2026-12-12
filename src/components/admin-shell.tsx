import { useState, type ReactNode } from "react";
import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Briefcase,
  ChevronDown,
  CreditCard,
  Download,
  FileText,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Tags,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { downloadCsv } from "@/lib/admin";
import { vendorPhone, VENDOR_CONTACT_SELECT } from "@/lib/vendor-contact";
import { niceDate } from "@/lib/ng";

type NavItem = { to: string; label: string; icon: LucideIcon; exact?: boolean };
type NavGroup = { title: string; items: NavItem[] };

export const ADMIN_NAV: NavGroup[] = [
  {
    title: "Overview & intelligence",
    items: [
      { to: "/admin", label: "Platform overview", icon: LayoutDashboard, exact: true },
      { to: "/admin/weddings", label: "Wedding registry", icon: HeartHandshake },
    ],
  },
  {
    title: "Vendor operations",
    items: [
      { to: "/admin/vendors", label: "Vendors & verification", icon: Store },
      { to: "/admin/planners", label: "Event planners", icon: Briefcase },
    ],
  },
  {
    title: "Bookings & financials",
    items: [
      { to: "/admin/bookings", label: "Transaction ledger", icon: Wallet },
      { to: "/admin/entitlements", label: "Paid tiers", icon: CreditCard },
    ],
  },
  {
    title: "Platform",
    items: [
      { to: "/admin/categories", label: "Categories & taxonomy", icon: Tags },
      { to: "/admin/content", label: "Pages & content", icon: FileText },
      { to: "/admin/communications", label: "Vendor outreach", icon: MessageSquare },
      { to: "/admin/emails", label: "Delivery & errors", icon: Mail },
      { to: "/admin/admins", label: "Administrators", icon: ShieldCheck },
      { to: "/admin/system", label: "System health & quotas", icon: Activity },
    ],
  },
];

function NavLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      to={item.to as never}
      onClick={onNavigate}
      activeOptions={{ exact: !!item.exact }}
      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      activeProps={{ className: "bg-accent text-foreground font-semibold" }}
    >
      <Icon className="h-4 w-4 shrink-0 text-gold" />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

function DrawerNav({ onNavigate }: { onNavigate: () => void }) {
  return (
    <div className="space-y-5 pb-8">
      <div className="rounded-2xl bg-gradient-emerald p-4 text-primary-foreground">
        <p className="text-[10px] uppercase tracking-[0.2em] text-gold">Platform</p>
        <p className="font-display text-xl font-semibold">Admin control room</p>
        <p className="mt-1 text-xs opacity-85">Moderation, analytics, taxonomy and quotas in one place.</p>
      </div>
      {ADMIN_NAV.map((group) => (
        <div key={group.title}>
          <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{group.title}</p>
          <div className="space-y-0.5">
            {group.items.map((item) => <NavLink key={item.to} item={item} onNavigate={onNavigate} />)}
          </div>
        </div>
      ))}
      <div className="border-t border-border pt-4">
        <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Preview as</p>
        <NavLink item={{ to: "/plans", label: "Couple view", icon: HeartHandshake }} onNavigate={onNavigate} />
        <NavLink item={{ to: "/vendor", label: "Vendor studio", icon: Store }} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const clean = term.trim().replace(/[,()%]/g, " ");
  const results = useQuery({
    queryKey: ["admin-search", clean],
    enabled: open && clean.length >= 2,
    queryFn: async () => {
      const [vendors, plans, people] = await Promise.all([
        supabase.from("vendors").select("id, business_name, categories, status").ilike("business_name", `%${clean}%`).limit(5),
        supabase.from("wedding_plans").select("id, couple_names, hashtag, wedding_date, status").or(`couple_names.ilike.%${clean}%,hashtag.ilike.%${clean}%`).limit(5),
        supabase.from("profiles").select("id, full_name, city, state").ilike("full_name", `%${clean}%`).limit(5),
      ]);
      return { vendors: vendors.data ?? [], plans: plans.data ?? [], people: people.data ?? [] };
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2 text-primary-foreground hover:bg-primary-foreground/10">
          <Search className="h-4 w-4" /> <span className="hidden text-xs sm:inline">Search platform</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Search the platform</DialogTitle>
          <DialogDescription>Vendors by business name, couples by name or hashtag, people by profile name.</DialogDescription>
        </DialogHeader>
        <Input autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. Zircon, #TundeAndSimi, Adebayo" />
        {clean.length < 2 && <p className="text-sm text-muted-foreground">Type at least two characters.</p>}
        {results.isFetching && <p className="text-sm text-muted-foreground">Searching…</p>}
        {clean.length >= 2 && results.data && (
          <div className="space-y-4 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gold">Vendors</p>
              {results.data.vendors.length === 0 && <p className="text-muted-foreground">No vendors matched.</p>}
              {results.data.vendors.map((v) => (
                <Link key={v.id} to="/admin/vendors" search={{ q: v.business_name }} onClick={() => setOpen(false)} className="mt-1 block rounded-lg px-2 py-1.5 hover:bg-accent">
                  {v.business_name} <span className="text-xs text-muted-foreground">· {v.status} · {(v.categories ?? []).join(", ")}</span>
                </Link>
              ))}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gold">Weddings</p>
              {results.data.plans.length === 0 && <p className="text-muted-foreground">No plans matched.</p>}
              {results.data.plans.map((p) => (
                <Link key={p.id} to="/admin/weddings" search={{ q: p.couple_names }} onClick={() => setOpen(false)} className="mt-1 block rounded-lg px-2 py-1.5 hover:bg-accent">
                  {p.couple_names} <span className="text-xs text-muted-foreground">· {niceDate(p.wedding_date)} · {p.status}</span>
                </Link>
              ))}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gold">People</p>
              {results.data.people.length === 0 && <p className="text-muted-foreground">No profiles matched.</p>}
              {results.data.people.map((p) => (
                <p key={p.id} className="mt-1 px-2 py-1.5">{p.full_name ?? "Unnamed"} <span className="text-xs text-muted-foreground">· {[p.city, p.state].filter(Boolean).join(", ")}</span></p>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ExportButton() {
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    const { data } = await supabase
      .from("vendors")
      .select(`business_name, categories, status, city, state, created_at, ${VENDOR_CONTACT_SELECT}`)
      .order("business_name");
    setBusy(false);
    downloadCsv(
      "9ja-vendors.csv",
      ["Business", "Categories", "Status", "City", "State", "Phone", "Joined"],
      (data ?? []).map((v) => [v.business_name, (v.categories ?? []).join(" | "), v.status, v.city, v.state, vendorPhone(v), v.created_at]),
    );
  }
  return (
    <Button variant="ghost" size="sm" onClick={run} disabled={busy} className="gap-2 text-primary-foreground hover:bg-primary-foreground/10">
      <Download className="h-4 w-4" /> <span className="hidden text-xs lg:inline">{busy ? "Exporting…" : "Export CSV"}</span>
    </Button>
  );
}

function ProfileMenu() {
  const { user, roles } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} aria-label="Admin account menu" className="flex items-center gap-1.5 rounded-full border border-primary-foreground/25 px-2 py-1 hover:bg-primary-foreground/10">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-gold text-[11px] font-bold text-gold-foreground">{(user?.email ?? "A")[0]?.toUpperCase()}</span>
        <ChevronDown className="h-3.5 w-3.5 opacity-80" />
      </button>
      {open && (
        <>
          <button className="fixed inset-0 z-40 cursor-default" aria-hidden="true" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-lg">
            <div className="border-b border-border px-4 py-3">
              <p className="truncate text-sm font-medium">{user?.email}</p>
              <p className="text-xs text-muted-foreground">Super admin · {roles.join(", ")}</p>
            </div>
            <div className="p-1 text-sm">
              <Link to="/plans" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-accent">Preview as couple</Link>
              <Link to="/vendor" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-accent">Preview as vendor</Link>
              <Link to="/admin/system" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-accent">System health</Link>
              <button onClick={signOut} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-accent">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Chrome for the platform admin portal. Couples and vendors never see this shell. */
export function AdminShell({ children }: { children?: ReactNode }) {
  const [menu, setMenu] = useState(false);
  return (
    <Sheet open={menu} onOpenChange={setMenu}>
      <div className="min-h-screen bg-background">
        <header className="sticky top-0 z-30 border-b border-black/10 bg-gradient-emerald text-primary-foreground">
          <div className="flex h-16 items-center gap-2 px-3 md:px-5">
            <Button variant="ghost" size="icon" aria-label="Open admin menu" onClick={() => setMenu(true)} className="text-primary-foreground hover:bg-primary-foreground/10">
              <Menu className="h-5 w-5" />
            </Button>
            <Link to="/admin" className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-gold font-display text-base font-bold text-gold-foreground">9</span>
              <span className="hidden font-display text-lg font-semibold leading-none sm:block">
                9Ja <span className="text-gold">Wedding</span> Planner
              </span>
            </Link>
            <span className="rounded-full border border-gold/50 bg-gold/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold">Super Admin</span>
            <div className="ml-auto flex items-center gap-1">
              <GlobalSearch />
              <Link to="/admin/categories" className="hidden rounded-full p-2 hover:bg-primary-foreground/10 md:block" aria-label="Add category">
                <Plus className="h-4 w-4" />
              </Link>
              <Link to="/admin/system" className="hidden rounded-full p-2 hover:bg-primary-foreground/10 md:block" aria-label="Broadcast a notification">
                <Megaphone className="h-4 w-4" />
              </Link>
              <ExportButton />
              <Link to="/admin/system" aria-label="Admin settings" className="rounded-full p-2 hover:bg-primary-foreground/10">
                <Settings className="h-4 w-4" />
              </Link>
              <ProfileMenu />
            </div>
          </div>
        </header>
        <SheetContent side="left" className="w-[min(20rem,90vw)] overflow-y-auto p-4 pt-6">
          <SheetHeader className="mb-4 text-left">
            <SheetTitle className="font-display text-lg">Platform admin</SheetTitle>
            <SheetDescription>Vendor operations, weddings, financials and system health.</SheetDescription>
          </SheetHeader>
          <DrawerNav onNavigate={() => setMenu(false)} />
        </SheetContent>
        <main className="pb-12">{children ?? <Outlet />}</main>
      </div>
    </Sheet>
  );
}

export function AdminPage({ title, subtitle, children, actions }: { title: string; subtitle?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">Admin portal</p>
          <h1 className="text-3xl font-semibold md:text-4xl">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {actions}
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}
