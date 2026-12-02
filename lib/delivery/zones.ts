export const BALE_TYPES = ["2-string", "3-string"] as const;
export type BaleType = (typeof BALE_TYPES)[number];

export type Zone = {
  id: 1 | 2;
  maxTenths: 250 | 400;
  feeDollars: 40 | 55;
  minimum: Record<BaleType, number>;
};

const ZONES: readonly Zone[] = [
  { id: 1, maxTenths: 250, feeDollars: 40, minimum: { "3-string": 10, "2-string": 15 } },
  { id: 2, maxTenths: 400, feeDollars: 55, minimum: { "3-string": 25, "2-string": 40 } },
];

/** Returns the first zone whose limit (inclusive) covers the distance; null = over 40.0 miles. */
export function zoneForTenths(tenths: number): Zone | null {
  return ZONES.find((z) => tenths <= z.maxTenths) ?? null;
}
