import { describe, it, expect } from 'vitest';
import {
  detectPii,
  maskValue,
  redactAll,
  redactSingle,
  mergePiiFindings,
} from '../src/lib/pii.js';

describe('detectPii', () => {
  describe('email (5+ positive, 5+ negative)', () => {
    const positives = [
      'Reach out at alice@example.com',
      'Support: test.user+tag@company.co.in',
      'Mail a_b-c@sub.domain.org now',
      'Contact info99@mail.io',
      'admin@service.tech please',
    ];
    it.each(positives)('detects email in %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'email')).toBe(true);
    });

    const negatives = [
      'Ping @handle on social',
      'user@localhost has no TLD',
      'plain text without address',
      'foo@bar.c single char TLD',
      'missinglocal@.example.com',
    ];
    it.each(negatives)('ignores non-email %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'email')).toBe(false);
    });
  });

  describe('phone-in (5+ positive, 5+ negative)', () => {
    const positives = [
      'Call +91 98765 43210',
      'Phone: +91-8765432109',
      'Mobile 07890123456',
      'Number is 6123456789',
      'Reach me at 987-654-3210',
    ];
    it.each(positives)('detects Indian phone in %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'phone-in')).toBe(true);
    });

    const negatives = [
      'Starts with 5: 5123456789',
      'Starts with 1: 1234567890',
      'Too short: 987654321',
      'Starts with 4: 4987654321',
      'Code 0000000000 invalid',
    ];
    it.each(negatives)('ignores invalid phone %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'phone-in')).toBe(false);
    });
  });

  describe('aadhaar (5+ positive, 5+ negative)', () => {
    const positives = [
      'Aadhaar: 234567890124',
      'ID 3456 7890 1238',
      '4567-8901-2341 verified',
      'No: 567890123458',
      '8901 2345 6784',
    ];
    it.each(positives)('detects valid Aadhaar in %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'aadhaar')).toBe(true);
    });

    const negatives = [
      'Invalid checksum: 234567890125',
      'Starts with 1: 123456789012',
      'Starts with 0: 012345678901',
      'Bad check digit: 3456 7890 1239',
      'Too short: 23456789012',
    ];
    it.each(negatives)('rejects invalid Aadhaar %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'aadhaar')).toBe(false);
    });
  });

  describe('pan (5+ positive, 5+ negative)', () => {
    const positives = [
      'PAN: ABCDE1234F',
      'Tax ID PQRST5678K',
      'Submit BNZPM2501F today',
      'AAAAA0000A',
      'ZZZZZ9999Z',
    ];
    it.each(positives)('detects PAN in %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'pan')).toBe(true);
    });

    const negatives = [
      'Lowercase abcde1234f',
      'Too short ABCD1234F',
      'Extra digit ABCDE12345F',
      'Digit in prefix AB1DE1234F',
      'Digit at end ABCDE12345',
    ];
    it.each(negatives)('rejects invalid PAN %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'pan')).toBe(false);
    });
  });

  describe('card (5+ positive, 5+ negative)', () => {
    const positives = [
      'Visa: 4111111111111111',
      'Card 4111 1111 1111 1111',
      'Mastercard 5500-0055-5555-5559',
      'Amex 378282246310005',
      'Test 4000000000000002',
    ];
    it.each(positives)('detects Luhn-valid card in %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'card')).toBe(true);
    });

    const negatives = [
      'Bad Luhn: 4111111111111112',
      'Bad Luhn: 5500005555555550',
      'Too short: 411111111111',
      'Bad Luhn: 378282246310006',
      'Bad dashes: 4111-1111-1111-1119',
    ];
    it.each(negatives)('rejects Luhn-invalid card %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'card')).toBe(false);
    });
  });

  describe('ifsc (5+ positive, 5+ negative)', () => {
    const positives = [
      'IFSC: SBIN0001234',
      'Code HDFC0000001',
      'ICIC0006543',
      'UTIB0ABCD12',
      'KKBK0123456',
    ];
    it.each(positives)('detects IFSC in %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'ifsc')).toBe(true);
    });

    const negatives = [
      '5th char non-zero: SBIN1001234',
      'Lowercase: sbin0001234',
      'Too short: SBIN000123',
      'Digit in bank code: SBI10001234',
      'Too long: SBIN00012345',
    ];
    it.each(negatives)('rejects invalid IFSC %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'ifsc')).toBe(false);
    });
  });

  describe('dob (5+ positive, 5+ negative)', () => {
    const positives = [
      'DOB: 15/08/1990',
      'Date of birth: 01-01-2000',
      'Born on 1995-12-31',
      'Birth date 12.04.1988',
      'dob 5/6/92',
    ];
    it.each(positives)('detects DOB in %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'dob')).toBe(true);
    });

    const negatives = [
      'Invoice date: 15/08/2026',
      'Updated on 01-01-2025',
      'Meeting 2026-11-28',
      'DOB pending verification',
      'Born in Bengaluru',
    ];
    it.each(negatives)('ignores non-DOB %s', (text) => {
      expect(detectPii(text).some((f) => f.type === 'dob')).toBe(false);
    });
  });

  it('resolves overlaps by keeping higher-specificity type (Aadhaar beats phone)', () => {
    // 890123456784 is a valid Aadhaar starting with 8, whose first 10 digits look like phone
    const findings = detectPii('ID: 890123456784');
    expect(findings).toHaveLength(1);
    expect(findings[0].type).toBe('aadhaar');
  });
});

describe('maskValue and redaction', () => {
  it('masks email, phone, aadhaar, pan, card, ifsc, dob', () => {
    expect(maskValue({ type: 'email', value: 'test@example.com' })).toBe('t****@example.com');
    expect(maskValue({ type: 'phone-in', value: '+91 98765 43210' })).toBe('****3210');
    expect(maskValue({ type: 'aadhaar', value: '2345 6789 0124' })).toBe('**** **** 0124');
    expect(maskValue({ type: 'pan', value: 'ABCDE1234F' })).toBe('AB***4F');
    expect(maskValue({ type: 'card', value: '4111111111111111' })).toBe('**** **** **** 1111');
    expect(maskValue({ type: 'ifsc', value: 'SBIN0001234' })).toBe('SBIN****');
    expect(maskValue({ type: 'dob', value: '15/08/1990' })).toBe('**/**/****');
  });

  it('redactSingle keeps DOB keyword intact and redacts only date', () => {
    const text = 'DOB: 15/08/1990';
    const findings = detectPii(text);
    expect(redactSingle(text, findings[0])).toBe('DOB: ██████████');
  });

  it('redactAll replaces all matches', () => {
    const text = 'Email: foo@bar.com, PAN: ABCDE1234F';
    const findings = detectPii(text);
    const out = redactAll(text, findings);
    expect(out).not.toContain('foo@bar.com');
    expect(out).not.toContain('ABCDE1234F');
  });

  it('mergePiiFindings deduplicates overlaps with regex priority', () => {
    const text = 'Name: Priya Sharma, Email: priya@example.com';
    const regex = detectPii(text);
    const merged = mergePiiFindings(text, regex, [
      { type: 'name', text: 'Priya Sharma' },
      { type: 'other', text: 'priya@example.com' },
    ]);
    expect(merged.map((m) => m.type)).toEqual(['name', 'email']);
  });
});
