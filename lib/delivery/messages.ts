import type { Quote } from "./quote";

export const CUSTOM_QUOTE_MESSAGE = "Call for a custom quote: (352) 528-1255";

export function quoteMessage(q: Quote): string {
  switch (q.kind) {
    case "qualified":
      return `Your order qualifies for Zone ${q.zone} delivery. Delivery fee: $${q.feeDollars}.`;
    case "below_minimum":
      return `Zone ${q.zone} delivery is $${q.feeDollars}. Add ${q.shortfall} more ${q.baleType} bale${q.shortfall === 1 ? "" : "s"} to qualify.`;
    case "custom_quote":
      return CUSTOM_QUOTE_MESSAGE;
    case "unknown_zip":
      return `We don't have delivery pricing for ZIP ${q.zip} yet. ${CUSTOM_QUOTE_MESSAGE}.`;
    default: {
      const _exhaustive: never = q;
      return _exhaustive;
    }
  }
}
