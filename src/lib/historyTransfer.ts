import type { AnalysisResult, RequestDraft } from '../types/index.js';

type HistoryEntries = { analyses: AnalysisResult[]; requests: RequestDraft[] };

export function exportHistoryFile(entries: HistoryEntries): void {
  const file = new Blob([JSON.stringify({ version: 1, ...entries }, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'consentguard-history.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function isHistoryItem(item: unknown): item is Record<string, unknown> {
  return isRecord(item) &&
    typeof item.id === 'string' &&
    typeof item.domain === 'string' &&
    Number.isFinite(item.createdAt) &&
    isRecord(item.meta) &&
    (item.meta.path === 'cloud' || item.meta.path === 'on-device');
}

function isAnalysis(item: unknown): item is AnalysisResult {
  if (!isHistoryItem(item) || typeof item.url !== 'string' ||
      !isRecord(item.risk) || !isRecord(item.facts)) return false;

  const { risk, facts } = item;
  return Number.isFinite(risk.score) &&
    (risk.level === 'Low' || risk.level === 'Medium' || risk.level === 'High') &&
    Array.isArray(risk.signals) &&
    risk.signals.every((signal) =>
      isRecord(signal) && typeof signal.label === 'string' && Number.isFinite(signal.points)) &&
    typeof facts.retention === 'string' &&
    (facts.grievanceContact === null || typeof facts.grievanceContact === 'string') &&
    isTextList(facts.summary) &&
    isTextList(facts.dataCollected) &&
    isTextList(facts.sharedWith) &&
    isTextList(facts.userRights) &&
    isTextList(facts.redFlags);
}

function isRequest(item: unknown): item is RequestDraft {
  return isHistoryItem(item) &&
    typeof item.template === 'string' &&
    ['access', 'correct', 'erase', 'withdraw-consent', 'grievance'].some((type) => type === item.type);
}

export function parseHistoryFile(text: string): HistoryEntries {
  const data: unknown = JSON.parse(text);
  if (!isRecord(data) || data.version !== 1 ||
      !Array.isArray(data.analyses) || !data.analyses.every(isAnalysis) ||
      !Array.isArray(data.requests) || !data.requests.every(isRequest)) {
    throw new Error('Choose a history file exported by ConsentGuard.');
  }
  return { analyses: data.analyses, requests: data.requests };
}
