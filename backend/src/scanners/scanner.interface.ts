import { NormalizedFinding } from '../findings/finding.types';
import { ScannerInput } from './scanner.types';

export interface Scanner {
  readonly name: string;
  scan(input: ScannerInput): Promise<NormalizedFinding[]>;
}
