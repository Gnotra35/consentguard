import { Settings, ShieldCheck } from 'lucide-react';
import { StatusChip } from './StatusChip.js';

interface HeaderProps {
  onOpenSettings: () => void;
}

export function Header({ onOpenSettings }: HeaderProps) {
  return (
    <header className="panel-header">
      <div className="panel-brand">
        <div className="panel-brand__mark" aria-hidden="true">
          <ShieldCheck size={18} strokeWidth={1.8} />
        </div>
        <span className="panel-brand__name">ConsentGuard</span>
      </div>

      <div className="flex items-center gap-2">
        <StatusChip />
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="panel-icon-button"
        >
          <Settings size={16} />
        </button>
      </div>
    </header>
  );
}
