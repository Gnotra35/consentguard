import React from 'react';
import { Shield, Mail, Phone, CreditCard, Calendar, User, MapPin, Hash, Check } from 'lucide-react';
import type { PiiFinding, PiiType } from '../../types/index.js';

const typeIcon: Record<PiiType, React.ReactNode> = {
  email: <Mail size={14} />,
  'phone-in': <Phone size={14} />,
  aadhaar: <Hash size={14} />,
  pan: <Hash size={14} />,
  card: <CreditCard size={14} />,
  ifsc: <Hash size={14} />,
  dob: <Calendar size={14} />,
  name: <User size={14} />,
  address: <MapPin size={14} />,
  other: <Shield size={14} />,
};

const typeLabel: Record<PiiType, string> = {
  email: 'Email',
  'phone-in': 'Phone',
  aadhaar: 'Aadhaar',
  pan: 'PAN',
  card: 'Card number',
  ifsc: 'IFSC',
  dob: 'Date of birth',
  name: 'Name',
  address: 'Address',
  other: 'Personal data',
};

interface PiiListProps {
  findings: PiiFinding[];
  redacted: Set<number>;
  onRedact: (index: number) => void;
  onRedactAll: () => void;
}

export function PiiList({ findings, redacted, onRedact, onRedactAll }: PiiListProps) {
  if (findings.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-body font-semibold text-text">
          {findings.length} sensitive {findings.length === 1 ? 'item' : 'items'} found
        </span>
        {findings.length > 1 && (
          <button
            onClick={onRedactAll}
            className="text-caption font-medium text-accent hover:underline"
          >
            Redact all
          </button>
        )}
      </div>

      {findings.map((f, i) => {
        const isRedacted = redacted.has(i);
        return (
          <div
            key={`${f.type}-${f.start}-${i}`}
            className={`flex items-center gap-2 p-2 rounded-input border ${
              isRedacted
                ? 'border-green-200 bg-green-50 dark:bg-green-950 dark:border-green-800'
                : 'border-border bg-surface'
            }`}
          >
            <span className="text-muted">{typeIcon[f.type]}</span>
            <span className="flex-1 min-w-0 truncate">
              <span className="text-caption text-muted">{typeLabel[f.type]}</span>
              <span
                className={`ml-2 text-body font-mono ${
                  isRedacted ? 'line-through text-muted' : 'text-text'
                }`}
              >
                {f.masked}
              </span>
              {f.source === 'model' && (
                <span className="ml-1 text-caption text-muted">(AI)</span>
              )}
            </span>
            <button
              onClick={() => onRedact(i)}
              disabled={isRedacted}
              aria-label={isRedacted ? 'Already redacted' : `Redact ${typeLabel[f.type]}`}
              className={`flex items-center gap-1 px-2 py-1 rounded-input text-caption font-medium transition-colors ${
                isRedacted
                  ? 'bg-green-100 text-ondevice cursor-default dark:bg-green-950'
                  : 'bg-accent-soft text-accent hover:bg-accent hover:text-white'
              }`}
            >
              {isRedacted ? <Check size={12} /> : 'Redact'}
            </button>
          </div>
        );
      })}
    </div>
  );
}
