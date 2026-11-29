/**
 * lib/jsonRepair.ts
 * Strips code fences, extracts the first balanced JSON object or array,
 * fixes trailing commas, and parses. On failure returns null.
 */

export function repairJson(raw: string): unknown | null {
  if (!raw || typeof raw !== 'string') return null;

  let s = raw.trim();

  // Strip markdown code fences (```json ... ``` or ``` ... ```)
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();

  // Find the first balanced JSON object or array
  const startObj = s.indexOf('{');
  const startArr = s.indexOf('[');

  let startIdx: number;
  let endChar: string;
  let startChar: string;

  if (startObj === -1 && startArr === -1) return null;

  if (startObj === -1) {
    startIdx = startArr;
    startChar = '[';
    endChar = ']';
  } else if (startArr === -1) {
    startIdx = startObj;
    startChar = '{';
    endChar = '}';
  } else if (startArr < startObj) {
    startIdx = startArr;
    startChar = '[';
    endChar = ']';
  } else {
    startIdx = startObj;
    startChar = '{';
    endChar = '}';
  }

  // Find matching closing bracket
  let depth = 0;
  let inString = false;
  let escaping = false;
  let endIdx = -1;

  for (let i = startIdx; i < s.length; i++) {
    const ch = s[i];
    if (escaping) { escaping = false; continue; }
    if (ch === '\\' && inString) { escaping = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === startChar) depth++;
    if (ch === endChar) {
      depth--;
      if (depth === 0) { endIdx = i; break; }
    }
  }

  if (endIdx === -1) return null;

  let jsonStr = s.slice(startIdx, endIdx + 1);

  // Fix trailing commas before ] or }
  jsonStr = jsonStr.replace(/,\s*([}\]])/g, '$1');

  // Fix single-quoted strings (best effort)
  // Note: this is a heuristic and may fail on complex cases
  jsonStr = jsonStr.replace(/'([^'\\]*)'/g, '"$1"');

  try {
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

/** Extract first JSON value and return typed, or null */
export function parseJson<T>(raw: string): T | null {
  const result = repairJson(raw);
  if (result === null) return null;
  return result as T;
}

