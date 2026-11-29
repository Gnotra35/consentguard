import { useState } from 'react';
import { ArrowLeft, LogIn, LogOut, Download } from 'lucide-react';
import { useAppStore } from '../store.js';
import { useToast } from '../components/Toast.js';
import { Dialog } from '../components/Dialog.js';
import { clearAnalysisCache } from '../../lib/analyze.js';
import { downloadOnDeviceModel } from '../../lib/ai.js';
import { deleteAll } from '../../lib/db.js';
import {
  hasFirebaseConfig,
  signInWithGoogle,
  signInAnonymouslyFallback,
  signOut,
} from '../../lib/firebase.js';
import type { InferenceMode } from '../../types/index.js';

interface SettingsScreenProps {
  onBack: () => void;
}

const INFERENCE_OPTIONS: Array<{ value: InferenceMode; label: string; desc: string }> = [
  {
    value: 'auto',
    label: 'Auto (recommended)',
    desc: 'On-device when available, cloud for long documents.',
  },
  {
    value: 'prefer-on-device',
    label: 'Prefer on-device',
    desc: 'On-device first; falls back to cloud on error or timeout.',
  },
  {
    value: 'cloud-only',
    label: 'Cloud only',
    desc: 'Always uses cloud Gemini. Requires consent.',
  },
  {
    value: 'on-device-only',
    label: 'On-device only',
    desc: 'Never uses the cloud. Returns an error if model is missing.',
  },
];

