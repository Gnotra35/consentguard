import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  error: Error | string;
  onRetry?: () => void;
}

export function ErrorState({ error, onRetry }: ErrorStateProps) {
  const message = typeof error === 'string' ? error : error.message;

  return (
    <div className="flex flex-col items-center gap-3 py-10 px-4 text-center">
      <AlertCircle size={32} className="text-risk-high" />
      <div>
        <p className="text-body font-semibold text-text">Something went wrong</p>
        <p className="text-caption text-muted mt-1">{message}</p>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="flex items-center gap-1.5 px-4 py-2 bg-accent text-white rounded-input text-body font-medium hover:opacity-90 transition-opacity"
        >
          <RefreshCw size={14} />
          Retry
        </button>
      )}
    </div>
  );
}

