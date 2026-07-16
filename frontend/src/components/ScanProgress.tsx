import { ScanStage } from '../types/scan.types';

interface ScanProgressProps {
  stage: ScanStage;
  progress: number;
  connected: boolean;
}

const STAGE_LABELS: Record<ScanStage, string> = {
  QUEUED: 'Waiting to start…',
  CLONING: 'Cloning repository…',
  SCANNING: 'Running security scanners…',
  DEDUPLICATING: 'Deduplicating findings…',
  COLLECTING_CONTEXT: 'Collecting code context…',
  AI_REVIEW: 'Running AI review…',
  COMPLETED: 'Scan complete',
  FAILED: 'Scan failed',
};

export function ScanProgress({ stage, progress, connected }: ScanProgressProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const isTerminal = stage === 'COMPLETED' || stage === 'FAILED';

  const barColor =
    stage === 'FAILED' ? '#d32f2f' : stage === 'COMPLETED' ? '#388e3c' : '#1976d2';

  return (
    <div style={{ marginBottom: 16 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 6,
        }}
      >
        <span style={{ fontWeight: 500 }}>{STAGE_LABELS[stage]}</span>
        <span style={{ fontSize: 13, color: '#666' }}>{clamped}%</span>
      </div>
      <div
        style={{
          width: '100%',
          height: 8,
          backgroundColor: '#e0e0e0',
          borderRadius: 4,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${clamped}%`,
            height: '100%',
            backgroundColor: barColor,
            borderRadius: 4,
            transition: 'width 0.3s ease',
          }}
        />
      </div>
      {!isTerminal && (
        <div
          style={{
            fontSize: 12,
            color: connected ? '#388e3c' : '#f57c00',
            marginTop: 4,
          }}
        >
          {connected ? 'Live updates connected' : 'Live updates disconnected'}
        </div>
      )}
    </div>
  );
}
