import { useState } from 'react';
import { Cpu, Cloud, Download } from 'lucide-react';
import { useAppStore } from '../store.js';

export function StatusChip() {
  const { modelAvailability, modelDownloadProgress } = useAppStore();
  const [showPopover, setShowPopover] = useState(false);

  const label =
    modelAvailability === 'available'
      ? 'Ready'
      : modelAvailability === 'downloading'
        ? `${modelDownloadProgress}%`
        : 'Cloud only';

  const icon =
    modelAvailability === 'available' ? (
      <Cpu size={12} className="text-ondevice" />
    ) : modelAvailability === 'downloading' ? (
      <Download size={12} className="text-muted animate-pulse" />
    ) : (
      <Cloud size={12} className="text-cloud" />
    );

  const chipClass =
    modelAvailability === 'available'
      ? 'bg-green-50 text-ondevice border-green-200 dark:bg-green-950 dark:border-green-800'
      : modelAvailability === 'downloading'
        ? 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-950 dark:border-amber-800'
        : 'bg-blue-50 text-cloud border-blue-200 dark:bg-blue-950 dark:border-blue-800';

  return (
    <div className="relative">
      <button
        onClick={() => setShowPopover((v) => !v)}
        aria-label={`AI model status: ${label}`}
        className={`flex items-center gap-1 px-2 py-1 rounded-chip border text-caption font-medium transition-colors ${chipClass}`}
      >
        {icon}
        {label}
      </button>

      {showPopover && (
        <div className="absolute right-0 top-full mt-1 w-64 p-3 bg-surface border border-border rounded-card shadow-lg z-50 text-caption text-text">
          <p className="font-semibold mb-1">AI Model Status</p>
          {modelAvailability === 'available' && (
            <p>Gemini Nano is ready on your device. Analyses run locally.</p>
          )}
          {modelAvailability === 'downloading' && (
            <p>
              Gemini Nano is downloading ({modelDownloadProgress}%). Cloud
              fallback is active until ready.
            </p>
          )}
          {modelAvailability === 'unavailable' && (
            <p>
              On-device model is not available. Cloud fallback will be used for
              analysis. PII Shield uses patterns only.
            </p>
          )}
          {modelAvailability === 'downloadable' && (
            <p>
              Gemini Nano can be downloaded. Go to Settings to start the
              download.
            </p>
          )}
          <a
            href="https://developer.chrome.com/docs/ai/built-in"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 block text-accent underline"
          >
            Setup guide ↗
          </a>
          <button
            onClick={() => setShowPopover(false)}
            className="mt-2 w-full text-center text-muted hover:text-text"
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}

