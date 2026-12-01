import { describe, expect, it } from 'vitest';
import { deliveryRequestSchema, toFieldErrors } from '@/lib/validation';

const base = {
  name: ' Ann ',
  phone: '(352) 528-1255',
  zip: ' 32696 ',
  baleType: '3-string',
  bales: '12',
};

function errorsFor(overrides: Record<string, unknown>) {
  const input = { ...base, ...overrides };
  for (const k of Object.keys(input)) if (input[k as keyof typeof input] === undefined) delete input[k as keyof typeof input];
  const r = deliveryRequestSchema.safeParse(input);
  return { r, errors: r.success ? {} : toFieldErrors(r.error) };
}

describe('deliveryRequestSchema', () => {
  it('normalizes a valid baseline', () => {
    const r = deliveryRequestSchema.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.data).toEqual({
      name: 'Ann',
      phone: '+13525281255',
      zip: '32696',
      baleType: '3-string',
      bales: 12,
    });
  });

  it.each(['352.528.1255', '3525281255', '+1 352 528 1255', '1-352-528-1255'])(
    'accepts phone %s',
    (phone) => {
      const r = deliveryRequestSchema.safeParse({ ...base, phone });
      expect(r.success).toBe(true);
      expect(r.data?.phone).toBe('+13525281255');
    },
  );

  it.each(['', '123', '052-528-1255', '(416) 234-5678', '+44 20 7946 0958'])(
    'rejects phone %j',
    (phone) => {
      const { r, errors } = errorsFor({ phone });
      expect(r.success).toBe(false);
      expect(errors.phone).toBe('Enter a valid US phone number');
    },
  );

  it.each(['352-555-0123 x5', '(352) 528-1255 x5', '352-528-1255 ext. 12', '352.528.1255 extension 7'])(
    'rejects phone with an extension %j',
    (phone) => {
      const { r, errors } = errorsFor({ phone });
      expect(r.success).toBe(false);
      expect(errors.phone).toBe('Please enter a phone number without an extension.');
    },
  );

  it.each(['3269', '32696-1234', '3269a', ''])('rejects zip %j', (zip) => {
    const { r, errors } = errorsFor({ zip });
    expect(r.success).toBe(false);
    expect(errors.zip).toBe('Enter a 5-digit ZIP code');
  });

  it('accepts zip 00000', () => {
    expect(deliveryRequestSchema.safeParse({ ...base, zip: '00000' }).success).toBe(true);
  });

  it.each(['0', '-3', '10.5', '1e1', '', 'abc', '1001'])('rejects bales %j', (bales) => {
    const { r, errors } = errorsFor({ bales });
    expect(r.success).toBe(false);
    expect(errors.bales).toBe('Enter a whole number of bales from 1 to 1,000');
  });

  it.each([
    ['1', 1],
    ['1000', 1000],
    [' 12 ', 12],
  ])('accepts bales %j', (bales, expected) => {
    const r = deliveryRequestSchema.safeParse({ ...base, bales });
    expect(r.success).toBe(true);
    expect(r.data?.bales).toBe(expected);
  });

  it.each(['2 string', 'two-string', undefined])('rejects baleType %j', (baleType) => {
    const { r, errors } = errorsFor({ baleType });
    expect(r.success).toBe(false);
    expect(errors.baleType).toBe('Choose a bale type');
  });

  it.each(['2-string', '3-string'])('accepts baleType %s', (baleType) => {
    expect(deliveryRequestSchema.safeParse({ ...base, baleType }).success).toBe(true);
  });

  it.each(['   ', 'a'.repeat(101)])('rejects name %j', (name) => {
    const { r, errors } = errorsFor({ name });
    expect(r.success).toBe(false);
    expect(errors.name).toBe('Enter your name');
  });

  it('accepts a name of exactly 100 characters', () => {
    expect(deliveryRequestSchema.safeParse({ ...base, name: 'a'.repeat(100) }).success).toBe(true);
  });

  it.each(["O'Brien", 'José'])('accepts name %s', (name) => {
    const r = deliveryRequestSchema.safeParse({ ...base, name });
    expect(r.success).toBe(true);
    expect(r.data?.name).toBe(name);
  });

  it('reports missing fields under their keys', () => {
    const r = deliveryRequestSchema.safeParse({});
    expect(r.success).toBe(false);
    expect(Object.keys(toFieldErrors(r.error!)).sort()).toEqual(
      ['baleType', 'bales', 'name', 'phone', 'zip'],
    );
  });

  it('strips unknown keys', () => {
    const r = deliveryRequestSchema.safeParse({ ...base, fee: 0, zone: 1 });
    expect(r.success).toBe(true);
    expect(r.data).not.toHaveProperty('fee');
    expect(r.data).not.toHaveProperty('zone');
  });
});
