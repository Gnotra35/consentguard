import { useState, useEffect } from 'react';
import { Copy, FileEdit, Mail, Save } from 'lucide-react';
import { useAppStore } from '../store.js';
import { useToast } from '../components/Toast.js';
import { ErrorState } from '../components/ErrorState.js';
import { Loading } from '../components/Loading.js';
import { HybridBadge } from '../components/HybridBadge.js';
import { Dialog } from '../components/Dialog.js';
import { generateRequestDraft } from '../../lib/analyze.js';
import { substituteRequestPlaceholders } from '../../lib/prompts.js';
import { CloudConsentRequiredError } from '../../lib/ai.js';
import { saveRequest } from '../../lib/db.js';
import { getActiveTab } from '../../lib/messaging.js';
import { copy } from '../copy.js';
import type { RequestType, RequestDraft } from '../../types/index.js';

const REQUEST_TYPES: Array<{ id: RequestType; label: string }> = [
  { id: 'access', label: 'Access' },
  { id: 'correct', label: 'Correct' },
  { id: 'erase', label: 'Erase' },
  { id: 'withdraw-consent', label: 'Withdraw' },
  { id: 'grievance', label: 'Grievance' },
];

export function RequestScreen() {
  const { currentAnalysis, currentDraft, setCurrentDraft, settings, setSettings } = useAppStore();
  const { show: showToast, ToastComponent } = useToast();

  const [requestType, setRequestType] = useState<RequestType>('access');
  const [company, setCompany] = useState('');
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [draft, setDraft] = useState('');
  const [draftTemplate, setDraftTemplate] = useState<RequestDraft | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);

  // Sync if opened from HistoryScreen
  useEffect(() => {
    if (!currentDraft) return;
    setRequestType(currentDraft.type);
    setCompany(currentDraft.domain);
    setDraftTemplate(currentDraft);
    setDraft(
      name.trim() && identifier.trim()
        ? substituteRequestPlaceholders(currentDraft.template, name, identifier)
        : currentDraft.template
    );
  }, [currentDraft, identifier, name]);

  // Pre-fill company from current analysis or active tab
  useEffect(() => {
    if (currentDraft) return;
    if (currentAnalysis) {
      setCompany(currentAnalysis.domain);
      return;
    }
    getActiveTab()
      .then((tab) => {
        if (!tab) return;
        try {
          setCompany(new URL(tab.url).hostname || '');
        } catch {
          // ignore invalid tab URLs
        }
      })
      .catch(() => { });
  }, [currentAnalysis, currentDraft]);

  const handleGenerate = async (consentOverride?: boolean) => {
    if (!name.trim() || !identifier.trim() || !company.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const result = await generateRequestDraft(
        company.trim(),
        requestType,
        settings.inferenceMode,
        consentOverride ?? settings.cloudConsentGiven
      );

      // Personal details are substituted locally ONLY — the model never sees them (C8)
      const finalDraft = substituteRequestPlaceholders(result.template, name, identifier);
      setDraftTemplate(result);
      setCurrentDraft(result);
      setDraft(finalDraft);
    } catch (err) {
      if (err instanceof CloudConsentRequiredError) {
        setConsentOpen(true);
      } else {
        setError(err instanceof Error ? err.message : copy.genericError);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!draftTemplate) return;
    try {
      // Save placeholder-only template to Firestore/local storage (C9: never store PII)
      await saveRequest(draftTemplate);
      showToast(copy.saved);
    } catch {
      showToast(copy.genericError, 'error');
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(draft);
    showToast(copy.copied);
  };

  const handleEmail = () => {
    const grievanceEmail = currentAnalysis?.facts.grievanceContact ?? '';
    const subject = encodeURIComponent(
      `DPDP Act Rights Request – ${requestType.replace('-', ' ')}`
    );
    const body = encodeURIComponent(draft);
    const to = grievanceEmail && grievanceEmail.includes('@') ? encodeURIComponent(grievanceEmail) : '';
    window.open(`mailto:${to}?subject=${subject}&body=${body}`, '_blank');
  };

  const wordCount = draft.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className="panel-screen request-screen">
      <div className="panel-heading">
        <div className="panel-heading__icon" aria-hidden="true"><FileEdit size={19} /></div>
        <h1 className="panel-title">Exercise your rights</h1>
      </div>
      <div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Request type">
          {REQUEST_TYPES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={requestType === id}
              onClick={() => setRequestType(id)}
              className={`px-3 py-1 rounded-chip text-caption font-medium transition-colors ${requestType === id
                  ? 'bg-accent text-white'
                  : 'bg-accent-soft text-accent hover:bg-accent hover:text-white'
                }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="panel-card request-form flex flex-col gap-3 p-4">
        <div>
          <label htmlFor="cg-req-company" className="text-caption text-muted block mb-1">
            Company
          </label>
          <input
            id="cg-req-company"
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            className="w-full px-3 py-2 border border-border rounded-input text-body text-text bg-surface focus:outline-none focus:border-accent"
            placeholder="example.com"
          />
          {currentAnalysis?.facts.grievanceContact && (
            <p className="text-caption text-muted mt-1">
              Grievance contact: {currentAnalysis.facts.grievanceContact}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="cg-req-name" className="text-caption text-muted block mb-1">
            Your name (stays on device)
          </label>
          <input
            id="cg-req-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 border border-border rounded-input text-body text-text bg-surface focus:outline-none focus:border-accent"
            placeholder="Full name"
          />
        </div>
        <div>
          <label htmlFor="cg-req-id" className="text-caption text-muted block mb-1">
            Email / phone (stays on device)
          </label>
          <input
            id="cg-req-id"
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            className="w-full px-3 py-2 border border-border rounded-input text-body text-text bg-surface focus:outline-none focus:border-accent"
            placeholder="Used only to fill the letter locally"
          />
        </div>
      </div>

      <button
        onClick={() => handleGenerate()}
        disabled={loading || !name.trim() || !identifier.trim() || !company.trim()}
        className="w-full py-2.5 bg-accent text-white rounded-input font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
      >
        {loading ? 'Generating...' : 'Generate request'}
      </button>

      {loading && <Loading text="Drafting your request..." />}
      {error && <ErrorState error={error} onRetry={() => handleGenerate()} />}

      {draft && !loading && (
        <div className="flex flex-col gap-3">
          <div className="relative">
            <label htmlFor="cg-req-draft" className="sr-only">
              Generated request draft
            </label>
            <textarea
              id="cg-req-draft"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={10}
              className="w-full p-3 pb-7 border border-border rounded-card text-caption text-text bg-surface resize-y focus:outline-none focus:border-accent font-mono"
            />
            <span className="absolute bottom-2 right-3 text-caption text-muted">
              {wordCount} words
            </span>
          </div>

          {draftTemplate && <HybridBadge meta={draftTemplate.meta} />}

          <div className="flex gap-2">
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 flex-1 py-2 border border-border text-text rounded-input text-caption font-medium hover:bg-surface justify-center"
            >
              <Copy size={14} />
              Copy
            </button>
            <button
              onClick={handleEmail}
              className="flex items-center gap-1.5 flex-1 py-2 border border-border text-text rounded-input text-caption font-medium hover:bg-surface justify-center"
            >
              <Mail size={14} />
              Open in email
            </button>
            <button
              onClick={handleSave}
              disabled={!draftTemplate}
              className="flex items-center gap-1.5 flex-1 py-2 border border-border text-text rounded-input text-caption font-medium hover:bg-surface justify-center disabled:opacity-50"
            >
              <Save size={14} />
              Save
            </button>
          </div>
        </div>
      )}

      <p className="text-caption text-muted text-center italic">{copy.requestDisclaimer}</p>

      <Dialog
        open={consentOpen}
        title="Use cloud AI?"
        description={copy.cloudConsent}
        confirmLabel="Allow cloud"
        onConfirm={() => {
          setSettings({ cloudConsentGiven: true });
          setConsentOpen(false);
          handleGenerate(true);
        }}
        onCancel={() => setConsentOpen(false)}
      />

      {ToastComponent}
    </div>
  );
}
