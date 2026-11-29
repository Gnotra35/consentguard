import { Settings } from 'lucide-react';
import { StatusChip } from './StatusChip.js';

interface HeaderProps {
  onOpenSettings: () => void;
}

export function Header({ onOpenSettings }: HeaderProps) {
  return (
    <header className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 bg-surface border-b border-border shadow-sm">
      <div className="flex items-center gap-2">
        <svg width="28" height="28" viewBox="0 0 128 128" aria-hidden="true">
          <defs>
            <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#4F46E5" />
              <stop offset="1" stopColor="#7C3AED" />
            </linearGradient>
          </defs>
          <path
            d="M64 8 L110 26 V62 C110 90 90 110 64 120 C38 110 18 90 18 62 V26 Z"
            fill="url(#logo-g)"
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

        <span className="font-semibold text-subtitle text-text">
          <span>Consent</span>
          <span className="text-accent">Guard</span>
        </span>
      </div>

      <div className="flex items-center gap-2">
        <StatusChip />
        <button
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="p-1.5 rounded-input hover:bg-accent-soft text-muted hover:text-accent transition-colors"
        >
          <Settings size={18} />
        </button>
      </div>
    </header>
  );
}