export function SettingsScreen({ onBack }: SettingsScreenProps) {
  const {
    user,
    settings,
    setSettings,
    statsOnDevice,
    statsCloud,
    statsPiiRedacted,
    modelAvailability,
    setModelAvailability,
    modelDownloadProgress,
    setModelDownloadProgress,
  } = useAppStore();
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const { show: showToast, ToastComponent } = useToast();

  const totalAi = statsOnDevice + statsCloud;
  const onDevicePct = totalAi > 0 ? Math.round((statsOnDevice / totalAi) * 100) : 0;

  const handleSignIn = async () => {
    if (!hasFirebaseConfig()) {
      showToast('Configure Firebase in .env first', 'info');
      return;
    }
    try {
      await signInWithGoogle();
      showToast('Signed in with Google');
    } catch {
      showToast('Google sign-in unavailable', 'error');
    }
  };

  const handleAnonSignIn = async () => {
    if (!hasFirebaseConfig()) {
      showToast('Configure Firebase in .env first', 'info');
      return;
    }
    try {
      await signInAnonymouslyFallback();
      showToast('Signed in anonymously');
    } catch {
      showToast('Anonymous sign-in failed', 'error');
    }
  };

  const handleSignOut = async () => {
    await signOut();
    showToast('Signed out');
  };

  const handleClearCache = async () => {
    await clearAnalysisCache();
    showToast('Cache cleared');
  };

  const handleDeleteAll = async () => {
    await deleteAll();
    setDeleteAllOpen(false);
    showToast('All history deleted');
  };

  const handleDownloadModel = async () => {
    setModelAvailability('downloading');
    setModelDownloadProgress(0);
    try {
      const next = await downloadOnDeviceModel((pct) => setModelDownloadProgress(pct));
      setModelAvailability(next);
      showToast('Gemini Nano ready');
    } catch {
      setModelAvailability('unavailable');
      showToast('Model download failed', 'error');
    }
  };

  return (
    <div className="flex flex-col h-full bg-bg">
      <div className="flex items-center gap-3 px-4 py-3 bg-surface border-b border-border">
        <button onClick={onBack} aria-label="Back" className="p-1 text-muted hover:text-text">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-subtitle font-semibold text-text">Settings</h1>
      </div>

      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-6">
        {modelAvailability === 'downloadable' && (
          <section className="p-3 bg-surface border border-border rounded-card flex flex-col gap-2">
            <p className="text-body font-medium text-text">On-device Gemini Nano</p>
            <p className="text-caption text-muted">
              Download the local model to run policy summaries offline and in your browser.
            </p>
            <button
              onClick={handleDownloadModel}
              className="flex items-center justify-center gap-1.5 w-full py-2 bg-accent text-white rounded-input text-body font-medium hover:opacity-90"
            >
              <Download size={15} />
              Download Gemini Nano
            </button>
          </section>
        )}

        {modelAvailability === 'downloading' && (
          <section className="p-3 bg-surface border border-border rounded-card flex flex-col gap-2">
            <div className="flex justify-between text-caption text-text">
              <span>Downloading Gemini Nano...</span>
              <span>{modelDownloadProgress}%</span>
            </div>
            <div className="h-2 bg-border rounded-full overflow-hidden">
              <div
                className="h-full bg-accent rounded-full transition-all"
                style={{ width: `${modelDownloadProgress}%` }}
              />
            </div>
          </section>
        )}

        <section>
          <h2 className="text-body font-semibold text-text mb-3">Inference mode</h2>
          <div className="flex flex-col gap-2">
            {INFERENCE_OPTIONS.map(({ value, label, desc }) => (
              <label
                key={value}
                className={`flex items-start gap-3 p-3 rounded-card border cursor-pointer transition-colors ${
                  settings.inferenceMode === value
                    ? 'border-accent bg-accent-soft'
                    : 'border-border bg-surface'
                }`}
              >
                <input
                  type="radio"
                  name="inferenceMode"
                  value={value}
                  checked={settings.inferenceMode === value}
                  onChange={() => setSettings({ inferenceMode: value })}
                  className="mt-0.5 accent-accent"
                />
                <div>
                  <p className="text-body font-medium text-text">{label}</p>
                  <p className="text-caption text-muted">{desc}</p>
                </div>
              </label>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-body font-semibold text-text mb-2">Cloud consent</h2>
          <label className="flex items-center justify-between gap-3 p-3 bg-surface border border-border rounded-card cursor-pointer">
            <div>
              <p className="text-body text-text">Allow sending long pages to the cloud</p>
              <p className="text-caption text-muted">Required for cloud-only mode</p>
            </div>
            <input
              type="checkbox"
              checked={settings.cloudConsentGiven}
              onChange={(e) => setSettings({ cloudConsentGiven: e.target.checked })}
              className="accent-accent"
            />
          </label>
        </section>

        <section>
          <h2 className="text-body font-semibold text-text mb-2">Account</h2>
          <div className="p-3 bg-surface border border-border rounded-card flex flex-col gap-2">
            {user ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-body font-medium text-text truncate">
                    {user.isAnonymous ? 'Anonymous session' : user.displayName ?? 'Signed in'}
                  </p>
                  <p className="text-caption text-muted truncate">
                    {user.email ?? `UID: ${user.uid.slice(0, 8)}...`}
                  </p>
                </div>
                <button
                  onClick={handleSignOut}
                  className="flex items-center gap-1 text-caption text-risk-high flex-shrink-0"
                >
                  <LogOut size={14} /> Sign out
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <button
                  onClick={handleSignIn}
                  className="flex items-center gap-2 text-body text-accent font-medium"
                >
                  <LogIn size={16} /> Sign in with Google
                </button>
                <button
                  onClick={handleAnonSignIn}
                  className="text-left text-caption text-muted hover:text-text"
                >
                  Or enable anonymous cloud sync
                </button>
              </div>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-body font-semibold text-text mb-2">Your privacy this week</h2>
          <div className="p-3 bg-surface border border-border rounded-card space-y-2">
            <div>
              <div className="flex justify-between text-caption text-muted mb-1">
                <span>On-device AI</span>
                <span>{onDevicePct}%</span>
              </div>
              <div className="h-2 bg-border rounded-full overflow-hidden">
                <div
                  className="h-full bg-ondevice rounded-full transition-all"
                  style={{ width: `${onDevicePct}%` }}
                />
              </div>
            </div>
            <p className="text-caption text-muted">{statsPiiRedacted} PII items redacted</p>
          </div>
        </section>

        <section>
          <h2 className="text-body font-semibold text-text mb-2">Data</h2>
          <div className="flex flex-col gap-2">
            <button
              onClick={handleClearCache}
              className="w-full py-2 border border-border text-text rounded-input text-body hover:bg-surface transition-colors"
            >
              Clear local cache
            </button>
            <button
              onClick={() => setDeleteAllOpen(true)}
              className="w-full py-2 border border-risk-high text-risk-high rounded-input text-body hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
            >
              Delete all history
            </button>
          </div>
        </section>

        <section>
          <h2 className="text-body font-semibold text-text mb-2">About & Privacy</h2>
          <div className="p-3 bg-surface border border-border rounded-card space-y-1.5 text-caption text-muted">
            <p className="text-text font-medium">ConsentGuard v0.1.0</p>
            <p>License: Apache-2.0</p>
            <p>
              PII Shield and personal request details never leave your device. History stores
              derived summaries only.
            </p>
            <p className="pt-1 italic">
              ConsentGuard is informational and does not provide legal advice.
            </p>
          </div>
        </section>
      </div>

      <Dialog
        open={deleteAllOpen}
        title="Delete all history?"
        description="All saved analyses and request templates will be deleted."
        confirmLabel="Delete all"
        danger
        onConfirm={handleDeleteAll}
        onCancel={() => setDeleteAllOpen(false)}
      />

      {ToastComponent}
    </div>
  );
}
