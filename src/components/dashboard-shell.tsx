import { useMemo, useState, type ReactNode } from "react";
import { Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  Clock,
  Heart,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Settings2,
  Shirt,
  Sparkles,
  Store,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { NotificationBell } from "@/components/notification-bell";
import { WorkspaceActivation } from "@/components/workspace-activation";
import { WORKSPACE_LABEL, workspaceForPath } from "@/lib/workspaces";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { OFFICIAL_EMAIL, OFFICIAL_EMAIL_HREF, HOTLINE_PLACEHOLDER, SUPPORT_HOURS, getPlatformSocials } from "@/lib/contact";
import { usePlatformSettings } from "@/lib/content";
import { BrandPill } from "@/components/social-brand";
import { daysUntil, niceDate } from "@/lib/ng";

type NavItem = { to: string; label: string; icon: LucideIcon; exact?: boolean };
type NavGroup = { title: string; items: NavItem[] };

export const PLAN_NAV: NavGroup[] = [
  {
    title: "Planning suite",
    items: [
      { to: "/plans/$planId", label: "Overview & countdown", icon: LayoutDashboard, exact: true },
      { to: "/plans/$planId/ai", label: "9ja AI wedding advisor", icon: Sparkles },
      { to: "/plans/$planId/budget", label: "Budget & milestones", icon: Wallet },
      { to: "/plans/$planId/checklist", label: "Checklist", icon: ListChecks },
      { to: "/plans/$planId/guests", label: "Guests, RSVPs & Aso Ebi", icon: Users },
      { to: "/plans/$planId/timeline", label: "Day-of timeline", icon: Clock },
      { to: "/plans/$planId/aso-ebi", label: "Aso Ebi & fabric tracker", icon: Shirt },
    ],
  },
  {
    title: "Vendors & bookings",
    items: [
      { to: "/plans/$planId/vendors", label: "Find vendors", icon: Search },
      { to: "/plans/$planId/bookings", label: "Active bookings & chat", icon: CalendarCheck },
      { to: "/plans/$planId/calendar", label: "Appointments & calendar", icon: CalendarDays },
      { to: "/plans/$planId/messages", label: "Messages inbox", icon: MessageSquare },
    ],
  },
  {
    title: "Documents & handover",
    items: [
      { to: "/plans/$planId/team", label: "Wedding team", icon: UsersRound },
      { to: "/plans/$planId/edit", label: "Plan details & handover", icon: Settings2 },
    ],
  },
];

/** The plan currently open, taken from the URL so the shell always matches the page. */
export function useActivePlanId() {
  const pathname = useLocation({ select: (l) => l.pathname });
  const match = pathname.match(/^\/plans\/([0-9a-f-]{36})(?:\/|$)/i);
  return match?.[1] ?? null;
}

export function useShellPlans() {
  return useQuery({
    queryKey: ["shell-plans"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wedding_plans")
        .select("id, couple_names, hashtag, wedding_date, wedding_type, status, currency, total_budget, amount_paid, city, state")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

function useUnreadMessages() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["unread-messages", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("booking_messages")
        .select("id", { count: "exact", head: true })
        .neq("sender_id", user!.id)
        .is("read_at", null);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

function NavLink({ item, planId, onNavigate, compact }: { item: NavItem; planId: string | null; onNavigate?: () => void; compact?: boolean }) {
  const Icon = item.icon;
  const params = planId ? { planId } : undefined;
  return (
    <Link
      // The list is shared between the drawer and the in-page rail, so the target is built here.
      to={item.to as never}
      params={params as never}
      onClick={onNavigate}
      activeOptions={{ exact: !!item.exact }}
      className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground ${
        compact ? "whitespace-nowrap" : ""
      }`}
      activeProps={{ className: "bg-accent text-foreground font-semibold" }}
    >
      <Icon className="h-4 w-4 shrink-0 text-gold" />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

/** Left rail used inside a wedding plan on wide screens. */
export function PlanSideNav({ planId }: { planId: string }) {
  return (
    <nav className="space-y-5">
      {PLAN_NAV.map((group) => (
        <div key={group.title}>
          <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{group.title}</p>
          <div className="space-y-0.5">
            {group.items.map((item) => (
              <NavLink key={item.to} item={item} planId={planId} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

/** Horizontal chip row used inside a wedding plan on small screens. */
export function PlanChipNav({ planId }: { planId: string }) {
  const items = PLAN_NAV.flatMap((g) => g.items);
  return (
    <nav className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to as never}
            params={{ planId } as never}
            activeOptions={{ exact: !!item.exact }}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground"
            activeProps={{ className: "border-gold bg-gold/15 text-foreground font-semibold" }}
          >
            <Icon className="h-3.5 w-3.5 text-gold" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function PlanSummary() {
  const planId = useActivePlanId();
  const { data: plans } = useShellPlans();
  const plan = plans?.find((p) => p.id === planId) ?? (plans?.length === 1 ? plans[0] : null);
  if (!plan) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
        No wedding plan open yet. Open or create one to see your countdown here.
      </div>
    );
  }
  const days = daysUntil(plan.wedding_date);
  return (
    <div className="rounded-2xl bg-gradient-emerald p-4 text-primary-foreground">
      <p className="text-[10px] uppercase tracking-[0.2em] text-gold">Current wedding</p>
      <p className="font-display text-xl font-semibold leading-tight">{plan.couple_names}</p>
      <p className="text-xs opacity-85">
        {plan.hashtag ? (plan.hashtag.startsWith("#") ? plan.hashtag : `#${plan.hashtag}`) : "No hashtag yet"} · {plan.wedding_type}
      </p>
      <p className="mt-2 text-sm">{niceDate(plan.wedding_date)}</p>
      <p className="font-display text-2xl font-semibold text-gold">
        {days === null ? "Date not set" : days > 0 ? `${days} days to go` : days === 0 ? "Today!" : `${Math.abs(days)} days ago`}
      </p>
    </div>
  );
}

function DrawerNav({ onNavigate }: { onNavigate: () => void }) {
  const { roles, isVendor, isAdmin } = useAuth();
  const planId = useActivePlanId();
  const pathname = useLocation({ select: (l) => l.pathname });
  const workspace = workspaceForPath(pathname);
  const socials = getPlatformSocials(usePlatformSettings().data?.values);
  return (
    <div className="space-y-5 pb-8">
      <div className="rounded-2xl border border-gold/40 bg-gold/10 p-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Viewing</p>
        <p className="font-display text-lg leading-tight">{WORKSPACE_LABEL[workspace]}</p>
        {isVendor && workspace === "vendor" && (
          <Link to="/plans" onClick={onNavigate} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary underline">
            <ArrowLeftRight className="h-3.5 w-3.5" /> Switch to Couple workspace
          </Link>
        )}
        {isVendor && workspace !== "vendor" && (
          <Link to="/vendor" onClick={onNavigate} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary underline">
            <ArrowLeftRight className="h-3.5 w-3.5" /> Switch to Vendor studio
          </Link>
        )}
        {!isVendor && (
          <p className="mt-1 text-xs text-muted-foreground">Planning your own wedding. Add a business workspace from your profile menu.</p>
        )}
      </div>
      <PlanSummary />
      <nav className="space-y-0.5">
        <NavLink item={{ to: "/plans", label: "My wedding plans", icon: LayoutDashboard }} planId={null} onNavigate={onNavigate} />
        <NavLink item={{ to: "/vendors", label: "Find vendors", icon: Search }} planId={null} onNavigate={onNavigate} />
        {isVendor && <NavLink item={{ to: "/vendor", label: "Vendor studio", icon: Store }} planId={null} onNavigate={onNavigate} />}
        {isAdmin && <NavLink item={{ to: "/admin", label: "Admin", icon: Settings }} planId={null} onNavigate={onNavigate} />}
        <NavLink item={{ to: "/settings", label: "Account settings", icon: Settings }} planId={null} onNavigate={onNavigate} />
      </nav>
      {planId && (
        <>
          <div className="border-t border-border pt-4">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">This wedding</p>
            <PlanSideNav planId={planId} />
          </div>
        </>
      )}
      {!planId && (
        <p className="rounded-xl border border-dashed border-border p-3 text-xs text-muted-foreground">
          Open a wedding plan to unlock its checklist, budget, timeline, vendors and messages.
        </p>
      )}
      <div className="border-t border-border pt-4 text-xs text-muted-foreground">
        <p className="font-semibold uppercase tracking-[0.18em] text-gold">Need help?</p>
        <a href={OFFICIAL_EMAIL_HREF} className="mt-1 block break-all underline">{OFFICIAL_EMAIL}</a>
        <p>{SUPPORT_HOURS}</p>
        <p>{HOTLINE_PLACEHOLDER}</p>
        {socials.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {socials.map((s) => (
              <BrandPill key={s.network} network={s.network} label={s.label} href={s.url} />
            ))}
          </div>
        )}
        <p className="mt-2 capitalize">{roles.join(", ") || "couple"} workspace</p>
      </div>
    </div>
  );
}

function PlanSwitcher() {
  const navigate = useNavigate();
  const planId = useActivePlanId();
  const { data: plans } = useShellPlans();
  if (!plans?.length) return null;
  return (
    <label className="relative hidden items-center md:flex">
      <span className="sr-only">Switch wedding plan</span>
      <select
        value={planId ?? ""}
        onChange={(e) => e.target.value && navigate({ to: "/plans/$planId", params: { planId: e.target.value } })}
        className="h-8 max-w-[15rem] appearance-none rounded-full border border-primary-foreground/25 bg-primary-foreground/10 pl-3 pr-8 text-xs text-primary-foreground"
      >
        <option value="" disabled className="bg-card text-foreground">Switch plan…</option>
        {plans.map((p) => (
          <option key={p.id} value={p.id} className="bg-card text-foreground">{p.couple_names}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 opacity-70" />
    </label>
  );
}

function ProfileMenu() {
  const { user, roles, isVendor } = useAuth();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (l) => l.pathname });
  const workspace = workspaceForPath(pathname);
  const [open, setOpen] = useState(false);
  const label = WORKSPACE_LABEL[workspace];
  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-label="Account menu"
        className="flex items-center gap-1.5 rounded-full border border-primary-foreground/25 px-2 py-1 hover:bg-primary-foreground/10"
      >
        <span className="grid h-6 w-6 place-items-center rounded-full bg-gold text-[11px] font-bold text-gold-foreground">
          {(user?.email ?? "9")[0]?.toUpperCase()}
        </span>
        <ChevronDown className="h-3.5 w-3.5 opacity-80" />
      </button>
      {open && (
        <>
          <button className="fixed inset-0 z-40 cursor-default" aria-hidden="true" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-lg">
            <div className="border-b border-border px-4 py-3">
              <p className="truncate text-sm font-medium">{user?.email}</p>
              <p className="text-xs text-muted-foreground">{label} · {roles.join(", ") || "no role yet"}</p>
            </div>
            <div className="p-1 text-sm">
              <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Workspace</p>
              <Link
                to="/plans"
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-accent ${workspace === "couple" ? "font-semibold" : ""}`}
              >
                <Heart className="h-4 w-4 text-gold" /> Couple workspace
                {workspace === "couple" && <span className="ml-auto rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider">Current</span>}
              </Link>
              {isVendor ? (
                <Link
                  to="/vendor"
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-accent ${workspace === "vendor" ? "font-semibold" : ""}`}
                >
                  <Store className="h-4 w-4 text-gold" /> Vendor studio
                  {workspace === "vendor" && <span className="ml-auto rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider">Current</span>}
                </Link>
              ) : (
                <div className="px-1 py-1">
                  <WorkspaceActivation
                    trigger={
                      <Button variant="outline" size="sm" className="w-full justify-start text-xs">
                        <Store className="h-4 w-4" /> List a business / become a planner
                      </Button>
                    }
                  />
                </div>
              )}
              {isVendor && (
                <Link to="/plans/new" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-accent">
                  <Plus className="h-4 w-4 text-gold" /> Plan my own wedding
                </Link>
              )}
              <div className="my-1 border-t border-border" />
              <Link to="/settings" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-accent">Account settings</Link>
              <Link to="/contact" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-accent">Help & support</Link>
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

type Tab = { to: string; label: string; icon: LucideIcon; exact?: boolean; center?: boolean; params?: { planId: string }; search?: Record<string, string>; active?: boolean };

/** Bottom tab bar for phones and small tablets: the five most-used destinations. */
function MobileTabBar() {
  const planId = useActivePlanId();
  const { isVendor } = useAuth();
  const pathname = useLocation({ select: (l) => l.pathname });
  const workspace = workspaceForPath(pathname);
  const locationSearch = useLocation({ select: (l) => l.search }) as { tab?: string } | undefined;
  const activeVendorTab = locationSearch?.tab ?? "bookings";
  const { data: unread = 0 } = useUnreadMessages();
  const { data: plans } = useShellPlans();
  const primaryPlan = plans?.[0];

  // The chat tab always lands on a real inbox: the open plan, the primary plan, or the vendor studio.
  const chatTarget: Tab = planId
    ? { to: "/plans/$planId/messages", params: { planId }, label: "Messages", icon: MessageSquare }
    : isVendor
      ? { to: "/vendor", label: "Messages", icon: MessageSquare }
      : primaryPlan
        ? { to: "/plans/$planId/messages", params: { planId: primaryPlan.id }, label: "Messages", icon: MessageSquare }
        : { to: "/plans", label: "Messages", icon: MessageSquare };

  const tabs: Tab[] = workspace === "vendor"
    ? [
        { to: "/vendor", search: { tab: "bookings" }, label: "Bookings", icon: CalendarCheck, active: activeVendorTab === "bookings" },
        { to: "/vendor", search: { tab: "calendar" }, label: "Calendar", icon: CalendarDays, active: activeVendorTab === "calendar" },
        { to: "/vendor", search: { tab: "payments" }, label: "Payments", icon: Wallet, center: true, active: activeVendorTab === "payments" },
        { to: "/vendor", search: { tab: "services" }, label: "Services", icon: Store, active: activeVendorTab === "services" },
        { to: "/settings", label: "Account", icon: Settings, active: pathname.startsWith("/settings") },
      ]
    : planId
    ? [
        { to: "/plans/$planId", params: { planId }, label: "Overview", icon: LayoutDashboard, exact: true },
        { to: "/plans/$planId/vendors", params: { planId }, label: "Vendors", icon: Search },
        { to: "/plans/$planId/budget", params: { planId }, label: "Budget", icon: Wallet, center: true },
        { to: "/plans/$planId/messages", params: { planId }, label: "Messages", icon: MessageSquare },
        { to: "/settings", label: "Account", icon: Settings },
      ]
    : [
        { to: "/plans", label: "Plans", icon: LayoutDashboard, exact: true },
        { to: "/vendors", label: "Vendors", icon: Search },
        { to: "/plans/new", label: "New plan", icon: Plus, center: true },
        chatTarget,
        { to: "/settings", label: "Account", icon: Settings },
      ];

  return (
    <nav
      aria-label="Workspace shortcut navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="grid grid-cols-5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const showBadge = tab.label === "Messages" && unread > 0;
          return (
            <li key={tab.label} className="flex justify-center">
              <Link
                to={tab.to as never}
                params={tab.params as never}
                search={tab.search as never}
                activeOptions={{ exact: !!tab.exact }}
                className={`relative flex w-full flex-col items-center gap-0.5 px-1 py-2 text-[10px] leading-tight text-muted-foreground ${
                  tab.center ? "-mt-3" : ""
                } ${tab.active ? "text-primary font-semibold" : ""}`}
                activeProps={tab.active === undefined ? { className: "text-primary font-semibold" } : undefined}
              >
                <span className={tab.center ? "relative grid h-12 w-12 place-items-center rounded-full bg-gradient-gold text-gold-foreground shadow-elegant" : "relative"}>
                  <Icon className={tab.center ? "h-6 w-6" : "h-5 w-5"} />
                  {showBadge && (
                    <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  )}
                </span>
                <span className={`max-w-full truncate ${tab.center ? "mt-0.5" : ""}`}>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function DashboardHeader({ onMenu }: { onMenu: () => void }) {
  const planId = useActivePlanId();
  const pathname = useLocation({ select: (l) => l.pathname });
  const { data: unread = 0 } = useUnreadMessages();
  const role = WORKSPACE_LABEL[workspaceForPath(pathname)];
  const initials = "9";
  return (
    <header className="sticky top-0 z-30 border-b border-black/10 bg-gradient-emerald text-primary-foreground">
      <div className="flex h-16 items-center gap-2 px-3 md:px-5">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open workspace menu"
          onClick={onMenu}
          className="text-primary-foreground hover:bg-primary-foreground/10"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <Link to="/plans" className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-gold font-display text-base font-bold text-gold-foreground">{initials}</span>
          <span className="hidden font-display text-lg font-semibold leading-none sm:block">
            9Ja <span className="text-gold">Wedding</span> Planner
          </span>
        </Link>
        <span className="hidden rounded-full border border-gold/40 px-2 py-0.5 text-[10px] uppercase tracking-wider text-gold lg:inline">{role}</span>
        <div className="ml-auto flex items-center gap-1.5">
          <PlanSwitcher />
          {planId && (
            <Button asChild size="sm" variant="gold" className="hidden sm:inline-flex">
              <Link to="/plans/$planId/budget" params={{ planId }}><Plus className="h-3.5 w-3.5" /> Add expense</Link>
            </Button>
          )}
          <Link
            to={planId ? "/plans/$planId/messages" : "/plans"}
            params={planId ? { planId } : undefined}
            aria-label={`Messages${unread ? `, ${unread} unread` : ""}`}
            className="relative grid h-9 w-9 place-items-center rounded-full hover:bg-primary-foreground/10"
          >
            <MessageSquare className="h-5 w-5" />
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-gold-foreground">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>
          <NotificationBell className="text-primary-foreground hover:bg-primary-foreground/10" />
          <ProfileMenu />
        </div>
      </div>
    </header>
  );
}

/** Workspace chrome for every signed-in page: header, hamburger drawer and page body. */
export function DashboardShell({ children }: { children?: ReactNode }) {
  const [menu, setMenu] = useState(false);
  const planId = useActivePlanId();
  const { data: plans } = useShellPlans();
  const planName = useMemo(() => plans?.find((p) => p.id === planId)?.couple_names, [plans, planId]);
  return (
    <Sheet open={menu} onOpenChange={setMenu}>
      <div className="min-h-screen bg-background">
        <DashboardHeader onMenu={() => setMenu(true)} />
        <SheetContent side="left" className="w-[min(20rem,90vw)] overflow-y-auto p-4 pt-6">
          <SheetHeader className="mb-4 text-left">
            <SheetTitle className="font-display text-lg">{planName ?? "Your workspace"}</SheetTitle>
            <SheetDescription>Planning suite, vendors, documents and account.</SheetDescription>
          </SheetHeader>
          <DrawerNav onNavigate={() => setMenu(false)} />
        </SheetContent>
        <main className="pb-[calc(4.25rem+env(safe-area-inset-bottom))] lg:pb-0">{children ?? <Outlet />}</main>
        <MobileTabBar />
      </div>
    </Sheet>
  );
}

/** Hamburger button for pages that need their own header (kept for plan banners). */
export function DrawerTrigger({ label = "Menu" }: { label?: string }) {
  return (
    <SheetTrigger asChild>
      <Button variant="outline" size="sm" aria-label={label}><Menu className="h-4 w-4" /> {label}</Button>
    </SheetTrigger>
  );
}
