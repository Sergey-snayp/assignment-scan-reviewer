import { Injectable } from '@nestjs/common';
import {
  NormalizedFinding,
  FindingSource,
  FindingType,
  Severity,
} from '../../findings/finding.types';
import { fingerprint } from '../../common/hash.util';
import { SemgrepResult } from './semgrep.types';

@Injectable()
export class SemgrepNormalizer {
  normalize(results: SemgrepResult[]): NormalizedFinding[] {
    return results.map((r) => ({
      fingerprint: fingerprint(
        FindingSource.SEMGREP,
        r.check_id,
        r.path,
        r.start.line,
      ),
      source: FindingSource.SEMGREP,
      type: FindingType.CODE,
      severity: this.mapSeverity(r.extra.severity),
      title: r.check_id,
      description: r.extra.message,
      filePath: r.path,
      startLine: r.start.line,
      endLine: r.end.line,
      snippet: r.extra.lines,
      ruleId: r.check_id,
      cveIds: [],
    }));
  }

  private mapSeverity(severity: string): Severity {
    switch (severity.toUpperCase()) {
      case 'ERROR':
        return Severity.HIGH;
      case 'WARNING':
        return Severity.MEDIUM;
      case 'INFO':
        return Severity.LOW;
      default:
        return Severity.MEDIUM;
    }
  }
}
