import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { quoteMessage } from '@/lib/delivery/messages';
import { handleDeliveryRequest } from '@/lib/request/handle';
import { SAVE_FAILED_MESSAGE } from '@/lib/request/types';

function form(overrides: Record<string, string> = {}): FormData {
  const base: Record<string, string> = {
    name: 'Pat Farmer',
    phone: '(352) 528-1255',
    zip: '32696',
    baleType: '3-string',
    bales: '12',
    leave_blank: '',
  };
  const fd = new FormData();
  for (const [k, v] of Object.entries({ ...base, ...overrides })) fd.set(k, v);
  return fd;
}

const ok = () => vi.fn().mockResolvedValue({ error: null });

describe('handleDeliveryRequest', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('saves a qualifying request with exactly the stored columns', async () => {
    const insert = ok();
    const state = await handleDeliveryRequest(form(), insert);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith({
      name: 'Pat Farmer',
      phone: '+13525281255',
      zip: '32696',
      bale_type: '3-string',
      bales: 12,
    });
    expect(state.status).toBe('saved');
    if (state.status !== 'saved') throw new Error('unreachable');
    expect(state.quote.kind).toBe('qualified');
    expect(state.message).toBe(quoteMessage(state.quote));
  });

  it.each([
    ['below_minimum', { bales: '3' }],
    ['custom_quote', { zip: '32601' }],
    ['unknown_zip', { zip: '99999' }],
  ])('still saves a %s request', async (kind, overrides) => {
    const insert = ok();
    const state = await handleDeliveryRequest(form(overrides), insert);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(state.status).toBe('saved');
    if (state.status !== 'saved') throw new Error('unreachable');
    expect(state.quote.kind).toBe(kind);
  });

  it('returns field errors and echoes raw values without inserting when invalid', async () => {
    const insert = ok();
    const state = await handleDeliveryRequest(form({ name: '', zip: '12', bales: 'abc' }), insert);
    expect(insert).not.toHaveBeenCalled();
    expect(state.status).toBe('invalid');
    if (state.status !== 'invalid') throw new Error('unreachable');
    expect(Object.keys(state.fieldErrors).sort()).toEqual(['bales', 'name', 'zip']);
    expect(state.values).toEqual({
      name: '',
      phone: '(352) 528-1255',
      zip: '12',
      baleType: '3-string',
      bales: 'abc',
    });
  });

  it('returns the save-failed error when insert resolves with an error', async () => {
    const insert = vi.fn().mockResolvedValue({ error: { code: '42501' } });
    const state = await handleDeliveryRequest(form(), insert);
    expect(console.error).toHaveBeenCalledWith('delivery_requests insert failed', '42501');
    expect(state.status).toBe('error');
    if (state.status !== 'error') throw new Error('unreachable');
    expect(state.message).toBe(SAVE_FAILED_MESSAGE);
    expect('quote' in state).toBe(false);
    expect(state.values.name).toBe('Pat Farmer');
  });

  it('returns the same error when insert throws', async () => {
    const insert = vi.fn().mockRejectedValue(new Error('network'));
    const state = await handleDeliveryRequest(form(), insert);
    expect(console.error).toHaveBeenCalledWith('delivery_requests insert failed', 'unknown');
    expect(state.status).toBe('error');
    if (state.status !== 'error') throw new Error('unreachable');
    expect(state.message).toBe(SAVE_FAILED_MESSAGE);
    expect('quote' in state).toBe(false);
    expect(state.values.name).toBe('Pat Farmer');
  });

  it('skips the insert but responds exactly as a normal save when the honeypot is filled', async () => {
    const normal = await handleDeliveryRequest(form(), ok());
    const insert = ok();
    const state = await handleDeliveryRequest(form({ leave_blank: 'spam' }), insert);
    expect(insert).not.toHaveBeenCalled();
    expect(state).toEqual(normal);
    if (state.status !== 'saved' || normal.status !== 'saved') throw new Error('unreachable');
    expect(state.quote.kind).toBe(normal.quote.kind);
    expect(state.message).toBe(normal.message);
  });

  it('ignores a company field and still saves without it in the row', async () => {
    const insert = ok();
    const state = await handleDeliveryRequest(form({ company: 'Acme' }), insert);
    expect(state.status).toBe('saved');
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0][0]).not.toHaveProperty('company');
  });

  it('ignores forged fee and zone fields', async () => {
    const insert = ok();
    const state = await handleDeliveryRequest(form({ fee: '0', zone: '1', zip: '34470', bales: '30' }), insert);
    const row = insert.mock.calls[0][0];
    expect(row).not.toHaveProperty('fee');
    expect(row).not.toHaveProperty('zone');
    expect(Object.keys(row).sort()).toEqual(['bale_type', 'bales', 'name', 'phone', 'zip']);
    if (state.status !== 'saved') throw new Error('unreachable');
    expect(state.quote).toMatchObject({ kind: 'qualified', zone: 2, feeDollars: 55 });
  });
});
