import { Cloud } from 'lucide-react';
import type { AiMeta } from '../../types/index.js';
import { copy } from '../copy.js';

interface HybridBadgeProps {
  meta: AiMeta;
}

const reasonLabels: Record<string, string> = {
  'model-available': 'model available',
  'input-too-long': 'input too long for on-device',
  'model-unavailable': 'model unavailable on this device',
  'timeout-fallback': 'on-device timed out, used cloud',
  offline: 'offline',
  'user-setting': 'your setting',
  'local-only-task': 'sensitive data stays local',
};

export function HybridBadge({ meta }: HybridBadgeProps) {
  const isOnDevice = meta.path === 'on-device';
  const reasonText = reasonLabels[meta.reason] ?? meta.reason;

  return (
    <div className="flex flex-col gap-1 p-3 rounded-card border border-border bg-surface">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-chip text-caption font-semibold ${
              isOnDevice
                ? 'bg-green-100 text-ondevice dark:bg-green-950'
                : 'bg-blue-100 text-cloud dark:bg-blue-950'
            }`}
            title={`Processed ${isOnDevice ? 'on-device' : 'in the cloud'} — ${reasonText}`}
          >
            {isOnDevice ? (
              <>
                <span className="w-2 h-2 rounded-full bg-ondevice inline-block" />
                {copy.badgeOnDevice}
              </>
            ) : (
              <>
                <Cloud size={12} />
                {copy.badgeCloud}
              </>
            )}
          </span>
          <span className="text-caption text-muted">{reasonText}</span>
        </div>
        {meta.ms > 0 && <span className="text-caption text-muted">{meta.ms}ms</span>}
      </div>
      <p className="text-caption text-muted">
        {isOnDevice ? copy.noticeOnDevice : copy.noticeCloud}
      </p>
    </div>
  );
}
