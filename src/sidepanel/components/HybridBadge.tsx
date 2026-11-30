import { Cloud } from 'lucide-react';
import type { AiMeta } from '../../types/index.js';
import { copy, inferenceReason } from '../copy.js';

interface HybridBadgeProps {
  meta: AiMeta;
}

export function HybridBadge({ meta }: HybridBadgeProps) {
  const isOnDevice = meta.path === 'on-device';
  const reasonText = inferenceReason(meta);

  return (
    <div className="panel-card flex flex-col gap-1.5 p-3">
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
