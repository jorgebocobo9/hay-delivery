import { quoteDelivery } from '@/lib/delivery/quote';
import { quoteMessage } from '@/lib/delivery/messages';
import { deliveryRequestSchema, toFieldErrors } from '@/lib/validation';

import { SAVE_FAILED_MESSAGE, type FormValues, type InsertFn, type SubmitState } from './types';

const FIELDS = ['name', 'phone', 'zip', 'baleType', 'bales'] as const;

function readValues(formData: FormData): FormValues {
  const values = {} as FormValues;
  for (const field of FIELDS) {
    const v = formData.get(field);
    values[field] = typeof v === 'string' ? v : '';
  }
  return values;
}

export async function handleDeliveryRequest(formData: FormData, insert: InsertFn): Promise<SubmitState> {
  const values = readValues(formData);

  const parsed = deliveryRequestSchema.safeParse(values);
  if (!parsed.success) {
    return { status: 'invalid', fieldErrors: toFieldErrors(parsed.error), values };
  }
  const { name, phone, zip, baleType, bales } = parsed.data;

  // Fee and zone are always computed here; anything the browser sent is ignored.
  const quote = quoteDelivery({ zip, baleType, bales });

  const honeypot = formData.get('leave_blank');
  const isBot = typeof honeypot === 'string' && honeypot.trim() !== '';

  if (!isBot) {
    try {
      const { error } = await insert({ name, phone, zip, bale_type: baleType, bales });
      if (error) {
        logInsertFailure(error);
        return { status: 'error', message: SAVE_FAILED_MESSAGE, values };
      }
    } catch (error) {
      logInsertFailure(error);
      return { status: 'error', message: SAVE_FAILED_MESSAGE, values };
    }
  }

  return { status: 'saved', quote, message: quoteMessage(quote) };
}

// Log only an error code, never personal data.
function logInsertFailure(error: unknown): void {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String((error as { code: unknown }).code) : 'unknown';
  console.error('delivery_requests insert failed', code);
}
