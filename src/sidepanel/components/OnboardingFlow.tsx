import { useState } from 'react';
import { Cpu, Download } from 'lucide-react';
import { useAppStore } from '../store.js';
import { checkAvailability, downloadOnDeviceModel } from '../../lib/ai.js';
import { hasFirebaseConfig, hasGoogleOAuthConfig, signInErrorMessage, signInWithGoogle } from '../../lib/firebase.js';
import type { ModelAvailability } from '../../types/index.js';
import { SecurityArt } from './SecurityArt.js';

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
    <div className="panel-frame panel-onboarding">
      <div className="panel-main panel-screen">
        {steps[step]}
        <div className="flex gap-1.5 justify-center" aria-label={`Setup step ${step + 1} of ${steps.length}`}>
          {steps.map((_, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={`h-2 rounded-full ${i === step ? 'w-5 bg-accent' : 'w-2 bg-border'}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function WelcomeStep({ onNext }: { onNext: () => void }) {
  return (
    <div className="cg-welcome">
      <style>{WELCOME_STYLES}</style>
      <div className="onboarding-art">
        <svg className="cg-welcome-waves" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d="M0 90q100-50 200 0t200 0 200 0 200 0" />
          <path d="M0 100q100-55 200 0t200 0 200 0 200 0" />
          <path d="M0 110q100-40 200 0t200 0 200 0 200 0" />
        </svg>
        <SecurityArt />
        <div className="min-w-0">
          <p className="cg-welcome-brand">ConsentGuard</p>
          <h1>Your Data. Your Control.</h1>
          <p className="cg-welcome-description">Understand privacy policies and spot sensitive information before sharing it.</p>
        </div>
      </div>

      <ul className="panel-card cg-welcome-promises">
        {[
          'Your personal data never leaves your device in PII Shield.',
          'You always see where your data was processed.',
          'We never store the pages you read.',
          'No tracking, no ads, no analytics.',
        ].map((promise, i) => (
          <li key={i}>
            <span aria-hidden="true">✓</span>
            <span>{promise}</span>
          </li>
        ))}
      </ul>

      <div className="cg-welcome-actions">
      <button
        onClick={onNext}
        className="cg-welcome-next"
      >
        Next
      </button>
      <button
        onClick={() => useAppStore.getState().setOnboardingDone(true)}
        className="cg-welcome-skip"
      >
        Skip
      </button>
      </div>
    </div>
  );
}

const WELCOME_STYLES = `
  .panel-onboarding .cg-welcome { display: grid; gap: 9px; }
  .panel-onboarding .cg-welcome .onboarding-art {
    position: relative; isolation: isolate; overflow: clip; display: flex; align-items: flex-start; gap: 10px;
    padding: 13px; color: #fffdf8; border-color: #d4a853b3; border-radius: 12px;
    background: radial-gradient(ellipse at top right,#ffb87335,transparent 67%),linear-gradient(115deg,#2c1810,#5d3825);
  }
  .cg-welcome-brand { color: #ffce9c; font-size: .74rem; font-weight: 710; letter-spacing: .06em; }
  .cg-welcome h1 { font-size: clamp(1.15rem,5vw,1.5rem); font-weight: 740; line-height: 1.16; letter-spacing: -.035em; margin-top: 2px; }
  .cg-welcome-description { color: #f0ddc9; font-size: .88rem; line-height: 1.4; margin-top: 4px; }
  .cg-welcome-waves { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: hidden; }
  .cg-welcome-waves path { fill: none; stroke: #d4a853; opacity: .32; }
  .cg-welcome-waves path:nth-child(2) { stroke: #ffb873; opacity: .26; }
  .panel-onboarding .cg-welcome .cg-welcome-promises { padding: 3px 10px; }
  .cg-welcome-promises li { display: flex; align-items: start; gap: 7px; padding-block: 7px; font-size: .88rem; }
  .cg-welcome-promises li + li { border-top: 1px solid var(--border); }
  .cg-welcome-promises li > span:first-child { color: var(--ondevice); flex: none; font-weight: 700; }
  .cg-welcome-actions { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 7px; }
  .cg-welcome-actions button { min-height: 37px; padding: 5px 12px; border: 1px solid var(--border); border-radius: 8px; font-weight: 660; }
  .cg-welcome-actions .cg-welcome-next { color: var(--primary-text); background: var(--primary-fill); }
  .cg-welcome-actions .cg-welcome-next:hover { box-shadow: 0 0 12px #d4a85366; }
  .cg-welcome-actions .cg-welcome-skip { color: var(--accent); background: var(--surface); }
  .cg-welcome-actions .cg-welcome-skip:hover { background: var(--accent-soft); }
  .cg-welcome-actions button:active { transform: translateY(1px); }
  @media (max-width: 300px) and (max-height: 365px) {
    .panel-onboarding .cg-welcome { gap: 6px; }
    .panel-onboarding .cg-welcome .onboarding-art { padding: 8px; }
    .cg-welcome-description { font-size: .8rem; }
    .cg-welcome-promises li { padding-block: 4px; font-size: .84rem; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .cg-welcome { animation: cg-welcome-enter .25s ease-out; }
    .cg-welcome-waves path { animation: cg-welcome-wave 9s linear infinite; }
    .cg-welcome-waves path:nth-child(2) { animation-duration: 13s; animation-direction: reverse; }
    .cg-welcome-waves path:nth-child(3) { animation-duration: 17s; }
    .cg-welcome-actions button { transition: background-color .16s ease,box-shadow .16s ease,transform .12s ease; }
  }
  @keyframes cg-welcome-enter { from { opacity: .7; transform: translateY(4px); } }
  @keyframes cg-welcome-wave { to { transform: translateX(-400px); } }
`;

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
  const [error, setError] = useState<string | null>(null);
  const googleConfigured = hasFirebaseConfig() && hasGoogleOAuthConfig();

  const handleGoogleSignIn = async () => {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
      onFinish();
    } catch (error) {
      setError(signInErrorMessage(error, 'google'));
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 gap-4">
      <h2 className="text-screen-title font-semibold text-text">Optional: sign in</h2>
      <p className="text-body text-muted">
        Sign in to sync your analysis history across devices. All features work without an account.
      </p>

      {googleConfigured && <button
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
      </button>}
      {error && <p role="alert" className="text-caption text-risk-high break-words">{error}</p>}

      <button
        onClick={onFinish}
        className="w-full py-2.5 bg-accent text-white rounded-input font-medium hover:opacity-90 transition-opacity mt-2"
      >
        Continue without an account
      </button>
    </div>
  );
}
