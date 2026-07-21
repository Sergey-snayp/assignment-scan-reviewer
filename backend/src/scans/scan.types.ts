import { FindingSource, FindingCategory, Severity } from '../findings/finding.types';
import { AiVerdict } from '../ai/ai.types';
import { ScannerStatus } from '../scanners/scanner.types';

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
  aiReview?: {
    verdict: AiVerdict;
    confidence: number;
    explanation: string;
    suggestedFix?: string;
  } | null;
}

export type ScanEvent =
  | { type: 'STAGE_CHANGED'; stage: ScanStage; progress: number }
  | {
      type: 'SCANNERS_COMPLETED';
      codeFindings: number;
      dependencyFindings: number;
      /**
       * 'NO_SOURCES' means nothing scannable was found, so `dependencyFindings: 0`
       * must not be presented as "no vulnerabilities".
       */
      dependencyStatus: ScannerStatus;
      dependencyDetail?: string;
    }
  | { type: 'DEDUPLICATION_COMPLETED'; before: number; after: number }
  | { type: 'AI_REVIEW_PROGRESS'; completed: number; total: number }
  | { type: 'FINDING_READY'; finding: FindingSummary }
  | { type: 'AI_REVIEW_SKIPPED'; reason: 'NOT_CONFIGURED' }
  | { type: 'SCAN_COMPLETED' }
  | { type: 'SCAN_FAILED'; message: string };
