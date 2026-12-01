import { describe, expect, it } from "vitest";
import { CUSTOM_QUOTE_MESSAGE, quoteMessage } from "@/lib/delivery/messages";

describe("quoteMessage", () => {
  it("below minimum, singular", () => {
    expect(
      quoteMessage({ kind: "below_minimum", zone: 1, feeDollars: 40, minimum: 10, shortfall: 1, baleType: "3-string" }),
    ).toBe("Zone 1 delivery is $40. Add 1 more 3-string bale to qualify.");
  });
  it("below minimum, plural", () => {
    expect(
      quoteMessage({ kind: "below_minimum", zone: 2, feeDollars: 55, minimum: 40, shortfall: 39, baleType: "2-string" }),
    ).toBe("Zone 2 delivery is $55. Add 39 more 2-string bales to qualify.");
  });
  it("qualified", () => {
    expect(quoteMessage({ kind: "qualified", zone: 1, feeDollars: 40, minimum: 10 })).toBe(
      "Your order qualifies for Zone 1 delivery. Delivery fee: $40.",
    );
  });
  it("qualified, zone 2", () => {
    expect(quoteMessage({ kind: "qualified", zone: 2, feeDollars: 55, minimum: 25 })).toBe(
      "Your order qualifies for Zone 2 delivery. Delivery fee: $55.",
    );
  });
  it("custom quote is exact", () => {
    expect(quoteMessage({ kind: "custom_quote" })).toBe("Call for a custom quote: (352) 528-1255");
    expect(CUSTOM_QUOTE_MESSAGE).toBe("Call for a custom quote: (352) 528-1255");
  });
  it("unknown zip", () => {
    expect(quoteMessage({ kind: "unknown_zip", zip: "00000" })).toBe(
      "We don't have delivery pricing for ZIP 00000 yet. Call for a custom quote: (352) 528-1255.",
    );
  });
});
