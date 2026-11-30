import { Check } from 'lucide-react';

interface LoadingProps {
  text?: string;
}

export function Loading({ text }: LoadingProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10">
      <div
        className="w-8 h-8 rounded-full border-2 border-border border-t-accent animate-spin"
        aria-label="Loading"
      />
      {text && <p className="text-body text-muted text-center">{text}</p>}
    </div>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2 animate-pulse">
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="h-4 bg-border rounded"
          style={{ width: `${60 + Math.random() * 35}%` }}
        />
      ))}
    </div>
  );
}

interface StepProgressProps {
  steps: string[];
  current: number;
}

export function StepProgress({ steps, current }: StepProgressProps) {
  return (
    <ol className="scan-steps" aria-live="polite">
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={step} className="scan-steps__row" aria-current={active ? 'step' : undefined}>
            {done ? (
              <Check size={16} className="text-ondevice shrink-0" aria-label="Complete" />
            ) : active ? (
              <span className="w-4 h-4 shrink-0 rounded-full border-2 border-accent border-t-transparent animate-spin" aria-hidden="true" />
            ) : (
              <span className="w-4 h-4 shrink-0 rounded-full border border-muted" aria-hidden="true" />
            )}
            {step}
          </li>
        );
      })}
    </ol>
  );
}
