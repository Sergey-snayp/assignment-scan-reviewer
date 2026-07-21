import { NormalizedFinding } from '../findings/finding.types';

export interface ScannerInput {
  repositoryPath: string;
}

/**
 * Distinguishes "scanned and found nothing" from "could not scan".
 * Collapsing these into an empty finding list reports an unscanned repository
 * as clean, which is the worst failure mode for a security tool.
 */
export type ScannerStatus =
  | 'OK' // Scanner ran to completion. `findings` is authoritative.
  | 'NO_SOURCES'; // Nothing scannable found (e.g. no lockfile). NOT a clean result.

export interface ScanOutcome {
  status: ScannerStatus;
  findings: NormalizedFinding[];
  /** Human-readable reason, present when status is not OK. */
  detail?: string;
}
