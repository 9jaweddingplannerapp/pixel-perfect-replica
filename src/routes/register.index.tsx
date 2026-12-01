import { createFileRoute, Link } from "@tanstack/react-router";
import { Heart, Store, Briefcase } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";

export const Route = createFileRoute("/register/")({
  head: () => ({
    meta: [
      { title: "Register — 9Ja Wedding Planner" },
      { name: "description", content: "Join as a client, a wedding vendor, or an event planner." },
      { property: "og:title", content: "Join 9Ja Wedding Planner" },
      { property: "og:description", content: "Register as a client, a vendor, or an event planner." },
    ],
  }),
  component: () => (
    <AuthShell title="Join 9Ja Wedding Planner" subtitle="How will you use the platform?">
      <div className="grid gap-4">
        <Link to="/register/couple" className="flex items-center gap-4 rounded-2xl border border-border p-5 hover:border-gold">
          <Heart className="h-8 w-8 text-gold" />
          <div><p className="font-display text-2xl">Join as a Client</p><p className="text-sm text-muted-foreground">I'm planning my own wedding</p></div>
        </Link>
        <Link to="/register/vendor" className="flex items-center gap-4 rounded-2xl border border-border p-5 hover:border-gold">
          <Store className="h-8 w-8 text-gold" />
          <div><p className="font-display text-2xl">Join as a Wedding Vendor</p><p className="text-sm text-muted-foreground">Caterer, decorator, photographer, MC, baker…</p></div>
        </Link>
        <Link to="/register/planner" className="flex items-center gap-4 rounded-2xl border border-border p-5 hover:border-gold">
          <Briefcase className="h-8 w-8 text-gold" />
          <div><p className="font-display text-2xl">Join as an Event Planner</p><p className="text-sm text-muted-foreground">I plan weddings for couples, end to end</p></div>
        </Link>
      </div>
      <p className="mt-5 text-center text-sm">Already registered? <Link to="/login" className="text-primary underline">Sign in</Link></p>
    </AuthShell>
  ),
});
