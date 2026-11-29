import { describe, it, expect } from 'vitest';
import { verhoeffCheck } from '../src/lib/verhoeff.js';

describe('verhoeffCheck', () => {
  const validVectors = [
    '234567890124',
    '345678901238',
    '456789012341',
    '567890123458',
    '678901234560',
    '890123456784',
  ];

  it.each(validVectors)('passes valid Verhoeff number %s', (num) => {
    expect(verhoeffCheck(num)).toBe(true);
  });

  it('handles spaces and dashes in valid numbers', () => {
    expect(verhoeffCheck('2345 6789 0124')).toBe(true);
    expect(verhoeffCheck('3456-7890-1238')).toBe(true);
  });

  it('rejects single-digit corruption', () => {
    expect(verhoeffCheck('234567890125')).toBe(false);
    expect(verhoeffCheck('345678901239')).toBe(false);
  });

  it('rejects adjacent digit transposition', () => {
    expect(verhoeffCheck('234567890214')).toBe(false);
  });

  it('rejects non-numeric and empty input', () => {
    expect(verhoeffCheck('ABCDEFGHIJKL')).toBe(false);
    expect(verhoeffCheck('')).toBe(false);
  });
});
