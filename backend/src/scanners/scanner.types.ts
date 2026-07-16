import { NormalizedFinding } from '../findings/finding.types';

export interface ScannerResult {
  scanner: string;
  findings: NormalizedFinding[];
  errors: string[];
}
