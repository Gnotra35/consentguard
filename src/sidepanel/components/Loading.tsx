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
    <div className="flex flex-col gap-2 py-4" aria-live="polite">
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <div key={i} className={`flex items-center gap-2 text-body ${done ? 'text-muted line-through' : active ? 'text-text font-medium' : 'text-muted opacity-50'}`}>
            {done ? (
              <span className="w-4 h-4 rounded-full bg-ondevice text-white flex items-center justify-center text-[10px]">✓</span>
            ) : active ? (
              <span className="w-4 h-4 rounded-full border-2 border-accent border-t-transparent animate-spin inline-block" />
            ) : (
              <span className="w-4 h-4 rounded-full border border-muted" />
            )}
            {step}
          </div>
        );
      })}
    </div>
  );
}

