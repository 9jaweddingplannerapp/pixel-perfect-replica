import { describe, it, expect } from "vitest";
import { landingPath, readActivateResult, workspaceForPath } from "./workspaces";

describe("workspaceForPath", () => {
  it("recognises the admin area", () => {
    expect(workspaceForPath("/admin")).toBe("admin");
    expect(workspaceForPath("/admin/vendors")).toBe("admin");
  });

  it("recognises the vendor studio", () => {
    expect(workspaceForPath("/vendor")).toBe("vendor");
    expect(workspaceForPath("/vendor/profile")).toBe("vendor");
  });

  it("treats the planning suite as the couple workspace", () => {
    expect(workspaceForPath("/plans")).toBe("couple");
    expect(workspaceForPath("/plans/abc/budget")).toBe("couple");
    expect(workspaceForPath("/vendors")).toBe("couple");
    expect(workspaceForPath("/settings")).toBe("couple");
    expect(workspaceForPath("/")).toBe("couple");
  });
});

describe("landingPath", () => {
  it("honours a vendor preference when the account has the role", () => {
    expect(landingPath(["vendor"], "vendor")).toBe("/vendor");
  });

  it("ignores a stale vendor preference without the role", () => {
    expect(landingPath(["client"], "vendor")).toBe("/plans");
    expect(landingPath([], "vendor")).toBe("/plans");
  });

  it("defaults to the couple workspace", () => {
    expect(landingPath(["vendor", "client"], "couple")).toBe("/plans");
    expect(landingPath(["vendor"], null)).toBe("/plans");
  });
});

describe("readActivateResult", () => {
  it("reads a freshly created workspace", () => {
    const r = readActivateResult({
      ok: true,
      vendor_id: "v1",
      business_name: "Zircon Events",
      created: true,
      planner: true,
    });
    expect(r).toEqual({ ok: true, error: undefined, vendorId: "v1", businessName: "Zircon Events", created: true, planner: true });
  });

  it("reads an already-active workspace", () => {
    const r = readActivateResult({ ok: true, vendor_id: "v1", business_name: "Gold Catering", created: false, planner: false });
    expect(r.ok).toBe(true);
    expect(r.created).toBe(false);
  });

  it("passes the refusal message through", () => {
    const r = readActivateResult({ ok: false, error: "Enter your business or planner name." });
    expect(r.ok).toBe(false);
    expect(r.error).toContain("business");
  });

  it("treats junk as a failure", () => {
    expect(readActivateResult(null).ok).toBe(false);
    expect(readActivateResult("nope").created).toBe(false);
  });
});
