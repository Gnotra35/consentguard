import type { RiskResult } from '../../types/index.js';

interface RiskMeterProps {
  result: RiskResult;
}

const levelColor: Record<RiskResult['level'], string> = {
  Low: 'var(--risk-low)',
  Medium: 'var(--risk-med)',
  High: 'var(--risk-high)',
};

export function RiskMeter({ result }: RiskMeterProps) {
  const { score, level } = result;
  const clamped = Math.max(0, Math.min(100, score));

  // Semicircle arc of radius 60 centered at (80, 76): length = pi * 60 ≈ 188.5
  const radius = 60;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div
      className="flex flex-col items-center"
      role="meter"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Risk score ${clamped} out of 100, ${level}`}
    >
      <div className="relative w-40 h-24">
        <svg viewBox="0 0 160 92" className="w-full h-full" aria-hidden="true">
          <path
            d="M 20 76 A 60 60 0 0 1 140 76"
            fill="none"
            stroke="var(--border)"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d="M 20 76 A 60 60 0 0 1 140 76"
            fill="none"
            stroke={levelColor[level]}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-200"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-end pb-1">
          <span
            className="text-risk-num font-bold leading-none"
            style={{ color: levelColor[level] }}
          >
            {clamped}
          </span>
          <span
            className="text-caption font-semibold mt-1 tracking-wide"
            style={{ color: levelColor[level] }}
          >
            {level.toUpperCase()}
          </span>
        </div>
      </div>
    </div>
  );
}
