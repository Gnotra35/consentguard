import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  error: Error | string;
  onRetry?: () => void;
}

export function ErrorState({ error, onRetry }: ErrorStateProps) {
  const message = (typeof error === 'string' ? error : error.message).trim();

  return (
    <div className="panel-empty">
      <div className="panel-empty__icon panel-empty__icon--error" aria-hidden="true">
        <AlertCircle size={24} />
      </div>
      <div role="alert" className="w-full min-w-0">
        <p className="text-body font-semibold text-text">Something went wrong</p>
        <p className="text-caption text-muted mt-1 [overflow-wrap:anywhere]">
          {message || 'The operation failed without an error message. Try again.'}
        </p>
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

