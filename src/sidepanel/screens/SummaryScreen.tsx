import { useState, useCallback, useEffect, useRef } from 'react';
import { FileText, RefreshCw, Save, Copy, AlertTriangle, Cloud, ArrowRight } from 'lucide-react';
import { useAppStore } from '../store.js';
import { EmptyState } from '../components/EmptyState.js';
import { ErrorState } from '../components/ErrorState.js';
import { StepProgress } from '../components/Loading.js';
import { RiskMeter } from '../components/RiskMeter.js';
import { SecurityArt } from '../components/SecurityArt.js';
import { FactAccordion } from '../components/FactAccordion.js';
import { HybridBadge } from '../components/HybridBadge.js';
import { Dialog } from '../components/Dialog.js';
import { useToast } from '../components/Toast.js';
import { analyzePolicy } from '../../lib/analyze.js';
import { CloudConsentRequiredError } from '../../lib/ai.js';
import { saveAnalysis } from '../../lib/db.js';
import { getActiveTab, getPageText } from '../../lib/messaging.js';
import { OPEN_WEB_PAGE_MESSAGE } from '../../lib/activeTab.js';
import { copy } from '../copy.js';
import type { ActiveBrowserTab, AnalysisResult } from '../../types/index.js';

type ScreenState =
  | { status: 'idle' }
  | { status: 'loading'; step: number; cloudOnly: boolean }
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

