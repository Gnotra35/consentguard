/**
 * lib/risk.ts
 * Deterministic risk scoring from PolicyFacts.
 * Weights can be overridden by Remote Config (RISK_WEIGHTS_JSON).
 */

import type { PolicyFacts, RiskResult, RiskSignal } from '../types/index.js';

interface RiskWeights {
  sellsData: number;
  retentionUnspecified: number;
  noDeletion: number;
  sensitiveData: number;
  crossBorder: number;
  noGrievance: number;
}

const DEFAULT_WEIGHTS: RiskWeights = {
  sellsData: 25,
  retentionUnspecified: 15,
  noDeletion: 20,
  sensitiveData: 15,
  crossBorder: 10,
  noGrievance: 15,
};

let activeWeights: RiskWeights = { ...DEFAULT_WEIGHTS };

export function setRiskWeights(weights: Partial<RiskWeights>) {
  activeWeights = { ...DEFAULT_WEIGHTS, ...weights };
}

export function computeRisk(facts: PolicyFacts): RiskResult {
  const signals: RiskSignal[] = [];

  if (facts.sellsData === true) {
    signals.push({ label: 'Sells or shares data with advertisers or brokers', points: activeWeights.sellsData });
  }

  const retentionLower = facts.retention.toLowerCase();
  if (
    facts.retention === 'unspecified' ||
    retentionLower.includes('indefinite') ||
    retentionLower.includes('as long as') ||
    retentionLower.includes('unlimited')
  ) {
    signals.push({ label: 'Retention unspecified or indefinite', points: activeWeights.retentionUnspecified });
  }

  if (facts.deletionPossible !== true) {
    signals.push({ label: 'No stated way to delete your data', points: activeWeights.noDeletion });
  }

  if (facts.sensitiveData === true) {
    signals.push({ label: 'Sensitive data collected', points: activeWeights.sensitiveData });
  }

  if (facts.crossBorder === true) {
    signals.push({ label: 'Cross-border data transfer', points: activeWeights.crossBorder });
  }

  if (facts.grievanceContact === null) {
    signals.push({ label: 'No grievance or contact point listed', points: activeWeights.noGrievance });
  }

  const rawScore = signals.reduce((sum, s) => sum + s.points, 0);
  const score = Math.min(rawScore, 100);

  const level: RiskResult['level'] =
    score <= 33 ? 'Low' : score <= 66 ? 'Medium' : 'High';

  return { score, level, signals };
}

