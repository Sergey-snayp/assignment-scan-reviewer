export enum ScanStatus {
  PENDING = 'PENDING',
  CLONING = 'CLONING',
  SCANNING = 'SCANNING',
  ANALYZING = 'ANALYZING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export enum ScanStep {
  CLONE = 'CLONE',
  SEMGREP = 'SEMGREP',
  OSV = 'OSV',
  DEDUP = 'DEDUP',
  CONTEXT = 'CONTEXT',
  AI_REVIEW = 'AI_REVIEW',
  SAVE = 'SAVE',
}

export interface ScanProgress {
  totalFindings?: number;
  analyzedFindings?: number;
}

export interface ScanEvent {
  scanId: string;
  status: ScanStatus;
  step?: ScanStep;
  progress?: ScanProgress;
  error?: string;
  timestamp: string;
}
