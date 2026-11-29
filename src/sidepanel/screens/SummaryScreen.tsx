import { useState, useCallback, useEffect } from 'react';
import { FileText, RefreshCw, Save, Copy, AlertTriangle, Cloud } from 'lucide-react';
import { useAppStore } from '../store.js';
import { EmptyState } from '../components/EmptyState.js';
import { ErrorState } from '../components/ErrorState.js';
import { StepProgress } from '../components/Loading.js';
import { RiskMeter } from '../components/RiskMeter.js';
import { FactAccordion } from '../components/FactAccordion.js';
import { HybridBadge } from '../components/HybridBadge.js';
import { Dialog } from '../components/Dialog.js';
import { useToast } from '../components/Toast.js';
import { analyzePolicy } from '../../lib/analyze.js';
import { CloudConsentRequiredError } from '../../lib/ai.js';
import { saveAnalysis } from '../../lib/db.js';
import { getActiveTab, getPageText } from '../../lib/messaging.js';
import { copy } from '../copy.js';
import type { AnalysisResult } from '../../types/index.js';

type ScreenState =
  | { status: 'idle' }
  | { status: 'loading'; step: number }
  | { status: 'success'; result: AnalysisResult }
  | { status: 'not-policy'; rawText: string; url: string }
  | { status: 'error'; error: string };

const ANALYSIS_STEPS = [copy.step1, copy.step2, copy.step3];

function looksLikePolicy(text: string): boolean {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words < 300) {
    const lower = text.toLowerCase();
    const keywords = ['privacy', 'personal data', 'cookies', 'third party', 'retention', 'grievance'];
    const hits = keywords.filter((kw) => lower.includes(kw)).length;
    return hits >= 3 && words >= 80;
  }
  const lower = text.toLowerCase();
  const keywords = ['privacy', 'data', 'collect', 'personal', 'cookie'];
  return keywords.some((kw) => lower.includes(kw));
}

