// Sample data from the brief, not real distances: road miles in tenths of a mile, keyed by ZIP.
export const ZIP_MILES_TENTHS: Readonly<Record<string, number>> = {
  "32696": 30,
  "32621": 250,
  "32669": 251,
  "34470": 400,
  "32601": 401,
};

export function lookupMilesTenths(zip: string): number | undefined {
  return Object.prototype.hasOwnProperty.call(ZIP_MILES_TENTHS, zip) ? ZIP_MILES_TENTHS[zip] : undefined;
}
