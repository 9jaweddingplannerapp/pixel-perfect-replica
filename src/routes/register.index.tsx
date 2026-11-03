import { createFileRoute, Link } from "@tanstack/react-router";
import { Heart, Store } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";

export const Route = createFileRoute("/register/")({
  head: () => ({
    meta: [
      { title: "Register — 9Ja Wedding Planner" },
      { name: "description", content: "Join as a client to plan your wedding, or as a vendor to offer your services." },
      { property: "og:title", content: "Join 9Ja Wedding Planner" },
      { property: "og:description", content: "Register as a client or a vendor." },
    ],
  }),
  component: () => (
    <AuthShell title="Join 9Ja Wedding Planner" subtitle="How will you use the platform?">
      <div className="grid gap-4">
        <Link to="/register/couple" className="flex items-center gap-4 rounded-2xl border border-border p-5 hover:border-gold">
          <Heart className="h-8 w-8 text-gold" />
          <div><p className="font-display text-2xl">Join as a Client</p><p className="text-sm text-muted-foreground">I'm planning a wedding</p></div>
        </Link>
        <Link to="/register/vendor" className="flex items-center gap-4 rounded-2xl border border-border p-5 hover:border-gold">
          <Store className="h-8 w-8 text-gold" />
          <div><p className="font-display text-2xl">Join as a Vendor</p><p className="text-sm text-muted-foreground">I offer wedding services</p></div>
        </Link>
      </div>
      <p className="mt-5 text-center text-sm">Already registered? <Link to="/login" className="text-primary underline">Sign in</Link></p>
    </AuthShell>
  ),
});
