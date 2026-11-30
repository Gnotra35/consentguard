import { ShieldCheck } from 'lucide-react';

export function SecurityArt({ scanning = false }: { scanning?: boolean }) {
  return (
    <div className={`security-art${scanning ? ' security-art--scanning' : ''}`} aria-hidden="true">
      <div className="security-art__chip">
        <div className="security-art__edge" />
        <div className="security-art__face">
          <ShieldCheck size={22} strokeWidth={1.65} />
        </div>
      </div>
      {scanning && <div className="security-art__scan" />}
    </div>
  );
}
