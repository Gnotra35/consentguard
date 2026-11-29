import { describe, it, expect } from 'vitest';
import { computeRisk } from '../src/lib/risk.js';
import type { PolicyFacts } from '../src/types/index.js';

const baseFacts: PolicyFacts = {
  summary: [],
  dataCollected: [],
  sharedWith: [],
  retention: 'unspecified',
  userRights: [],
  deletionPossible: null,
  sellsData: null,
  sensitiveData: null,
  crossBorder: null,
  grievanceContact: null,
  redFlags: [],
};

describe('computeRisk', () => {
  it('scores 0 for clean policy', () => {
    const result = computeRisk({
      ...baseFacts,
      retention: '1 year',
      deletionPossible: true,
      sellsData: false,
      sensitiveData: false,
      crossBorder: false,
      grievanceContact: 'privacy@example.com',
    });
    expect(result.score).toBe(0);
    expect(result.level).toBe('Low');
  });

  it('adds 25 points for sellsData', () => {
    const result = computeRisk({ ...baseFacts, sellsData: true, deletionPossible: true, grievanceContact: 'x' });
    expect(result.signals.some(s => s.label.includes('Sells'))).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(25);
  });

  it('adds 15 points for unspecified retention', () => {
    const result = computeRisk({ ...baseFacts, deletionPossible: true, grievanceContact: 'x', retention: 'unspecified' });
    expect(result.signals.some(s => s.label.includes('Retention'))).toBe(true);
  });

  it('adds 20 points for no deletion', () => {
    const result = computeRisk({ ...baseFacts, deletionPossible: false, grievanceContact: 'x' });
    expect(result.signals.some(s => s.label.includes('delete'))).toBe(true);
  });

  it('caps at 100', () => {
    const result = computeRisk({
      ...baseFacts,
      sellsData: true,
      sensitiveData: true,
      crossBorder: true,
      grievanceContact: null,
      deletionPossible: false,
      retention: 'unspecified',
    });
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it('classifies Low for score 0-33', () => {
    const result = computeRisk({ ...baseFacts, deletionPossible: true, grievanceContact: 'x', retention: '1 year', sellsData: false, sensitiveData: false, crossBorder: false });
    expect(result.level).toBe('Low');
  });

  it('classifies High for score >= 67', () => {
    const result = computeRisk({
      ...baseFacts,
      sellsData: true,
      sensitiveData: true,
      crossBorder: true,
      grievanceContact: null,
    });
    expect(result.level).toBe('High');
  });

  it('returns contributing signals', () => {
    const result = computeRisk({ ...baseFacts, sellsData: true, deletionPossible: true, grievanceContact: 'x', retention: '1 year' });
    expect(result.signals.length).toBeGreaterThan(0);
    expect(result.signals[0]).toHaveProperty('label');
    expect(result.signals[0]).toHaveProperty('points');
  });
});

