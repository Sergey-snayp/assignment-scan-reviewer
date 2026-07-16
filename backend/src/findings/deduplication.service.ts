import { Injectable } from '@nestjs/common';
import { NormalizedFinding } from './finding.types';

@Injectable()
export class DeduplicationService {
  deduplicate(findings: NormalizedFinding[]): NormalizedFinding[] {
    const seen = new Map<string, NormalizedFinding>();
    for (const finding of findings) {
      if (!seen.has(finding.fingerprint)) {
        seen.set(finding.fingerprint, finding);
      }
    }
    return Array.from(seen.values());
  }
}
