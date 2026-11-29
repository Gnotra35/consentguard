/**
 * lib/chunk.ts
 * Splits policy text into overlapping chunks for map-reduce analysis.
 */

const CHARS_PER_TOKEN = 4;
const DEFAULT_MAX_TOKENS = 1500;
const OVERLAP_TOKENS = 100;
const MAX_TOTAL_TOKENS = 20_000;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

export function chunkText(
  text: string,
  maxTokens = DEFAULT_MAX_TOKENS
): { chunks: string[]; truncated: boolean } {
  const maxChars = maxTokens * CHARS_PER_TOKEN;
  const overlapChars = OVERLAP_TOKENS * CHARS_PER_TOKEN;
  const maxTotalChars = MAX_TOTAL_TOKENS * CHARS_PER_TOKEN;

  let truncated = false;
  let workingText = text;

  if (workingText.length > maxTotalChars) {
    workingText = workingText.slice(0, maxTotalChars);
    truncated = true;
  }

  if (workingText.length <= maxChars) {
    return { chunks: [workingText], truncated };
  }

  const chunks: string[] = [];

  // Split on headings and paragraph breaks first
  const sections = workingText
    .split(/\n{2,}|(?=#{1,3}\s)/)
    .filter((s) => s.trim().length > 0);

  let currentChunk = '';

  for (const section of sections) {
    const proposed = currentChunk ? `${currentChunk}\n\n${section}` : section;

    if (proposed.length <= maxChars) {
      currentChunk = proposed;
    } else {
      if (currentChunk) {
        chunks.push(currentChunk);
        // Overlap: keep tail of current chunk at start of next
        const overlap = currentChunk.slice(
          Math.max(0, currentChunk.length - overlapChars)
        );
        currentChunk = overlap ? `${overlap}\n\n${section}` : section;
      } else {
        // Section itself is larger than maxChars – split by characters
        for (let i = 0; i < section.length; i += maxChars - overlapChars) {
          chunks.push(section.slice(i, i + maxChars));
        }
        currentChunk = '';
      }
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk);
  }

  return { chunks, truncated };
}

