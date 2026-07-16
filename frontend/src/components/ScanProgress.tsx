import { ScanStatus } from '../types/scan.types';

interface Props {
  status: ScanStatus;
  step?: string;
  error: string | null;
}

const STATUS_LABELS: Record<ScanStatus, string> = {
  PENDING: 'Waiting to start...',
  CLONING: 'Cloning repository...',
  SCANNING: 'Running security scanners...',
  ANALYZING: 'Analyzing findings with AI...',
  COMPLETED: 'Scan complete',
  FAILED: 'Scan failed',
};

export function ScanProgress({ status, step, error }: Props) {
  const className = [
    'progress-bar',
    status === 'FAILED' ? 'failed' : '',
    status === 'COMPLETED' ? 'completed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={className}>
      <div className="status">{STATUS_LABELS[status]}</div>
      {step && status !== 'COMPLETED' && status !== 'FAILED' && (
        <div className="step">Step: {step}</div>
      )}
      {error && <div className="error">{error}</div>}
    </div>
  );
}
