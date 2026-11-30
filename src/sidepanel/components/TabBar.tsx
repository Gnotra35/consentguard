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
      className="panel-nav"
      aria-label="Main navigation"
    >
      {tabs.map(({ id, label, Icon }) => {
        const isActive = active === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-current={isActive ? 'page' : undefined}
            className="panel-nav__button"
          >
            <div className="panel-nav__icon">
              <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
              {id === 'shield' && shieldBadge > 0 && (
                <span className="panel-nav__count">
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

