import { CSSProperties } from 'react';

interface ScanCountersProps {
  codeFindings: number;
  dependencyFindings: number;
  totalFindings: number;
}

function safeCount(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

const counterStyle: CSSProperties = {
  display: 'inline-block',
  padding: '8px 16px',
  textAlign: 'center',
  backgroundColor: '#f5f5f5',
  borderRadius: 4,
  minWidth: 80,
};

export function ScanCounters({
  codeFindings,
  dependencyFindings,
  totalFindings,
}: ScanCountersProps) {
  return (
    <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
      <div style={counterStyle}>
        <div style={{ fontSize: 20, fontWeight: 600 }}>{safeCount(totalFindings)}</div>
        <div style={{ fontSize: 12, color: '#666' }}>Total</div>
      </div>
      <div style={counterStyle}>
        <div style={{ fontSize: 20, fontWeight: 600 }}>{safeCount(codeFindings)}</div>
        <div style={{ fontSize: 12, color: '#666' }}>Code</div>
      </div>
      <div style={counterStyle}>
        <div style={{ fontSize: 20, fontWeight: 600 }}>{safeCount(dependencyFindings)}</div>
        <div style={{ fontSize: 12, color: '#666' }}>Dependency</div>
      </div>
    </div>
  );
}
