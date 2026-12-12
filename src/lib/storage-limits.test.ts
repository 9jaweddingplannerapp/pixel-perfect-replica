import { describe, expect, it } from "vitest";
import {
  CHAT_IMAGE_BYTES,
  MAX_FILE_BYTES,
  PORTFOLIO_TOTAL_FREE,
  fileQuota,
  folderOf,
  folderQuota,
  mb,
  portfolioTotalQuota,
} from "./storage-limits";

describe("fileQuota", () => {
  it("accepts a normal image and refuses an oversized one", () => {
    expect(fileQuota(2 * 1024 * 1024)).toEqual({ ok: true });
    const big = fileQuota(9 * 1024 * 1024);
    expect(big.ok).toBe(false);
    if (!big.ok) expect(big.reason).toContain("8 MB");
  });

  it("holds chat images to the tighter limit", () => {
    const chat = fileQuota(6 * 1024 * 1024, CHAT_IMAGE_BYTES, "photo.jpg");
    expect(chat.ok).toBe(false);
    if (!chat.ok) expect(chat.reason).toContain("photo.jpg");
  });

  it("refuses an empty file", () => {
    expect(fileQuota(0).ok).toBe(false);
    expect(MAX_FILE_BYTES).toBeGreaterThan(CHAT_IMAGE_BYTES);
  });
});

describe("folderQuota", () => {
  it("refuses once the folder is full", () => {
    expect(folderQuota(39, 40)).toEqual({ ok: true });
    expect(folderQuota(40, 40).ok).toBe(false);
  });
});

describe("portfolioTotalQuota", () => {
  it("caps a free portfolio at the advertised total", () => {
    expect(portfolioTotalQuota(10, 5, false)).toEqual({ ok: true });
    const over = portfolioTotalQuota(10, 6, false);
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.reason).toContain(String(PORTFOLIO_TOTAL_FREE));
  });

  it("lets Pro through", () => {
    expect(portfolioTotalQuota(500, 20, true)).toEqual({ ok: true });
  });
});

describe("folderOf and mb", () => {
  it("reads the first path segment", () => {
    expect(folderOf("booking-1/abc.jpg")).toBe("booking-1");
    expect(folderOf("")).toBe("");
  });

  it("prints a readable size", () => {
    expect(mb(8 * 1024 * 1024)).toBe("8");
    expect(mb(1.5 * 1024 * 1024)).toBe("1.5");
  });
});
