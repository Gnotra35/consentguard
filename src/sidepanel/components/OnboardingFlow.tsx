import { useState } from 'react';
import { Cpu, Download } from 'lucide-react';
import { useAppStore } from '../store.js';
import { checkAvailability, downloadOnDeviceModel } from '../../lib/ai.js';
import { hasFirebaseConfig, signInWithGoogle } from '../../lib/firebase.js';
import type { ModelAvailability } from '../../types/index.js';

export function OnboardingFlow() {
  const [step, setStep] = useState(0);
  const { setOnboardingDone, modelAvailability, setModelAvailability } = useAppStore();

  const handleFinish = () => setOnboardingDone(true);

  const steps = [
    <WelcomeStep key="welcome" onNext={() => setStep(1)} />,
    <SetupStep
      key="setup"
      avail={modelAvailability}
      setAvail={setModelAvailability}
      onNext={() => setStep(2)}
    />,
    <SignInStep key="signin" onFinish={handleFinish} />,
  ];

  return (
    <div className="flex flex-col h-screen bg-bg p-6">
      {steps[step]}
      <div className="flex gap-1 justify-center mt-4">
        {steps.map((_, i) => (
          <span
            key={i}
            className={`w-2 h-2 rounded-full ${i === step ? 'bg-accent' : 'bg-border'}`}
          />
        ))}
      </div>
    </div>
  );
}

function WelcomeStep({ onNext }: { onNext: () => void }) {
  return (
    <div className="flex flex-col flex-1 items-center justify-center gap-6 text-center">
      <svg width="64" height="64" viewBox="0 0 128 128" aria-hidden="true">
        <defs>
          <linearGradient id="ob-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#4F46E5" />
            <stop offset="1" stopColor="#7C3AED" />
          </linearGradient>
        </defs>
        <path
          d="M64 8 L110 26 V62 C110 90 90 110 64 120 C38 110 18 90 18 62 V26 Z"
          fill="url(#ob-g)"
        />
        <path
          d="M42 64 L58 80 L88 48"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="100" cy="100" r="15" fill="#16A34A" stroke="#FFFFFF" strokeWidth="5" />
      </svg>

      <div>
        <h1 className="text-screen-title font-semibold text-text">ConsentGuard</h1>
        <p className="text-body text-muted mt-1">Understand it. Protect it. Claim it.</p>
      </div>

      <div className="w-full space-y-2 text-left">
        {[
          'Your personal data never leaves your device in PII Shield.',
          'You always see where your data was processed.',
          'We never store the pages you read.',
          'No tracking, no ads, no analytics.',
        ].map((promise, i) => (
          <div key={i} className="flex items-start gap-2 text-body text-text">
            <span className="text-ondevice mt-0.5">✓</span>
            <span>{promise}</span>
          </div>
        ))}
      </div>

      <button
        onClick={onNext}
        className="w-full py-2.5 bg-accent text-white rounded-input font-medium hover:opacity-90 transition-opacity"
      >
        Next
      </button>
      <button
        onClick={() => useAppStore.getState().setOnboardingDone(true)}
        className="text-caption text-muted hover:text-text"
      >
        Skip
      </button>
    </div>
  );
}

function SetupStep({
  avail,
  setAvail,
  onNext,
}: {
  avail: ModelAvailability;
  setAvail: (a: ModelAvailability) => void;
  onNext: () => void;
}) {
  const [checking, setChecking] = useState(false);
  const { modelDownloadProgress, setModelDownloadProgress } = useAppStore();

  const checkModel = async () => {
    setChecking(true);
    try {
      const result = await checkAvailability();
      setAvail(result);
    } catch {
      setAvail('unavailable');
    } finally {
      setChecking(false);
    }
  };

  const handleDownload = async () => {
    setAvail('downloading');
    setModelDownloadProgress(0);
    try {
      const next = await downloadOnDeviceModel((pct) => setModelDownloadProgress(pct));
      setAvail(next);
    } catch {
      setAvail('unavailable');
    }
  };

  return (
    <div className="flex flex-col flex-1 gap-4">
      <h2 className="text-screen-title font-semibold text-text">Set up on-device AI</h2>

      <div className="p-4 rounded-card border border-border bg-surface">
        {avail === 'available' && (
          <div className="flex items-center gap-2 text-ondevice">
            <Cpu size={20} />
            <span className="font-medium">Gemini Nano is ready!</span>
          </div>
        )}
        {avail === 'downloading' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-caption text-text">
              <span>Downloading Gemini Nano...</span>
              <span>{modelDownloadProgress}%</span>
            </div>
            <div className="h-2 bg-border rounded-full overflow-hidden">
              <div
                className="h-full bg-accent rounded-full transition-all"
                style={{ width: `${modelDownloadProgress}%` }}
              />
            </div>
          </div>
        )}
        {(avail === 'unavailable' || avail === 'downloadable') && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-muted">
              <Download size={20} />
              <span>
                On-device model{' '}
                {avail === 'downloadable' ? 'is ready to download' : 'is not available'}
              </span>
            </div>
            <p className="text-caption text-muted">
              Cloud fallback will be used for long documents. PII Shield works in pattern-only mode.
            </p>
            {avail === 'downloadable' && (
              <button
                onClick={handleDownload}
                className="w-full py-2 bg-accent text-white rounded-input font-medium hover:opacity-90 transition-opacity"
              >
                Download Gemini Nano
              </button>
            )}
          </div>
        )}
      </div>

      <button
        onClick={checkModel}
        disabled={checking || avail === 'downloading'}
        className="w-full py-2 border border-accent text-accent rounded-input font-medium hover:bg-accent-soft transition-colors disabled:opacity-50"
      >
        {checking ? 'Checking...' : 'Check model status'}
      </button>

      <button
        onClick={onNext}
        className="w-full py-2.5 bg-accent text-white rounded-input font-medium hover:opacity-90 transition-opacity mt-auto"
      >
        Next
      </button>
      <button
        onClick={() => useAppStore.getState().setOnboardingDone(true)}
        className="text-caption text-muted hover:text-text text-center"
      >
        Skip
      </button>
    </div>
  );
}

function SignInStep({ onFinish }: { onFinish: () => void }) {
  const [signingIn, setSigningIn] = useState(false);

  const handleGoogleSignIn = async () => {
    if (!hasFirebaseConfig()) {
      onFinish();
      return;
    }
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch {
      // Allow proceeding signed out
    } finally {
      setSigningIn(false);
      onFinish();
    }
  };

  return (
    <div className="flex flex-col flex-1 gap-4">
      <h2 className="text-screen-title font-semibold text-text">Optional: sign in</h2>
      <p className="text-body text-muted">
        Sign in to sync your analysis history across devices. All features work without an account.
      </p>

      <button
        onClick={handleGoogleSignIn}
        disabled={signingIn}
        className="w-full py-2.5 border border-border text-text rounded-input font-medium hover:bg-surface transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        {signingIn ? 'Signing in...' : 'Sync history with Google'}
      </button>

      <button
        onClick={onFinish}
        className="w-full py-2.5 bg-accent text-white rounded-input font-medium hover:opacity-90 transition-opacity mt-2"
      >
        Continue without an account
      </button>
    </div>
  );
}
