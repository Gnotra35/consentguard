import { describe, it, expect } from 'vitest';
import { repairJson, parseJson } from '../src/lib/jsonRepair.js';

describe('repairJson', () => {
  it('parses clean JSON object', () => {
    expect(repairJson('{"key": "value"}')).toEqual({ key: 'value' });
  });

  it('parses clean JSON array', () => {
    expect(repairJson('[1, 2, 3]')).toEqual([1, 2, 3]);
  });

  it('strips markdown code fences', () => {
    expect(repairJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('strips plain code fences', () => {
    expect(repairJson('```\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('removes trailing commas before }', () => {
    expect(repairJson('{"a":1,"b":2,}')).toEqual({ a: 1, b: 2 });
  });

  it('removes trailing commas before ]', () => {
    expect(repairJson('[1,2,3,]')).toEqual([1, 2, 3]);
  });

  it('extracts JSON from surrounding prose', () => {
    const result = repairJson('Here is the result: {"score": 42} as requested.');
    expect(result).toEqual({ score: 42 });
  });

  it('parseJson returns typed object or null', () => {
    expect(parseJson<{ score: number }>('{"score": 42}')).toEqual({ score: 42 });
    expect(parseJson('not valid')).toBeNull();
  });

  it('handles nested objects', () => {
    expect(repairJson('{"outer": {"inner": true}}')).toEqual({ outer: { inner: true } });
  });

  it('returns null for empty string', () => {
    expect(repairJson('')).toBeNull();
  });

  it('returns null for unparseable input', () => {
    expect(repairJson('this is definitely not json at all!!!')).toBeNull();
  });

  it('handles array with trailing comma and prose', () => {
    const result = repairJson('Result: [{"type":"email","text":"foo@bar.com"},]');
    expect(Array.isArray(result)).toBe(true);
  });

  it('extracts first valid JSON when multiple present', () => {
    const result = repairJson('{"a":1} and then {"b":2}');
    expect(result).toEqual({ a: 1 });
  });
});

