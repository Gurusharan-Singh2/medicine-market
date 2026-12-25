import { describe, expect, it } from "vitest";
import { DEFAULT_HOME, DEFAULT_THEMES, imageFor, pickTheme } from "../../packages/core/src/storefront";
import { homeSchema, imagePath, sitePath, storefrontSchema } from "../../packages/validation/src";

const at = (iso: string) => new Date(iso);
const auto = { mode: "auto", themes: DEFAULT_THEMES };

describe("festival themes", () => {
  it("follows the dates in Indian time, first and last day included", () => {
    expect(pickTheme(auto, at("2026-12-17T18:29:00Z"))).toBeNull(); // 23:59 on the 17th
    expect(pickTheme(auto, at("2026-12-17T18:31:00Z"))?.id).toBe("christmas"); // 00:01 on the 18th
    expect(pickTheme(auto, at("2026-12-26T18:00:00Z"))?.id).toBe("christmas");
    expect(pickTheme(auto, at("2026-12-26T19:00:00Z"))?.id).toBe("new-year");
    expect(pickTheme(auto, at("2027-05-01T00:00:00Z"))).toBeNull();
  });
  it("can be switched off, fixed to one theme, or disabled one by one", () => {
    const xmas = at("2026-12-25T06:00:00Z");
    expect(pickTheme({ ...auto, mode: "off" }, xmas)).toBeNull();
    expect(pickTheme({ ...auto, mode: "diwali" }, xmas)?.id).toBe("diwali");
    expect(pickTheme({ mode: "auto", themes: DEFAULT_THEMES.map((t) => ({ ...t, enabled: false })) }, xmas)).toBeNull();
  });
  it("shows the theme that started last when dates overlap", () => {
    const long = { ...DEFAULT_THEMES[0]!, id: "season", startsOn: "2026-11-01", endsOn: "2027-01-31" };
    expect(pickTheme({ mode: "auto", themes: [long, ...DEFAULT_THEMES] }, at("2026-12-25T06:00:00Z"))?.id).toBe("christmas");
  });
});

describe("storefront validation", () => {
  it("accepts the defaults", () => {
    expect(storefrontSchema.safeParse(auto).error).toBeUndefined();
    expect(homeSchema.safeParse(DEFAULT_HOME).error).toBeUndefined();
  });
  it("rejects links and pictures from other sites, and anything but a hex colour", () => {
    for (const bad of ["https://evil.test", "//evil.test", "javascript:alert(1)", "medicines"]) expect(sitePath.safeParse(bad).success).toBe(false);
    for (const bad of ["https://evil.test/a.png", "//evil.test/a.png", "/api/v1/files/prescription/1", "/../x.png"]) expect(imagePath.safeParse(bad).success).toBe(false);
    const t = DEFAULT_THEMES[0]!;
    expect(storefrontSchema.safeParse({ mode: "auto", themes: [{ ...t, colors: { ...t.colors, from: "red;}body{display:none" } }] }).success).toBe(false);
    expect(storefrontSchema.safeParse({ mode: "missing", themes: DEFAULT_THEMES }).success).toBe(false);
  });
  it("prefers an uploaded picture over the built-in one", () => {
    expect(imageFor({}, "category:heart-care")).toBe("/categories/heart-care.svg");
    expect(imageFor({ "category:heart-care": "/api/v1/media/media/2026/12/a.webp" }, "category:heart-care")).toContain("/media/");
    expect(imageFor({}, "category:unknown")).toBeNull();
  });
});
