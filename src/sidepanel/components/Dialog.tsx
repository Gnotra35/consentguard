import { useEffect, useRef } from 'react';

interface DialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function Dialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}: DialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      previousFocusRef.current?.focus();
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="panel-dialog fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cg-dialog-title"
    >
      <div className="w-full max-w-sm bg-surface border border-border rounded-card p-4 shadow-lg flex flex-col gap-3">
        <h2 id="cg-dialog-title" className="text-subtitle font-semibold text-text">
          {title}
        </h2>
        <p className="text-body text-muted">{description}</p>
        <div className="flex gap-2 justify-end mt-1">
          <button
            ref={cancelRef}
            onClick={onCancel}
            className="px-3 py-1.5 border border-border rounded-input text-body text-text hover:bg-bg transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className={`px-3 py-1.5 rounded-input text-body font-medium text-white transition-opacity hover:opacity-90 ${
              danger ? 'bg-risk-high' : 'bg-accent'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

