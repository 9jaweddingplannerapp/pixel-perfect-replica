import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type Role = "client" | "vendor" | "system_admin";
type LandingWorkspace = "couple" | "vendor" | "admin";
type AuthState = { user: User | null; roles: Role[]; defaultWorkspace: LandingWorkspace; loading: boolean };

const AuthContext = createContext<AuthState>({ user: null, roles: [], defaultWorkspace: "couple", loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, roles: [], defaultWorkspace: "couple", loading: true });

  useEffect(() => {
    let active = true;
    async function load(user: User | null) {
      if (!user) {
        if (active) setState({ user: null, roles: [], defaultWorkspace: "couple", loading: false });
        return;
      }
      const [{ data }, profile] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase.from("profiles").select("default_workspace").eq("id", user.id).maybeSingle(),
      ]);
      const stored = profile.data?.default_workspace;
      const defaultWorkspace: LandingWorkspace =
        stored === "vendor" ? "vendor" : stored === "admin" ? "admin" : "couple";
      if (active) {
        setState({ user, roles: (data ?? []).map((r) => r.role as Role), defaultWorkspace, loading: false });
      }
    }
    supabase.auth.getSession().then(({ data }) => load(data.session?.user ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setTimeout(() => load(session?.user ?? null), 0);
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  return {
    ...ctx,
    isVendor: ctx.roles.includes("vendor"),
    isAdmin: ctx.roles.includes("system_admin"),
    isClient: ctx.roles.includes("client"),
  };
}

export function homePathFor(roles: Role[]) {
  if (roles.includes("vendor")) return "/vendor" as const;
  return "/plans" as const;
}
