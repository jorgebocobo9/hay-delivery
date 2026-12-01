import { describe, expect, it } from "vitest";
import { lookupMilesTenths, ZIP_MILES_TENTHS } from "@/lib/delivery/zips";
import { zoneForTenths, type BaleType } from "@/lib/delivery/zones";
import { quoteDelivery } from "@/lib/delivery/quote";

describe("sample ZIP table", () => {
  it("is pinned to the brief's values", () => {
    expect(ZIP_MILES_TENTHS).toEqual({ "32696": 30, "32621": 250, "32669": 251, "34470": 400, "32601": 401 });
  });
  it("32621 (exactly 25.0 miles) is Zone 1", () => {
    expect(quoteDelivery({ zip: "32621", baleType: "3-string", bales: 100 })).toMatchObject({ zone: 1 });
  });
  it("32669 (25.1 miles) is Zone 2", () => {
    expect(quoteDelivery({ zip: "32669", baleType: "3-string", bales: 100 })).toMatchObject({ zone: 2 });
  });
  it("34470 (exactly 40.0 miles) is Zone 2", () => {
    expect(quoteDelivery({ zip: "34470", baleType: "3-string", bales: 100 })).toMatchObject({ zone: 2 });
  });
  it("32601 (40.1 miles) is custom_quote", () => {
    expect(quoteDelivery({ zip: "32601", baleType: "3-string", bales: 100 })).toEqual({ kind: "custom_quote" });
  });
});

describe("zones by ZIP (3-string, 100 bales)", () => {
  it.each([
    ["32696", 1, 40],
    ["32621", 1, 40],
    ["32669", 2, 55],
    ["34470", 2, 55],
  ] as const)("%s -> zone %i, $%i", (zip, zone, feeDollars) => {
    const q = quoteDelivery({ zip, baleType: "3-string", bales: 100 });
    expect(q).toMatchObject({ kind: "qualified", zone, feeDollars });
  });

  it("32601 (over 40.0 miles) -> custom_quote", () => {
    expect(quoteDelivery({ zip: "32601", baleType: "3-string", bales: 100 })).toEqual({ kind: "custom_quote" });
  });
});

describe("zoneForTenths boundaries", () => {
  it.each([
    [0, 1],
    [250, 1],
    [251, 2],
    [400, 2],
  ])("%i tenths -> zone %i", (tenths, id) => {
    expect(zoneForTenths(tenths)?.id).toBe(id);
  });
  it("401 tenths -> null", () => {
    expect(zoneForTenths(401)).toBeNull();
  });
});

describe("minimums at, below and above", () => {
  it.each([
    ["32696", "3-string", 9, 1],
    ["32696", "3-string", 10, 0],
    ["32696", "3-string", 11, 0],
    ["32696", "2-string", 14, 1],
    ["32696", "2-string", 15, 0],
    ["32696", "2-string", 16, 0],
    ["32669", "3-string", 24, 1],
    ["32669", "3-string", 25, 0],
    ["32669", "3-string", 26, 0],
    ["32669", "2-string", 39, 1],
    ["32669", "2-string", 40, 0],
    ["32669", "2-string", 41, 0],
  ] as [string, BaleType, number, number][])("%s %s x%i -> shortfall %i", (zip, baleType, bales, shortfall) => {
    const q = quoteDelivery({ zip, baleType, bales });
    if (shortfall === 0) {
      expect(q.kind).toBe("qualified");
    } else {
      expect(q).toMatchObject({ kind: "below_minimum", shortfall, baleType });
    }
  });

  it("biggest shortfall: zone 2, 2-string, 1 bale", () => {
    expect(quoteDelivery({ zip: "32669", baleType: "2-string", bales: 1 })).toMatchObject({
      kind: "below_minimum",
      zone: 2,
      shortfall: 39,
    });
  });

  it("same order changes with the ZIP", () => {
    expect(quoteDelivery({ zip: "32696", baleType: "3-string", bales: 15 }).kind).toBe("qualified");
    expect(quoteDelivery({ zip: "32669", baleType: "3-string", bales: 15 })).toMatchObject({
      kind: "below_minimum",
      shortfall: 10,
    });
  });

  it("types never combine: 14 two-string at zone 1 is below minimum", () => {
    expect(quoteDelivery({ zip: "32696", baleType: "2-string", bales: 14 })).toMatchObject({
      kind: "below_minimum",
      shortfall: 1,
    });
  });
});

describe("custom_quote and unknown_zip", () => {
  it("custom_quote ignores quantity", () => {
    expect(quoteDelivery({ zip: "32601", baleType: "3-string", bales: 1 })).toEqual({ kind: "custom_quote" });
  });
  it.each(["00000", "99999"])("%s -> unknown_zip", (zip) => {
    expect(quoteDelivery({ zip, baleType: "3-string", bales: 50 })).toEqual({ kind: "unknown_zip", zip });
  });
  it("lookup uses own properties only", () => {
    expect(lookupMilesTenths("toString")).toBeUndefined();
    expect(lookupMilesTenths("__proto__")).toBeUndefined();
  });
});
