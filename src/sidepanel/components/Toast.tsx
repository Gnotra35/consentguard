import { useEffect, useState, useCallback } from 'react';

export type ToastKind = 'success' | 'error' | 'info';

interface ToastProps {
  message: string;
  kind?: ToastKind;
  onDismiss: () => void;
}

export function Toast({ message, kind = 'success', onDismiss }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 3000);
    return () => clearTimeout(t);
  }, [onDismiss]);

  const bg =
    kind === 'success'
      ? 'bg-ondevice'
      : kind === 'error'
        ? 'bg-risk-high'
        : 'bg-cloud';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-chip ${bg} text-white text-caption font-medium shadow-lg z-50 whitespace-nowrap`}
    >
      {message}
    </div>
  );
}

// Toast state manager hook
export function useToast() {
  const [toast, setToast] = useState<{
    message: string;
    kind: ToastKind;
  } | null>(null);

  const show = useCallback((message: string, kind: ToastKind = 'success') => {
    setToast({ message, kind });
  }, []);

  const dismiss = useCallback(() => setToast(null), []);

  const ToastComponent = toast ? (
    <Toast message={toast.message} kind={toast.kind} onDismiss={dismiss} />
  ) : null;

  return { show, ToastComponent };
}

