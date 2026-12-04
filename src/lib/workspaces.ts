/** The three places a signed-in account can be: the couple suite, the vendor studio, admin. */
export type Workspace = "couple" | "vendor" | "admin";

export const WORKSPACE_LABEL: Record<Workspace, string> = {
  couple: "Couple workspace",
  vendor: "Vendor studio",
  admin: "Administrator",
};

/** The landing route for each personal workspace; `admin` is only a stored invitation preference. */
export const WORKSPACE_HOME: Record<"couple" | "vendor", "/plans" | "/vendor"> = {
  couple: "/plans",
  vendor: "/vendor",
};

/** Derived from the URL, so the chrome can never disagree with the page being viewed. */
export function workspaceForPath(pathname: string): Workspace {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return "admin";
  if (pathname === "/vendor" || pathname.startsWith("/vendor/")) return "vendor";
  return "couple";
}

/**
 * Where sign-in should land. A stored preference only wins when the account actually has
 * the role for it, so a preference left over from a removed role cannot dead-end.
 */
export function landingPath(
  roles: readonly string[],
  defaultWorkspace: string | null | undefined,
): "/plans" | "/vendor" | "/admin" {
  // Set by `accept_admin_invitation`; the role check stops a stale preference dead-ending.
  if (defaultWorkspace === "admin" && roles.includes("system_admin")) return "/admin";
  if (defaultWorkspace === "vendor" && roles.includes("vendor")) return "/vendor";
  return "/plans";
}

export type ActivateResult = {
  ok: boolean;
  error?: string;
  vendorId?: string;
  businessName?: string;
  created: boolean;
  planner: boolean;
};

export function readActivateResult(raw: unknown): ActivateResult {
  if (!raw || typeof raw !== "object") return { ok: false, created: false, planner: false };
  const r = raw as Record<string, unknown>;
  return {
    ok: r.ok === true,
    error: typeof r.error === "string" ? r.error : undefined,
    vendorId: typeof r.vendor_id === "string" ? r.vendor_id : undefined,
    businessName: typeof r.business_name === "string" ? r.business_name : undefined,
    created: r.created === true,
    planner: r.planner === true,
  };
}
