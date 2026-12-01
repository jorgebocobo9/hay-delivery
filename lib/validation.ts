import { z } from 'zod';
import { parsePhoneNumberFromString } from 'libphonenumber-js';

import { BALE_TYPES, type BaleType } from '@/lib/delivery/zones';

const MSG = {
  name: 'Enter your name',
  phone: 'Enter a valid US phone number',
  phoneExtension: 'Please enter a phone number without an extension.',
  zip: 'Enter a 5-digit ZIP code',
  baleType: 'Choose a bale type',
  bales: 'Enter a whole number of bales from 1 to 1,000',
} as const;

const requiredString = (message: string) => z.string({ error: message }).trim();

const phone = requiredString(MSG.phone).transform((value, ctx) => {
  const parsed = parsePhoneNumberFromString(value, 'US');
  // Reject extensions outright: E.164 storage would silently drop them.
  if (parsed?.ext) {
    ctx.issues.push({ code: 'custom', message: MSG.phoneExtension, input: value });
    return z.NEVER;
  }
  if (!parsed || !parsed.isValid() || parsed.country !== 'US') {
    ctx.issues.push({ code: 'custom', message: MSG.phone, input: value });
    return z.NEVER;
  }
  return parsed.number; // E.164
});

const bales = requiredString(MSG.bales)
  .regex(/^\d{1,4}$/, MSG.bales)
  .transform((v) => Number(v))
  .refine((n) => n >= 1 && n <= 1000, MSG.bales);

export const deliveryRequestSchema = z.object({
  name: requiredString(MSG.name).min(1, MSG.name).max(100, MSG.name),
  phone,
  zip: requiredString(MSG.zip).regex(/^\d{5}$/, MSG.zip),
  baleType: z.enum(BALE_TYPES, { error: MSG.baleType }),
  bales,
});

export type DeliveryRequest = z.output<typeof deliveryRequestSchema>;

// Compile-time check: the schema's baleType is exactly BaleType.
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const _baleTypeIsExact: Equal<DeliveryRequest['baleType'], BaleType> = true;
void _baleTypeIsExact;

export const FIELD_NAMES = ['name', 'phone', 'zip', 'baleType', 'bales'] as const;
export type FieldName = (typeof FIELD_NAMES)[number];
export type FieldErrors = Partial<Record<FieldName, string>>;

export function toFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as FieldName | undefined;
    if (key && !(key in errors)) errors[key] = issue.message;
  }
  return errors;
}
