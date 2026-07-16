export type ScanStatus =
  | 'QUEUED'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED';

export type ScanStage =
  | 'QUEUED'
  | 'CLONING'
  | 'SCANNING'
  | 'DEDUPLICATING'
  | 'COLLECTING_CONTEXT'
  | 'AI_REVIEW'
  | 'COMPLETED'
  | 'FAILED';

export type FindingSource = 'SEMGREP' | 'OSV';

export type FindingCategory = 'CODE' | 'DEPENDENCY';

export type FindingFilter = 'ALL' | 'CODE' | 'DEPENDENCY';

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export type AiVerdict =
  | 'LIKELY_TRUE_POSITIVE'
  | 'LIKELY_FALSE_POSITIVE'
  | 'NEEDS_REVIEW';

export interface AiReview {
  verdict: AiVerdict;
  confidence: number;
  explanation: string;
  suggestedFix?: string | null;
}

export interface Finding {
  id: string;
  fingerprint: string;
  source: FindingSource;
  category: FindingCategory;
  severity: Severity;
  ruleId: string | null;
  title: string;
  description: string;
  cwe: string | null;
  cve: string | null;
  filePath: string | null;
  startLine: number | null;
  endLine: number | null;
  codeSnippet: string | null;
  packageName: string | null;
  packageVersion: string | null;
  fixedVersion: string | null;
  createdAt: string;
  aiReview: AiReview | null;
}

export interface FindingSummary {
  id: string;
  fingerprint: string;
  source: FindingSource;
  category: FindingCategory;
  severity: Severity;
  title: string;
  cwe?: string;
  cve?: string;
  filePath?: string;
  startLine?: number;
  packageName?: string;
  packageVersion?: string;
  fixedVersion?: string;
  aiReview?: AiReview | null;
}

export interface ScanDetail {
  id: string;
  repositoryUrl: string;
  status: ScanStatus;
  stage: ScanStage;
  progress: number;
  codeFindings: number;
  dependencyFindings: number;
  totalFindings: number;
  createdAt: string;
  updatedAt: string;
  errorMessage: string | null;
  findings: Finding[];
}

export interface CreateScanResponse {
  id: string;
  status: 'QUEUED';
}

export type ScanEvent =
  | { type: 'STAGE_CHANGED'; stage: ScanStage; progress: number }
  | { type: 'SCANNERS_COMPLETED'; codeFindings: number; dependencyFindings: number }
  | { type: 'DEDUPLICATION_COMPLETED'; before: number; after: number }
  | { type: 'AI_REVIEW_PROGRESS'; completed: number; total: number }
  | { type: 'FINDING_READY'; finding: FindingSummary }
  | { type: 'AI_REVIEW_SKIPPED'; reason: 'NOT_CONFIGURED' }
  | { type: 'SCAN_COMPLETED' }
  | { type: 'SCAN_FAILED'; message: string };
