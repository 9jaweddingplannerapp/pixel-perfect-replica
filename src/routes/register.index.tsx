import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthShell } from "@/components/auth-shell";
import { RoleCards, RoleNote } from "@/components/register-roles";

export const Route = createFileRoute("/register/")({
  head: () => ({
    meta: [
      { title: "Register — 9Ja Wedding Planner" },
      { name: "description", content: "Join as a couple planning a wedding, or as a wedding vendor or event planner. One account, switchable workspaces." },
      { property: "og:title", content: "Join 9Ja Wedding Planner" },
      { property: "og:description", content: "Register as a couple, or as a wedding vendor or planner." },
    ],
  }),
  component: () => (
    <AuthShell title="Join 9Ja Wedding Planner" subtitle="Choose the workspace you are starting with.">
      <RoleCards />
      <RoleNote />
      <p className="mt-5 text-center text-sm">Already registered? <Link to="/login" className="text-primary underline">Sign in</Link></p>
    </AuthShell>
  ),
});
