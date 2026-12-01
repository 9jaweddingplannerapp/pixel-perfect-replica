import { Link } from "@tanstack/react-router";
import { Briefcase, Check, Heart, Lightbulb, Store, type LucideIcon } from "lucide-react";

export type RoleKey = "couple" | "planner" | "vendor";

type RoleOption = {
  key: RoleKey;
  to: string;
  tab: string;
  title: string;
  tagline: string;
  unlocks: string[];
  icon: LucideIcon;
};

/** One source of truth for the three sign-up journeys, shared by the hub and every form. */
export const ROLE_OPTIONS: RoleOption[] = [
  {
    key: "couple",
    to: "/register/couple",
    tab: "Couple",
    title: "Couple (Client)",
    tagline: "I am planning my own wedding",
    unlocks: ["Budget, countdown & checklist", "Guests, RSVPs & Aso Ebi", "Vendor search and booking chats"],
    icon: Heart,
  },
  {
    key: "planner",
    to: "/register/planner",
    tab: "Event Planner",
    title: "Event Planner",
    tagline: "I plan weddings for clients",
    unlocks: ["Multiple client wedding plans", "Handover codes for couples", "Vendor coordination & budgets"],
    icon: Briefcase,
  },
  {
    key: "vendor",
    to: "/register/vendor",
    tab: "Wedding Vendor",
    title: "Wedding Vendor",
    tagline: "Caterer, MC, photographer, decorator…",
    unlocks: ["Public portfolio & service prices", "Booking requests and calendar", "Client chat and payout details"],
    icon: Store,
  },
];

/** Compact three-way toggle shown on every registration page. */
export function RoleTabs({ current }: { current: RoleKey }) {
  return (
    <div role="tablist" aria-label="Choose your workspace" className="grid grid-cols-3 gap-1.5 rounded-2xl border border-border bg-secondary/40 p-1.5">
      {ROLE_OPTIONS.map((option) => {
        const active = option.key === current;
        const Icon = option.icon;
        return (
          <Link
            key={option.key}
            to={option.to as never}
            role="tab"
            aria-selected={active}
            className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-center text-xs transition-colors ${
              active ? "bg-card font-semibold text-foreground shadow-sm" : "text-muted-foreground hover:bg-card/60"
            }`}
          >
            <Icon className={`h-4 w-4 ${active ? "text-gold" : ""}`} />
            <span className="leading-tight">{option.tab}</span>
          </Link>
        );
      })}
    </div>
  );
}

/** The "this is only your primary workspace" explanation, worded the same everywhere. */
export function RoleNote({ className = "" }: { className?: string }) {
  return (
    <div className={`mt-3 flex gap-2 rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-xs text-muted-foreground ${className}`}>
      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
      <p>
        <strong className="text-foreground">This is your primary workspace when you sign in.</strong> You can switch
        workspaces — for example planning your own wedding while running a vendor business — or activate another role
        later from your profile menu.
      </p>
    </div>
  );
}

/** The hub on /register: the same three paths, with what each one unlocks. */
export function RoleCards() {
  return (
    <div className="grid gap-3">
      {ROLE_OPTIONS.map((option) => {
        const Icon = option.icon;
        return (
          <Link
            key={option.key}
            to={option.to as never}
            className="group rounded-2xl border border-border p-4 transition-colors hover:border-gold hover:bg-secondary/40"
          >
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary">
                <Icon className="h-5 w-5 text-gold" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-xl leading-tight">{option.title}</p>
                <p className="text-sm text-muted-foreground">{option.tagline}</p>
                <ul className="mt-2 space-y-1">
                  {option.unlocks.map((item) => (
                    <li key={item} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
