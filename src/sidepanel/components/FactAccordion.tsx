import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface FactAccordionProps {
  title: string;
  items: string[];
  defaultOpen?: boolean;
  count?: number;
  highlight?: boolean; // Red flags open by default when high
}

export function FactAccordion({ title, items, defaultOpen = false, count, highlight = false }: FactAccordionProps) {
  const [open, setOpen] = useState(defaultOpen);

  if (items.length === 0) return null;

  return (
    <div className={`panel-card overflow-hidden ${highlight ? 'border-risk-high' : ''}`}>
      <button
        onClick={() => setOpen((v) => !v)}
        className={`w-full flex items-center justify-between gap-2 px-4 py-3 text-body font-medium text-left transition-colors hover:bg-accent-soft focus-visible:outline-offset-[-3px] ${highlight ? 'text-risk-high' : 'text-text'}`}
        aria-expanded={open}
      >
        <span>
          {title}
          {count !== undefined && (
            <span className="ml-2 text-caption text-muted">({count})</span>
          )}
        </span>
        {open ? <ChevronDown size={16} className="text-muted" /> : <ChevronRight size={16} className="text-muted" />}
      </button>

      {open && (
        <ul className="px-3 pb-3 pt-1 space-y-1 bg-surface">
          {items.map((item, i) => (
            <li key={i} className="flex items-start gap-2 text-body text-text">
              <span className="mt-1 w-1.5 h-1.5 rounded-full bg-muted flex-shrink-0" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

