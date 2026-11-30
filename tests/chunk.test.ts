import { describe, it, expect } from 'vitest';
import { chunkText, estimateTokens } from '../src/lib/chunk.js';

describe('estimateTokens', () => {
  it('approximates tokens as chars/4', () => {
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('a'.repeat(400))).toBe(100);
  });
});

describe('chunkText', () => {
  it('returns single chunk for short text', () => {
    const { chunks, truncated } = chunkText('Short text', 1500);
    expect(chunks).toHaveLength(1);
    expect(truncated).toBe(false);
  });

  it('splits long text into multiple chunks', () => {
    const longText = 'a'.repeat(10000); // 2500 tokens
    const { chunks } = chunkText(longText, 500);
    expect(chunks.length).toBeGreaterThan(1);
  });

  it('marks truncated when text exceeds MAX_TOTAL_TOKENS', () => {
    const veryLong = 'a'.repeat(200000); // 50000 tokens > 20000 max
    const { truncated } = chunkText(veryLong, 1500);
    expect(truncated).toBe(true);
  });

  it('chunks respect paragraph boundaries', () => {
    const paras = Array.from({ length: 20 }, (_, i) => `Paragraph ${i + 1} with some content.`).join('\n\n');
    const { chunks } = chunkText(paras, 50); // very small chunks
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach((chunk) => {
      expect(chunk.length).toBeLessThanOrEqual(50 * 4);
    });
  });

  it('fits a long paragraph following a short one into the budget without losing its end', () => {
    const longParagraph = 'a'.repeat(750) + 'Last sentence.';
    const { chunks } = chunkText(`Intro\n\n${longParagraph}`, 50);

    expect(chunks[0]).toBe('Intro');
    expect(chunks.every((chunk) => chunk.length <= 200)).toBe(true);
    expect(chunks.at(-1)).toMatch(/Last sentence\.$/);
  });
});

