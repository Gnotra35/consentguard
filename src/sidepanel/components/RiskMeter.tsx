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

  return (
    <div
      className="risk-meter panel-card"
      role="meter"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Risk score ${clamped} out of 100, ${level}`}
    >
      <div>
        <p className="text-caption font-medium text-muted">Privacy policy</p>
        <p className="panel-title">Risk score</p>
        <p className="risk-meter__level" style={{ color: levelColor[level] }}>
          <span aria-hidden="true" />
          {level.toUpperCase()}
        </p>
      </div>
      <div
        className="risk-meter__dial"
        style={{
          background: `conic-gradient(${levelColor[level]} ${clamped}%, var(--border) ${clamped}%)`,
        }}
      >
        <div className="risk-meter__value">
          <strong>{clamped}</strong>
          <span>/ 100</span>
        </div>
      </div>
    </div>
  );
}
