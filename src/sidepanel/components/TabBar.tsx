import { FileText, Shield, FileEdit, History, type LucideIcon } from 'lucide-react';
import type { TabId } from '../App.js';

interface TabBarProps {
  active: TabId;
  onChange: (tab: TabId) => void;
  shieldBadge?: number;
}

const tabs: Array<{ id: TabId; label: string; Icon: LucideIcon }> = [
  { id: 'summary', label: 'Summary', Icon: FileText },
  { id: 'shield', label: 'Shield', Icon: Shield },
  { id: 'request', label: 'Request', Icon: FileEdit },
  { id: 'history', label: 'History', Icon: History },
];

export function TabBar({ active, onChange, shieldBadge = 0 }: TabBarProps) {
  return (
    <nav
      className="flex border-t border-border bg-surface"
      aria-label="Main navigation"
    >
      {tabs.map(({ id, label, Icon }) => {
        const isActive = active === id;
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            aria-current={isActive ? 'page' : undefined}
            className={`relative flex flex-col items-center gap-1 flex-1 py-2 px-1 text-caption font-medium transition-colors ${
              isActive
                ? 'text-accent border-t-2 border-accent -mt-px'
                : 'text-muted hover:text-text'
            }`}
          >
            <div className="relative">
              <Icon size={20} />
              {id === 'shield' && shieldBadge > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 flex items-center justify-center rounded-chip bg-risk-high text-white text-[10px] font-bold px-1">
                  {shieldBadge > 99 ? '99+' : shieldBadge}
                </span>
              )}
            </div>
            {label}
          </button>
        );
      })}
    </nav>
  );
}

