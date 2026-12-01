import { lookupMilesTenths } from "./zips";
import { zoneForTenths, type BaleType } from "./zones";

export type Quote =
  | { kind: "qualified"; zone: 1 | 2; feeDollars: 40 | 55; minimum: number }
  | { kind: "below_minimum"; zone: 1 | 2; feeDollars: 40 | 55; minimum: number; shortfall: number; baleType: BaleType }
  | { kind: "custom_quote" }
  | { kind: "unknown_zip"; zip: string };

export function quoteDelivery(input: { zip: string; baleType: BaleType; bales: number }): Quote {
  const tenths = lookupMilesTenths(input.zip);
  if (tenths === undefined) return { kind: "unknown_zip", zip: input.zip };

  const zone = zoneForTenths(tenths);
  if (zone === null) return { kind: "custom_quote" };

  const minimum = zone.minimum[input.baleType];
  if (input.bales < minimum) {
    return {
      kind: "below_minimum",
      zone: zone.id,
      feeDollars: zone.feeDollars,
      minimum,
      shortfall: minimum - input.bales,
      baleType: input.baleType,
    };
  }
  return { kind: "qualified", zone: zone.id, feeDollars: zone.feeDollars, minimum };
}