export function SummaryScreen() {
  const { settings, setSettings, currentAnalysis, setCurrentAnalysis, isOnline } = useAppStore();
  const [state, setState] = useState<ScreenState>(() =>
    currentAnalysis ? { status: 'success', result: currentAnalysis } : { status: 'idle' }
  );
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [consentModalOpen, setConsentModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    textOverride?: string;
    ignorePolicyCheck?: boolean;
    bypassCache?: boolean;
    forceCloud?: boolean;
  } | null>(null);

  const { show: showToast, ToastComponent } = useToast();

  // Keep view synced when user picks an analysis from History
  useEffect(() => {
    if (currentAnalysis && state.status !== 'loading') {
      setState({ status: 'success', result: currentAnalysis });
    }
  }, [currentAnalysis, state.status]);

  const runAnalysis = useCallback(
    async (opts?: {
      textOverride?: string;
      urlOverride?: string;
      ignorePolicyCheck?: boolean;
      bypassCache?: boolean;
      forceCloud?: boolean;
      consentOverride?: boolean;
    }) => {
      setState({ status: 'loading', step: 0 });
      try {
        let pageText: string;
        let url: string;
        let truncatedFromExtractor = false;

        if (opts?.textOverride !== undefined) {
          pageText = opts.textOverride;
          url = opts.urlOverride ?? 'https://pasted-policy.local/';
        } else {
          const tab = await getActiveTab();
          if (!tab) throw new Error('No active browser tab found.');

          const extracted = await getPageText(tab.tabId);
          if (!extracted || !extracted.text.trim()) {
            throw new Error('Could not read readable text from this page.');
          }
          pageText = extracted.text;
          url = extracted.url || tab.url;
          truncatedFromExtractor = extracted.truncated;

          if (!opts?.ignorePolicyCheck && !looksLikePolicy(pageText)) {
            setState({ status: 'not-policy', rawText: pageText, url });
            return;
          }
        }

        const effectiveMode = opts?.forceCloud ? 'cloud-only' : settings.inferenceMode;
        const consent = opts?.consentOverride ?? settings.cloudConsentGiven;

        setState({ status: 'loading', step: 1 });
        const result = await analyzePolicy(pageText, url, {
          mode: effectiveMode,
          cloudConsentGiven: consent,
          bypassCache: opts?.bypassCache ?? false,
          onStep: (step) => setState({ status: 'loading', step }),
        });

        const enrichedResult: AnalysisResult = {
          ...result,
          truncated: Boolean(result.truncated || truncatedFromExtractor),
        };

        setCurrentAnalysis(enrichedResult);
        setState({ status: 'success', result: enrichedResult });
      } catch (err) {
        if (err instanceof CloudConsentRequiredError) {
          setPendingAction({
            textOverride: opts?.textOverride,
            ignorePolicyCheck: opts?.ignorePolicyCheck,
            bypassCache: opts?.bypassCache,
            forceCloud: opts?.forceCloud,
          });
          setConsentModalOpen(true);
          setState(currentAnalysis ? { status: 'success', result: currentAnalysis } : { status: 'idle' });
          return;
        }
        const msg = err instanceof Error ? err.message : copy.genericError;
        setState({ status: 'error', error: msg });
      }
    },
    [currentAnalysis, setCurrentAnalysis, settings.cloudConsentGiven, settings.inferenceMode]
  );

  const handleSave = async () => {
    if (state.status !== 'success') return;
    try {
      await saveAnalysis(state.result);
      showToast(copy.saved);
    } catch {
      showToast(copy.genericError, 'error');
    }
  };

  const handleCopySummary = async () => {
    if (state.status !== 'success') return;
    const { facts, risk, domain } = state.result;
    const text = [
      `${domain} — Risk: ${risk.score}/100 (${risk.level})`,
      '',
      'Summary:',
      ...facts.summary.map((s) => `• ${s}`),
    ].join('\n');
    await navigator.clipboard.writeText(text);
    showToast(copy.copied);
  };

  const confirmCloudConsent = () => {
    setSettings({ cloudConsentGiven: true });
    setConsentModalOpen(false);
    if (pendingAction) {
      const next = pendingAction;
      setPendingAction(null);
      runAnalysis({ ...next, consentOverride: true });
    }
  };

  return (
    <div className="p-4 flex flex-col gap-4">
      {!isOnline && (
        <div className="p-2.5 rounded-input bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 text-caption text-amber-700 dark:text-amber-300">
          {copy.offline}
        </div>
      )}

      {pasteMode ? (
        <div className="flex flex-col gap-3">
          <h2 className="text-subtitle font-semibold text-text">Paste policy text</h2>
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Paste the privacy policy text here..."
            aria-label="Paste policy text"
            className="w-full h-44 p-3 border border-border rounded-input text-body text-text bg-surface resize-none focus:outline-none focus:border-accent"
          />
          <div className="flex gap-2">
            <button
              onClick={() => {
                setPasteMode(false);
                setState({ status: 'idle' });
              }}
              className="flex-1 py-2 border border-border text-muted rounded-input hover:bg-surface"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                const text = pasteText;
                setPasteMode(false);
                runAnalysis({ textOverride: text, ignorePolicyCheck: true });
              }}
              disabled={!pasteText.trim()}
              className="flex-1 py-2 bg-accent text-white rounded-input font-medium hover:opacity-90 disabled:opacity-50"
            >
              Analyze
            </button>
          </div>
        </div>
      ) : state.status === 'idle' ? (
        <EmptyState
          icon={<FileText size={48} />}
          title="Analyze a privacy policy"
          description="Open any privacy policy page and press Analyze."
          action={
            <div className="flex flex-col gap-2 w-full">
              <button
                onClick={() => runAnalysis()}
                className="w-full py-2.5 bg-accent text-white rounded-input font-medium hover:opacity-90 transition-opacity"
              >
                {copy.analyzeCta}
              </button>
              <button
                onClick={() => setPasteMode(true)}
                className="w-full py-2 border border-border text-muted rounded-input font-medium hover:bg-surface transition-colors"
              >
                Paste text instead
              </button>
            </div>
          }
        />
      ) : state.status === 'not-policy' ? (
        <EmptyState
          icon={<AlertTriangle size={44} className="text-risk-med" />}
          title={copy.notPolicy}
          description="The page looks short or missing policy terms. You can still analyze it or paste text manually."
          action={
            <div className="flex flex-col gap-2 w-full">
              <button
                onClick={() =>
                  runAnalysis({
                    textOverride: state.rawText,
                    urlOverride: state.url,
                    ignorePolicyCheck: true,
                  })
                }
                className="w-full py-2.5 bg-accent text-white rounded-input font-medium hover:opacity-90"
              >
                Analyze anyway
              </button>
              <button
                onClick={() => setPasteMode(true)}
                className="w-full py-2 border border-border text-text rounded-input font-medium hover:bg-surface"
              >
                Paste text
              </button>
            </div>
          }
        />
      ) : state.status === 'loading' ? (
        <StepProgress
          steps={
            settings.inferenceMode === 'cloud-only'
              ? [copy.step1, copy.step2cloud, copy.step3]
              : ANALYSIS_STEPS
          }
          current={state.step}
        />
      ) : state.status === 'error' ? (
        <ErrorState error={state.error} onRetry={() => runAnalysis({ bypassCache: true })} />
      ) : (
        <div className="flex flex-col gap-4">
          {/* Site info + Analyze CTA */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-subtitle font-semibold text-text truncate" title={state.result.domain}>
                {state.result.domain}
              </p>
              <p className="text-caption text-muted truncate" title={state.result.url}>
                {state.result.url}
              </p>
            </div>
            <button
              onClick={() => runAnalysis({ bypassCache: true })}
              className="px-3 py-1.5 bg-accent text-white rounded-input text-caption font-medium hover:opacity-90 flex-shrink-0"
            >
              Analyze page
            </button>
          </div>

          {state.result.truncated && (
            <div className="p-2.5 rounded-input bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 text-caption text-amber-800 dark:text-amber-300">
              This policy is very long. Only the first portion was analyzed.
            </div>
          )}

          <div className="bg-surface border border-border rounded-card p-4 flex flex-col items-center">
            <RiskMeter result={state.result.risk} />
          </div>

          {state.result.facts.summary.length > 0 && (
            <div className="bg-surface border border-border rounded-card p-3">
              <p className="text-body font-semibold text-text mb-2">In short</p>
              <ul className="space-y-1.5">
                {state.result.facts.summary.map((s, i) => (
                  <li key={i} className="flex items-start gap-2 text-body text-text">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-accent flex-shrink-0" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <FactAccordion
              title="Data collected"
              items={state.result.facts.dataCollected}
              count={state.result.facts.dataCollected.length}
            />
            <FactAccordion
              title="Shared with"
              items={state.result.facts.sharedWith}
              count={state.result.facts.sharedWith.length}
            />
            <FactAccordion title="Retention" items={[state.result.facts.retention]} />
            <FactAccordion
              title="Your rights"
              items={state.result.facts.userRights}
              count={state.result.facts.userRights.length}
            />
            <FactAccordion
              title="Red flags"
              items={state.result.facts.redFlags}
              count={state.result.facts.redFlags.length}
              defaultOpen={state.result.risk.level === 'High'}
              highlight={state.result.risk.level === 'High'}
            />
            <FactAccordion
              title="Why this score"
              items={
                state.result.risk.signals.length > 0
                  ? state.result.risk.signals.map((s) => `+${s.points} — ${s.label}`)
                  : ['No major risk signals found (+0)']
              }
            />
          </div>

          <HybridBadge meta={state.result.meta} />

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 flex-1 py-2 px-2 border border-border text-text rounded-input text-caption font-medium hover:bg-surface justify-center"
            >
              <Save size={14} />
              Save
            </button>
            <button
              onClick={() => runAnalysis({ bypassCache: true })}
              className="flex items-center gap-1.5 flex-1 py-2 px-2 border border-border text-text rounded-input text-caption font-medium hover:bg-surface justify-center"
            >
              <RefreshCw size={14} />
              Re-run
            </button>
            <button
              onClick={handleCopySummary}
              className="flex items-center gap-1.5 flex-1 py-2 px-2 border border-border text-text rounded-input text-caption font-medium hover:bg-surface justify-center"
            >
              <Copy size={14} />
              Copy summary
            </button>
          </div>

          {state.result.meta.path === 'on-device' && isOnline && (
            <button
              onClick={() => runAnalysis({ bypassCache: true, forceCloud: true })}
              className="flex items-center justify-center gap-1.5 w-full py-1.5 text-caption text-cloud hover:underline"
            >
              <Cloud size={13} />
              Use cloud instead
            </button>
          )}
        </div>
      )}

      <Dialog
        open={consentModalOpen}
        title="Use cloud AI?"
        description={copy.cloudConsent}
        confirmLabel="Allow cloud"
        onConfirm={confirmCloudConsent}
        onCancel={() => {
          setConsentModalOpen(false);
          setPendingAction(null);
        }}
      />

      {ToastComponent}
    </div>
  );
}
