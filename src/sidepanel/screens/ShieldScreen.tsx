import { useState, useEffect, useCallback, useRef } from 'react';
import { Shield, Copy } from 'lucide-react';
import { useAppStore } from '../store.js';
import { EmptyState } from '../components/EmptyState.js';
import { PiiList } from '../components/PiiList.js';
import { useToast } from '../components/Toast.js';
import {
  detectPii,
  mergePiiFindings,
  redactAll,
  redactSingle,
} from '../../lib/pii.js';
import { piiContextualPrompt } from '../../lib/prompts.js';
import { parseJson } from '../../lib/jsonRepair.js';
import { runTask } from '../../lib/ai.js';
import {
  applyRedaction,
  getActiveTab,
  notifyFieldCount,
  updateExtensionBadge,
} from '../../lib/messaging.js';
import { copy } from '../copy.js';
import type { PiiFinding } from '../../types/index.js';

export function ShieldScreen() {
  const {
    activeFieldId,
    activeFieldLabel,
    activeFieldText,
    setActiveField,
    modelAvailability,
    setPiiFindings,
    incrementPiiRedacted,
  } = useAppStore();

  const [findings, setFindings] = useState<PiiFinding[]>([]);
  const [redacted, setRedacted] = useState<Set<number>>(new Set());
  const [pasteText, setPasteText] = useState('');
  const [pasteFindings, setPasteFindings] = useState<PiiFinding[]>([]);
  const [pasteRedacted, setPasteRedacted] = useState<Set<number>>(new Set());
  const [tabDomain, setTabDomain] = useState<string>('');
  const [activeTabId, setActiveTabId] = useState<number | null>(null);
  const { show: showToast, ToastComponent } = useToast();
  const aiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    getActiveTab()
      .then((tab) => {
        if (!tab) return;
        setActiveTabId(tab.tabId);
        try {
          setTabDomain(new URL(tab.url).hostname || tab.url);
        } catch {
          setTabDomain('');
        }
      })
      .catch(() => {});
  }, []);

  // Workflow W2: Sync regex pass + optional on-device contextual AI pass (never cloud!)
  useEffect(() => {
    aiAbortRef.current?.abort();

    if (!activeFieldText) {
      setFindings([]);
      setPiiFindings([]);
      setRedacted(new Set());
      if (activeTabId !== null && activeFieldId) {
        notifyFieldCount(activeTabId, activeFieldId, 0);
        updateExtensionBadge({ kind: 'default' });
      }
      return;
    }

    const regexFindings = detectPii(activeFieldText);
    setFindings(regexFindings);
    setPiiFindings(regexFindings);
    setRedacted(new Set());

    if (activeTabId !== null && activeFieldId) {
      notifyFieldCount(activeTabId, activeFieldId, regexFindings.length);
      updateExtensionBadge(
        regexFindings.length > 0
          ? { kind: 'pii', count: regexFindings.length }
          : { kind: 'default' }
      );
    }

    if (modelAvailability === 'available' && activeFieldText.trim().length >= 8) {
      const controller = new AbortController();
      aiAbortRef.current = controller;

      const timer = setTimeout(() => {
        runTask('pii-contextual', piiContextualPrompt(activeFieldText), {
          mode: 'on-device-only',
          signal: controller.signal,
        })
          .then(({ text }) => {
            if (controller.signal.aborted) return;
            const parsed = parseJson<Array<{ type: string; text: string }>>(text);
            if (!Array.isArray(parsed) || parsed.length === 0) return;

            const merged = mergePiiFindings(activeFieldText, regexFindings, parsed);
            setFindings(merged);
            setPiiFindings(merged);
            if (activeTabId !== null && activeFieldId) {
              notifyFieldCount(activeTabId, activeFieldId, merged.length);
              updateExtensionBadge(
                merged.length > 0
                  ? { kind: 'pii', count: merged.length }
                  : { kind: 'default' }
              );
            }
          })
          .catch(() => {
            // Stay in regex-only mode silently on abort or error
          });
      }, 400);

      return () => {
        clearTimeout(timer);
        controller.abort();
      };
    }

    return undefined;
  }, [activeFieldId, activeFieldText, activeTabId, modelAvailability, setPiiFindings]);

  const handleRedact = useCallback(
    async (index: number) => {
      if (!activeFieldId || redacted.has(index)) return;
      const finding = findings[index];
      const newText = redactSingle(activeFieldText, finding);

      if (activeTabId !== null) {
        await applyRedaction(activeTabId, activeFieldId, newText);
      }

      setActiveField(activeFieldId, newText, activeFieldLabel);
      setRedacted((prev) => new Set([...prev, index]));
      incrementPiiRedacted(1);
      showToast('Item redacted');
    },
    [
      activeFieldId,
      activeFieldLabel,
      activeFieldText,
      activeTabId,
      findings,
      incrementPiiRedacted,
      redacted,
      setActiveField,
      showToast,
    ]
  );

  const handleRedactAll = useCallback(async () => {
    if (!activeFieldId || findings.length === 0) return;
    const newText = redactAll(activeFieldText, findings);

    if (activeTabId !== null) {
      await applyRedaction(activeTabId, activeFieldId, newText);
    }

    setActiveField(activeFieldId, newText, activeFieldLabel);
    setRedacted(new Set(findings.map((_, i) => i)));
    incrementPiiRedacted(findings.length);
    showToast(`${findings.length} items redacted`);
  }, [
    activeFieldId,
    activeFieldLabel,
    activeFieldText,
    activeTabId,
    findings,
    incrementPiiRedacted,
    setActiveField,
    showToast,
  ]);

  const handleCopyRedacted = useCallback(async () => {
    const redactedText = redactAll(activeFieldText, findings);
    await navigator.clipboard.writeText(redactedText);
    showToast(copy.copied);
  }, [activeFieldText, findings, showToast]);

  const handlePasteScan = () => {
    const found = detectPii(pasteText);
    setPasteFindings(found);
    setPasteRedacted(new Set());
  };

  const handlePasteRedact = (index: number) => {
    const finding = pasteFindings[index];
    if (!finding || pasteRedacted.has(index)) return;
    const updated = redactSingle(pasteText, finding);
    setPasteText(updated);
    setPasteFindings(detectPii(updated));
    setPasteRedacted(new Set());
    incrementPiiRedacted(1);
    showToast('Item redacted');
  };

  const handlePasteRedactAll = () => {
    if (pasteFindings.length === 0) return;
    const count = pasteFindings.length;
    const updated = redactAll(pasteText, pasteFindings);
    setPasteText(updated);
    setPasteFindings([]);
    setPasteRedacted(new Set());
    incrementPiiRedacted(count);
    showToast(`${count} items redacted`);
  };

  return (
    <div className="panel-screen shield-screen">
      <div className="panel-heading">
        <div className="panel-heading__icon" aria-hidden="true"><Shield size={19} /></div>
        <h1 className="panel-title">PII Shield</h1>
      </div>
      <div className="shield-notice flex items-center justify-between gap-2 p-2.5 bg-green-50 dark:bg-green-950 rounded-input border border-green-200 dark:border-green-800">
        <div className="flex items-center gap-2 min-w-0">
          <Shield size={14} className="text-ondevice flex-shrink-0" />
          <span className="text-caption text-ondevice">{copy.shieldPrivacy}</span>
        </div>
        <span className="text-[11px] font-semibold text-ondevice flex-shrink-0">
          On-device only
        </span>
      </div>

      {modelAvailability !== 'available' && (
        <div className="p-2.5 bg-amber-50 dark:bg-amber-950 rounded-input border border-amber-200 dark:border-amber-800">
          <p className="text-caption text-amber-800 dark:text-amber-300">
            {copy.shieldNoModel}
          </p>
        </div>
      )}

      {activeFieldId ? (
        <div className="flex flex-col gap-3">
          <p className="text-caption text-muted truncate">
            Watching:{' '}
            <span className="text-text font-medium">
              {activeFieldLabel}
              {tabDomain ? ` (${tabDomain})` : ''}
            </span>
          </p>

          {findings.length > 0 ? (
            <>
              <PiiList
                findings={findings}
                redacted={redacted}
                onRedact={handleRedact}
                onRedactAll={handleRedactAll}
              />
              <button
                onClick={handleCopyRedacted}
                className="flex items-center gap-1.5 w-full py-2 border border-border text-text rounded-input font-medium hover:bg-surface justify-center"
              >
                <Copy size={14} />
                Copy redacted text
              </button>
            </>
          ) : (
            <EmptyState
              icon={<Shield size={32} />}
              title="No sensitive data found"
              description="Type in a form field to check for personal information."
            />
          )}
        </div>
      ) : (
        <EmptyState
          icon={<Shield size={48} />}
          title="No field focused"
          description="Click into a form field on the page to start watching it for personal data."
        />
      )}

      <div className="panel-card shield-paste p-4">
        <label htmlFor="cg-paste-shield" className="text-body font-semibold text-text mb-2 block">
          Or check any text:
        </label>
        <textarea
          id="cg-paste-shield"
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          placeholder="Paste text to scan for PII..."
          className="w-full h-24 p-3 border border-border rounded-input text-body text-text bg-surface resize-none focus:outline-none focus:border-accent"
        />
        <button
          onClick={handlePasteScan}
          disabled={!pasteText.trim()}
          className="mt-2 w-full py-2 bg-accent text-white rounded-input font-medium hover:opacity-90 disabled:opacity-50"
        >
          Scan
        </button>

        {pasteFindings.length > 0 && (
          <div className="mt-3">
            <PiiList
              findings={pasteFindings}
              redacted={pasteRedacted}
              onRedact={handlePasteRedact}
              onRedactAll={handlePasteRedactAll}
            />
          </div>
        )}
      </div>

      {ToastComponent}
    </div>
  );
}
