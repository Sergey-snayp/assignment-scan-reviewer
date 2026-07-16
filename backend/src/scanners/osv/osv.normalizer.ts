import { NormalizedFinding, Severity } from '../../findings/finding.types';
import { OsvResult, OsvPackage, OsvVulnerability } from './osv.types';
import { relative, isAbsolute } from 'node:path';

const CVE_RE = /CVE-\d{4}-\d+/i;

export function normalizeOsvResult(
  result: OsvResult,
  pkg: OsvPackage,
  vuln: OsvVulnerability,
  repositoryPath: string,
): NormalizedFinding {
  const pkgName = pkg.package.name;
  const pkgVersion = pkg.package.version;

  return {
    source: 'OSV',
    category: 'DEPENDENCY',
    severity: mapSeverity(vuln),
    ruleId: vuln.id,
    cve: extractCve(vuln),
    packageName: pkgName,
    packageVersion: pkgVersion,
    fixedVersion: extractFixedVersion(vuln, pkgName, pkg.package.ecosystem),
    title: vuln.summary || `Vulnerable dependency: ${pkgName}`,
    description: vuln.details || vuln.summary || vuln.id,
    filePath: sanitizeSourcePath(result.source.path, repositoryPath),
    rawPayload: {
      source: { type: result.source.type, path: sanitizeSourcePath(result.source.path, repositoryPath) },
      package: pkg.package,
      vulnerability: vuln,
    },
  };
}

function extractCve(vuln: OsvVulnerability): string | undefined {
  if (CVE_RE.test(vuln.id)) {
    return vuln.id.toUpperCase();
  }

  for (const alias of vuln.aliases ?? []) {
    if (CVE_RE.test(alias)) {
      return alias.toUpperCase();
    }
  }

  return undefined;
}

function mapSeverity(vuln: OsvVulnerability): Severity {
  const dbSeverity = vuln.database_specific?.['severity'];
  if (typeof dbSeverity === 'string') {
    const mapped = mapStringSeverity(dbSeverity);
    if (mapped) return mapped;
  }

  if (typeof dbSeverity === 'number') {
    return mapNumericSeverity(dbSeverity);
  }

  for (const entry of vuln.severity ?? []) {
    const score = parseFloat(entry.score);
    if (!isNaN(score)) {
      return mapNumericSeverity(score);
    }
  }

  return 'MEDIUM';
}

function mapStringSeverity(value: string): Severity | undefined {
  switch (value.toUpperCase()) {
    case 'LOW':
      return 'LOW';
    case 'MODERATE':
    case 'MEDIUM':
      return 'MEDIUM';
    case 'HIGH':
      return 'HIGH';
    case 'CRITICAL':
      return 'CRITICAL';
    default:
      return undefined;
  }
}

function mapNumericSeverity(score: number): Severity {
  if (score >= 9.0) return 'CRITICAL';
  if (score >= 7.0) return 'HIGH';
  if (score >= 4.0) return 'MEDIUM';
  return 'LOW';
}

function extractFixedVersion(
  vuln: OsvVulnerability,
  pkgName: string,
  ecosystem: string,
): string | undefined {
  for (const affected of vuln.affected ?? []) {
    if (affected.package) {
      if (affected.package.name !== pkgName || affected.package.ecosystem !== ecosystem) {
        continue;
      }
    }

    for (const range of affected.ranges ?? []) {
      for (const event of range.events ?? []) {
        if (event.fixed) return event.fixed;
      }
    }
  }

  return undefined;
}

function sanitizeSourcePath(sourcePath: string, repositoryPath: string): string | undefined {
  const rel = isAbsolute(sourcePath)
    ? relative(repositoryPath, sourcePath)
    : sourcePath;

  const normalized = rel.replace(/\\/g, '/').replace(/^\.\//, '');

  if (!normalized || isAbsolute(normalized) || normalized === '..' || normalized.startsWith('../')) {
    return undefined;
  }

  return normalized;
}
