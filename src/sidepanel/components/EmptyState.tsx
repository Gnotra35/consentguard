import React from 'react';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="panel-empty">
      {icon && <div className="panel-empty__icon" aria-hidden="true">{icon}</div>}
      <div>
        <p className="text-subtitle font-semibold text-text">{title}</p>
        {description && (
          <p className="text-body text-muted mt-1">{description}</p>
        )}
      </div>
      {action && <div className="w-full max-w-xs">{action}</div>}
    </div>
  );
}

