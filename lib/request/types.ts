import type { Quote } from '@/lib/delivery/quote';
import type { BaleType } from '@/lib/delivery/zones';
import type { FieldErrors } from '@/lib/validation';

export type FormValues = Record<'name' | 'phone' | 'zip' | 'baleType' | 'bales', string>;

export type SubmitState =
  | { status: 'idle' }
  | { status: 'invalid'; fieldErrors: FieldErrors; values: FormValues }
  | { status: 'saved'; quote: Quote; message: string }
  | { status: 'error'; message: string; values: FormValues };

export const SAVE_FAILED_MESSAGE =
  "Sorry, we couldn't save your request. Please try again or call (352) 528-1255.";

export type InsertRow = { name: string; phone: string; zip: string; bale_type: BaleType; bales: number };
export type InsertFn = (row: InsertRow) => Promise<{ error: unknown | null }>;
