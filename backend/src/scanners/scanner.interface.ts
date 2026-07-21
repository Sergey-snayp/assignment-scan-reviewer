import { ScannerInput, ScanOutcome } from './scanner.types';

export interface Scanner {
  readonly name: string;
  scan(input: ScannerInput): Promise<ScanOutcome>;
}
