export type ScanStatus =
  | 'PENDING'
  | 'CLONING'
  | 'SCANNING'
  | 'ANALYZING'
  | 'COMPLETED'
  | 'FAILED';

export interface Scan {
  id: string;
  repositoryUrl: string;
  status: ScanStatus;
  error?: string;
  createdAt: string;
  completedAt?: string;
}

export interface Finding {
  id: string;
  fingerprint: string;
  source: string;
  type: string;
  severity: string;
  title: string;
  description: string;
  filePath?: string;
  startLine?: number;
  endLine?: number;
  snippet?: string;
  ruleId?: string;
  packageName?: string;
  packageVersion?: string;
  fixedVersion?: string;
  cveIds: string[];
  aiExplanation?: string;
  aiSuggestion?: string;
  aiSeverity?: string;
  aiConfidence?: number;
  contextSnippet?: string;
}

export interface ScanProgress {
  totalFindings?: number;
  analyzedFindings?: number;
}

export interface ScanEvent {
  scanId: string;
  status: ScanStatus;
  step?: string;
  progress?: ScanProgress;
  error?: string;
}
