'use server';

import { handleDeliveryRequest } from '@/lib/request/handle';
import type { SubmitState } from '@/lib/request/types';
import { createAnonClient } from '@/lib/supabase/server';

export async function submitDeliveryRequest(_prev: SubmitState, formData: FormData): Promise<SubmitState> {
  // No .select() after .insert(): anon has no read access.
  return handleDeliveryRequest(formData, async (row) => {
    const { error } = await createAnonClient().from('delivery_requests').insert(row);
    return { error };
  });
}
