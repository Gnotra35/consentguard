import { describe, it, expect } from 'vitest';
import { luhnCheck } from '../src/lib/luhn.js';

describe('luhnCheck', () => {
  // Valid card numbers (Luhn-valid test numbers from Stripe/PayPal docs)
  it('passes valid Visa test number', () => {
    expect(luhnCheck('4111111111111111')).toBe(true);
  });

  it('passes valid Mastercard test number', () => {
    expect(luhnCheck('5500005555555559')).toBe(true);
  });

  it('passes valid Amex test number', () => {
    expect(luhnCheck('378282246310005')).toBe(true);
  });

  it('passes number with spaces', () => {
    expect(luhnCheck('4111 1111 1111 1111')).toBe(true);
  });

  it('passes number with dashes', () => {
    expect(luhnCheck('4111-1111-1111-1111')).toBe(true);
  });

  // Invalid numbers
  it('rejects invalid Luhn number', () => {
    expect(luhnCheck('4111111111111112')).toBe(false);
  });

  it('rejects all zeros', () => {
    expect(luhnCheck('0000000000000000')).toBe(false);
  });

  it('rejects too-short number', () => {
    expect(luhnCheck('123456')).toBe(false);
  });

  it('rejects non-numeric', () => {
    expect(luhnCheck('4111abc111111')).toBe(false);
  });

  it('rejects empty string', () => {
    expect(luhnCheck('')).toBe(false);
  });
});

