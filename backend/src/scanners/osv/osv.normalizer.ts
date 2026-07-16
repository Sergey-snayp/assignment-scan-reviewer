import { Injectable } from '@nestjs/common';
import {
  NormalizedFinding,
  FindingSource,
  FindingType,
  Severity,
} from '../../findings/finding.types';
import { fingerprint } from '../../common/hash.util';
import { OsvResult, OsvVulnerability } from './osv.types';

@Injectable()
export class OsvNormalizer {
  normalize(results: OsvResult[]): NormalizedFinding[] {
    const findings: NormalizedFinding[] = [];

    for (const result of results) {
      for (const pkg of result.packages) {
        for (const vuln of pkg.vulnerabilities) {
          findings.push({
            fingerprint: fingerprint(
              FindingSource.OSV,
              pkg.package.name,
              pkg.package.version,
              vuln.id,
            ),
            source: FindingSource.OSV,
            type: FindingType.DEPENDENCY,
            severity: this.mapSeverity(vuln),
            title: `${vuln.id}: ${vuln.summary}`,
            description: vuln.detail || vuln.summary,
            filePath: result.source.path,
            packageName: pkg.package.name,
            packageVersion: pkg.package.version,
            fixedVersion: this.getFixedVersion(vuln),
            cveIds: (vuln.aliases ?? []).filter((a) => a.startsWith('CVE-')),
          });
        }
      }
    }

    return findings;
  }

  private mapSeverity(vuln: OsvVulnerability): Severity {
    const cvss = vuln.severity?.find((s) => s.type === 'CVSS_V3');
    if (!cvss) return Severity.MEDIUM;

    const score = parseFloat(cvss.score);
    if (score >= 9.0) return Severity.CRITICAL;
    if (score >= 7.0) return Severity.HIGH;
    if (score >= 4.0) return Severity.MEDIUM;
    if (score > 0) return Severity.LOW;
    return Severity.INFO;
  }

  private getFixedVersion(vuln: OsvVulnerability): string | undefined {
    for (const affected of vuln.affected ?? []) {
      for (const range of affected.ranges ?? []) {
        for (const event of range.events ?? []) {
          if (event.fixed) return event.fixed;
        }
      }
    }
    return undefined;
  }
}
