/**
 * lib/pii.ts
 * Pattern-based PII detection for Indian context.
 * detectPii is synchronous and local – never calls the network.
 */

import type { PiiFinding, PiiType } from '../types/index.js';
import { verhoeffCheck } from './verhoeff.js';
import { luhnCheck } from './luhn.js';

interface PatternRule {
  type: PiiType;
  regex: RegExp;
  validate?: (match: string) => boolean;
  priority: number;
  captureOnly?: boolean;
}

// Ordered from highest priority to lowest so overlapping matches resolve cleanly
const PATTERNS: PatternRule[] = [
  // Aadhaar: 12 digits (optional space/dash groups of 4), first digit 2-9, passes Verhoeff
  {
    type: 'aadhaar',
    regex: /\b([2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4})\b/g,
    validate: (m) => verhoeffCheck(m),
    priority: 90,
  },
  // Card: 13-19 digits (spaces/dashes allowed), passes Luhn
  {
    type: 'card',
    regex: /\b(\d(?:[\s-]?\d){12,18})\b/g,
    validate: (m) => luhnCheck(m),
    priority: 85,
  },
  // PAN: 5 uppercase letters, 4 digits, 1 uppercase letter
  {
    type: 'pan',
    regex: /\b([A-Z]{5}[0-9]{4}[A-Z])\b/g,
    priority: 80,
  },
  // IFSC: 4 uppercase letters, 0, 6 alphanumerics
  {
    type: 'ifsc',
    regex: /\b([A-Z]{4}0[A-Z0-9]{6})\b/g,
    priority: 75,
  },
  // Email
  {
    type: 'email',
    regex: /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)*\.[a-zA-Z]{2,})\b/g,
    priority: 70,
  },
  // Indian phone: optional +91 or 0 prefix, 10 digits starting 6-9 (spaces/dashes tolerated)
  {
    type: 'phone-in',
    regex: /(?:\+91[\s-]?|\b0)?([6-9](?:[\s-]?\d){9})\b/g,
    validate: (m) => m.replace(/[\s-]/g, '').length === 10,
    priority: 65,
  },
  // Date of birth near keywords
  {
    type: 'dob',
    regex:
      /\b(?:dob|date of birth|born|birth\s*date)\b[^\d\n]{0,12}(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}[/.-]\d{1,2}[/.-]\d{1,2})/gi,
    priority: 60,
    captureOnly: true,
  },
];

interface InternalFinding extends PiiFinding {
  priority: number;
}

export function detectPii(text: string): PiiFinding[] {
  if (!text) return [];
  const findings: InternalFinding[] = [];

  for (const { type, regex, validate, priority, captureOnly } of PATTERNS) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      const captured = match[1] ?? match[0];
      const value = captureOnly ? captured : match[0];

      // Check validation against the captured value (without +91 / 0 prefix for phone)
      if (validate && !validate(captured)) continue;

      let start = match.index;
      let end = start + match[0].length;
      if (captureOnly && match[1]) {
        const offsetInMatch = match[0].lastIndexOf(match[1]);
        if (offsetInMatch >= 0) {
          start = match.index + offsetInMatch;
          end = start + match[1].length;
        }
      }

      // Overlap resolution: higher-priority patterns run first, skip overlaps
      const hasOverlap = findings.some(
        (f) => start < f.end && end > f.start
      );
      if (hasOverlap) continue;

      const finding: PiiFinding = {
        type,
        value,
        masked: maskValue({ type, value }),
        start,
        end,
        source: 'regex',
      };

      findings.push({ ...finding, priority });
    }
  }

  findings.sort((a, b) => a.start - b.start);

  return findings.map(({ type, value, masked, start, end, source }) => ({
    type,
    value,
    masked,
    start,
    end,
    source,
  }));
}

/** Merge synchronous regex findings with on-device model findings, removing overlaps */
export function mergePiiFindings(
  text: string,
  regexFindings: PiiFinding[],
  modelItems: Array<{ type: string; text: string }>
): PiiFinding[] {
  const merged = [...regexFindings];
  const validTypes = new Set<PiiType>([
    'name',
    'address',
    'email',
    'phone-in',
    'aadhaar',
    'pan',
    'card',
    'ifsc',
    'dob',
    'other',
  ]);

  for (const item of modelItems) {
    const snippet = item.text?.trim();
    if (!snippet || snippet.length < 2) continue;

    let searchFrom = 0;
    while (searchFrom < text.length) {
      const idx = text.indexOf(snippet, searchFrom);
      if (idx === -1) break;
      const start = idx;
      const end = idx + snippet.length;
      searchFrom = end;

      const overlaps = merged.some((f) => start < f.end && end > f.start);
      if (overlaps) continue;

      const mappedType: PiiType = validTypes.has(item.type as PiiType)
        ? (item.type as PiiType)
        : 'other';

      merged.push({
        type: mappedType,
        value: snippet,
        masked: maskValue({
          type: mappedType,
          value: snippet,
        }),
        start,
        end,
        source: 'model',
      });
    }
  }

  merged.sort((a, b) => a.start - b.start);
  return merged;
}

/** Masks a PII value, keeping last 2–4 characters */
export function maskValue(finding: Pick<PiiFinding, 'type' | 'value'>): string {
  const { type, value } = finding;
  const clean = value.replace(/[\s-]/g, '');

  switch (type) {
    case 'email': {
      const [user, domain] = value.split('@');
      if (!domain || !user) return '****';
      return `${user[0]}****@${domain}`;
    }
    case 'phone-in':
      return `****${clean.slice(-4)}`;
    case 'aadhaar':
      return `**** **** ${clean.slice(-4)}`;
    case 'pan':
      return `${value.slice(0, 2)}***${value.slice(-2)}`;
    case 'card':
      return `**** **** **** ${clean.slice(-4)}`;
    case 'ifsc':
      return `${value.slice(0, 4)}****`;
    case 'dob':
      return '**/**/****';
    default:
      if (clean.length <= 2) return '*'.repeat(clean.length);
      return `${clean.slice(0, 1)}${'*'.repeat(Math.max(2, clean.length - 3))}${clean.slice(-2)}`;
  }
}

/** Redacts a single finding from text */
export function redactSingle(text: string, finding: PiiFinding): string {
  const len = Math.max(1, finding.end - finding.start);
  return text.slice(0, finding.start) + '█'.repeat(len) + text.slice(finding.end);
}

/** Redacts all findings from text */
export function redactAll(text: string, findings: PiiFinding[]): string {
  if (findings.length === 0) return text;

  const sorted = [...findings].sort((a, b) => b.start - a.start);
  let result = text;

  for (const finding of sorted) {
    const len = Math.max(1, finding.end - finding.start);
    result = result.slice(0, finding.start) + '█'.repeat(len) + result.slice(finding.end);
  }

  return result;
}