export function SummaryScreen({ visible = true }: { visible?: boolean }) {
  const { settings, setSettings, currentAnalysis, setCurrentAnalysis, isOnline } = useAppStore();
  const [browserTab, setBrowserTab] = useState<ActiveBrowserTab | null>();
  const tabLookup = useRef(0);
  const [state, setState] = useState<ScreenState>(() =>
    currentAnalysis ? { status: 'success', result: currentAnalysis } : { status: 'idle' }
  );
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [consentModalOpen, setConsentModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    textOverride?: string;
    urlOverride?: string;
    ignorePolicyCheck?: boolean;
    bypassCache?: boolean;
    forceCloud?: boolean;
  } | null>(null);

  const { show: showToast, ToastComponent } = useToast();

  const refreshActiveTab = useCallback(async () => {
    const lookup = ++tabLookup.current;
    const tab = await getActiveTab().catch(() => null);
    if (lookup === tabLookup.current) setBrowserTab(tab);
    return tab;
  }, []);

  useEffect(() => {
    const onActivated = () => void refreshActiveTab();
    const onUpdated: Parameters<typeof chrome.tabs.onUpdated.addListener>[0] = (
      _tabId,
      change,
      tab
    ) => {
      if (tab.active && (change.url !== undefined || change.status === 'complete')) {
        void refreshActiveTab();
      }
    };

    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    void refreshActiveTab();
    return () => {
      ++tabLookup.current;
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
  }, [refreshActiveTab]);

  // Keep view synced when user picks an analysis from History
  useEffect(() => {
    if (currentAnalysis) {
      setState({ status: 'success', result: currentAnalysis });
    }
  }, [currentAnalysis]);

  const runAnalysis = useCallback(
    async (opts?: {
      textOverride?: string;
      urlOverride?: string;
      ignorePolicyCheck?: boolean;
      bypassCache?: boolean;
      forceCloud?: boolean;
      consentOverride?: boolean;
    }) => {
      const effectiveMode = opts?.forceCloud ? 'cloud-only' : settings.inferenceMode;
      const setAnalysisStep = (step: number) =>
        setState({ status: 'loading', step, cloudOnly: effectiveMode === 'cloud-only' });
      setAnalysisStep(0);
      try {
        let pageText: string;
        let url: string;
        let truncatedFromExtractor = false;

        if (opts?.textOverride !== undefined) {
          pageText = opts.textOverride;
          url = opts.urlOverride ?? 'https://pasted-policy.local/';
        } else {
          const tab = await refreshActiveTab();
          if (!tab) {
            setState(currentAnalysis ? { status: 'success', result: currentAnalysis } : { status: 'idle' });
            return;
          }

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

        const consent = opts?.consentOverride ?? settings.cloudConsentGiven;

        setAnalysisStep(1);
        const result = await analyzePolicy(pageText, url, {
          mode: effectiveMode,
          cloudConsentGiven: consent,
          bypassCache: opts?.bypassCache ?? false,
          onStep: setAnalysisStep,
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
            urlOverride: opts?.urlOverride,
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
    [
      currentAnalysis,
      refreshActiveTab,
      setCurrentAnalysis,
      settings.cloudConsentGiven,
      settings.inferenceMode,
    ]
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
    <div className="panel-screen summary-screen cg-home">
      {!isOnline && (
        <div className="p-2.5 rounded-input bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 text-caption text-amber-700 dark:text-amber-300">
          {copy.offline}
        </div>
      )}

      {browserTab && (
        <div className="page-context" aria-label="Active page" role="group">
          <div className="page-context__icon" aria-hidden="true"><FileText size={15} strokeWidth={1.75} /></div>
          <div className="min-w-0 flex-1">
            <p className="text-body font-semibold text-text truncate">
              {new URL(browserTab.url).hostname || browserTab.title || browserTab.url}
            </p>
            <p className="text-caption text-muted truncate" title={browserTab.url}>
              {browserTab.url}
            </p>
          </div>
          {!pasteMode && state.status === 'success' && (
            <button
              onClick={() => runAnalysis({ bypassCache: true })}
              className="page-context__action"
            >
              Analyze page
            </button>
          )}
        </div>
      )}
      {browserTab === null && state.status !== 'idle' && state.status !== 'loading' && !pasteMode && (
        <p role="status" className="text-caption text-muted">
          {OPEN_WEB_PAGE_MESSAGE}
        </p>
      )}

      {pasteMode ? (
        <div className="panel-card flex flex-col gap-3 p-4">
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
        <>
          <style>{SUMMARY_HOME_STYLES}</style>
          <section className="cg-hero">
            <svg className="cg-waves" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path d="M0 90q100-50 200 0t200 0 200 0 200 0" />
              <path d="M0 99q100-60 200 0t200 0 200 0 200 0" />
              <path d="M0 107q100-40 200 0t200 0 200 0 200 0" />
            </svg>
            <div className="cg-hero-intro">
              <SecurityArt />
              <div className="min-w-0">
                <h1>Your Data. Your Control.</h1>
                <p>{browserTab === null ? OPEN_WEB_PAGE_MESSAGE : 'See what a privacy policy says about collecting, sharing, and keeping your data.'}</p>
              </div>
            </div>
            <div className="cg-hero-actions">
              <button type="button" className="cg-primary" onClick={() => runAnalysis()}>
                {copy.analyzeCta}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
              <button type="button" className="cg-secondary" onClick={() => setPasteMode(true)}>
                Paste text instead
              </button>
            </div>
          </section>

          <div className="cg-features" aria-label="Privacy analysis features" role="group">
            <div><FileText size={15} aria-hidden="true" /><p><strong>Analyze a privacy policy</strong><span>Get a plain-language summary.</span></p></div>
            <div><AlertTriangle size={15} aria-hidden="true" /><p><strong>Risk assessment</strong><span>See what drives the risk score.</span></p></div>
            <div><Copy size={15} aria-hidden="true" /><p><strong>Data collection</strong><span>See what the site collects and shares.</span></p></div>
            <div><Save size={15} aria-hidden="true" /><p><strong>Privacy rights</strong><span>Find the rights listed in the policy.</span></p></div>
          </div>
        </>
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
        <section className="scan-card panel-card">
          <div className="panel-heading">
            <SecurityArt scanning />
            <h2 className="panel-title">Analysis in progress</h2>
          </div>
          <StepProgress
            steps={state.cloudOnly ? [copy.step1, copy.step2cloud, copy.step3] : ANALYSIS_STEPS}
            current={state.step}
          />
        </section>
      ) : state.status === 'error' ? (
        <ErrorState error={state.error} onRetry={() => runAnalysis({ bypassCache: true })} />
      ) : (
        <div className="flex flex-col gap-4">
          {browserTab?.url !== state.result.url && (
            <div className="min-w-0" aria-label="Analyzed page" role="group">
              <p className="text-caption text-muted">Analyzed page</p>
              <p className="text-body font-semibold text-text truncate">{state.result.domain}</p>
              <p className="text-caption text-muted truncate" title={state.result.url}>
                {state.result.url}
              </p>
            </div>
          )}

          {state.result.truncated && (
            <div className="p-2.5 rounded-input bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 text-caption text-amber-800 dark:text-amber-300">
              This policy is very long. Only the first portion was analyzed.
            </div>
          )}

          <RiskMeter result={state.result.risk} />
          <HybridBadge meta={state.result.meta} />

          {state.result.facts.summary.length > 0 && (
            <div className="panel-card p-4">
              <h2 className="text-subtitle font-semibold text-text mb-2">In short</h2>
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
        open={visible && consentModalOpen}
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

const SUMMARY_HOME_STYLES = `
  .panel-frame .cg-home:has(> .cg-hero) { --cg-paper: light-dark(#fffdf8,#352219); --cg-line: light-dark(#e8d8c7,#684a36); --cg-muted: light-dark(#705644,#d8bca5); --cg-gold: #d4a853; --cg-orange: #ffb873; }
  .cg-home .cg-hero {
    position: relative; isolation: isolate; overflow: clip; border: 1px solid #ac834a; border-radius: 12px; padding: 12px;
    color: #fffdf8; background: radial-gradient(ellipse at 97% 0%,#ffb87340,transparent 68%),linear-gradient(116deg,#2c1810,#5d3825);
    box-shadow: 0 5px 16px #2c181023;
  }
  .cg-home .cg-waves { position: absolute; z-index: -1; inset: auto 0 0; width: 100%; height: 85%; overflow: hidden; pointer-events: none; }
  .cg-home .cg-waves path { fill: none; stroke: var(--cg-gold); stroke-width: 1.1; opacity: .38; }
  .cg-home .cg-waves path:nth-child(2) { stroke: var(--cg-orange); opacity: .28; }
  .cg-home .cg-waves path:nth-child(3) { opacity: .22; }
  .cg-home .cg-hero-intro { display: flex; align-items: flex-start; gap: 9px; }
  .cg-home .cg-hero h1 { font-size: clamp(1.12rem,5.65vw,1.6rem); font-weight: 760; line-height: 1.12; letter-spacing: -.035em; text-wrap: balance; }
  .cg-home .cg-hero p { margin-top: 4px; color: #f1ddca; font-size: .87rem; line-height: 1.38; }
  .cg-home .cg-hero-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .cg-home .cg-hero-actions button { display: inline-flex; align-items: center; justify-content: center; gap: 5px; flex: 1 1 auto; min-height: 36px; padding: 5px 8px; border-radius: 7px; font-size: .85rem; font-weight: 680; }
  .cg-home .cg-primary { color: #fffdf8; background: linear-gradient(115deg,#5d3825,#2c1810); border: 1px solid var(--cg-orange); }
  .cg-home .cg-secondary { color: #fff3df; border: 1px solid #d4a853b0; background: #fffdf814; }
  .cg-home .cg-primary:hover { box-shadow: 0 0 13px #ffb87364; }
  .cg-home .cg-secondary:hover { background: #fffdf82b; }
  .cg-home .cg-hero-actions button:active { transform: translateY(1px); }
  .panel-frame .cg-home .cg-hero-actions button:focus-visible { outline-color: #ffcf98; }
  .cg-home .cg-features { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 6px; }
  .cg-home .cg-features > div { display: flex; align-items: flex-start; gap: 6px; border: 1px solid var(--cg-line); border-radius: 8px; padding: 7px; background: var(--cg-paper); }
  .cg-home .cg-features svg { flex: none; margin-top: 1px; color: var(--accent); }
  .cg-home .cg-features strong { display: block; font-size: .84rem; font-weight: 680; }
  .cg-home .cg-features span { display: block; color: var(--cg-muted); font-size: .76rem; line-height: 1.3; }
  .panel-frame .cg-home:has(> .cg-hero) > .page-context { border-color: var(--cg-line); background: var(--cg-paper); border-inline-start: 3px solid var(--cg-gold); }
  .cg-home:has(> .cg-hero) > .page-context > div:nth-child(2)::before { content: 'Current website'; display: block; color: var(--cg-muted); font-size: .72rem; font-weight: 690; }
  .cg-home .cg-features > div:hover { border-color: var(--cg-gold); box-shadow: 0 3px 10px #8b5e3c24; }
  @media (min-width: 600px) { .cg-home .cg-features { grid-template-columns: repeat(4,minmax(0,1fr)); } }
  @media (max-width: 285px) {
    .cg-home .cg-hero { padding: 9px; }
    .cg-home .cg-hero-actions button { padding-inline: 5px; font-size: .77rem; }
    .cg-home .cg-features > div { gap: 4px; padding: 6px; }
    .cg-home .cg-features svg { width: 12px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .cg-home :is(.cg-hero,.cg-features > div) { animation: cg-summary-arrive .25s ease-out backwards; }
    .cg-home .cg-features > div:nth-child(even) { animation-delay: .045s; }
    .cg-home .cg-waves path { animation: cg-summary-wave 9s linear infinite; }
    .cg-home .cg-waves path:nth-child(2) { animation-duration: 13s; animation-direction: reverse; }
    .cg-home .cg-waves path:nth-child(3) { animation-duration: 17s; }
    .cg-home .cg-hero-intro .security-art__chip { animation: cg-summary-float 3.6s ease-in-out infinite alternate; }
    .cg-home :is(.cg-hero-actions button,.cg-features > div) { transition: background-color .16s ease,border-color .16s ease,box-shadow .16s ease,transform .12s ease; }
  }
  @keyframes cg-summary-wave { to { transform: translateX(-400px); } }
  @keyframes cg-summary-arrive { from { opacity: .72; transform: translateY(4px); } }
  @keyframes cg-summary-float { from { transform: rotate(-7deg); } to { transform: translateY(-2px) rotate(2deg); } }
`;
