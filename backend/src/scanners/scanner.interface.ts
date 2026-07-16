import { ScannerResult } from './scanner.types';

export interface Scanner {
  readonly name: string;
  scan(repoPath: string): Promise<ScannerResult>;
}
