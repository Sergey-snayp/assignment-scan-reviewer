import { Injectable } from '@nestjs/common';
import { NormalizedFinding } from './finding.types';
import { sha256Parts } from '../common/hash.util';
import { normalizeRelativePath, normalizeCodeSnippet } from '../common/path.util';

@Injectable()
export class DeduplicationService {
  buildFingerprint(finding: NormalizedFinding): string {
    if (finding.category === 'CODE') {
      return this.codeFingerprint(finding);
    }
    return this.dependencyFingerprint(finding);
  }

  deduplicate(findings: readonly NormalizedFinding[]): NormalizedFinding[] {
    const seen = new Map<string, NormalizedFinding>();
    const result: NormalizedFinding[] = [];

    for (const finding of findings) {
      const fingerprint = this.buildFingerprint(finding);

      if (!seen.has(fingerprint)) {
        const copy = { ...finding, fingerprint };
        seen.set(fingerprint, copy);
        result.push(copy);
      }
    }

    return result;
  }

  private codeFingerprint(f: NormalizedFinding): string {
    const identifier = f.cwe?.toUpperCase() || f.ruleId || null;
    const filePath = normalizeRelativePath(f.filePath) ?? null;
    const line = f.startLine != null && f.startLine > 0 ? f.startLine : 0;
    const snippet = normalizeCodeSnippet(f.codeSnippet);

    if (!identifier && !filePath && line === 0 && !snippet) {
      return this.fallbackFingerprint('CODE', f);
    }

    return sha256Parts(['CODE', identifier ?? 'UNKNOWN', filePath ?? 'UNKNOWN_PATH', line, snippet]);
  }

  private dependencyFingerprint(f: NormalizedFinding): string {
    const identifier = f.cve?.toUpperCase() || f.ruleId || null;
    const pkg = f.packageName || null;
    const version = f.packageVersion || null;

    if (!identifier && !pkg && !version) {
      return this.fallbackFingerprint('DEPENDENCY', f);
    }

    return sha256Parts(['DEPENDENCY', identifier ?? 'UNKNOWN', pkg ?? 'UNKNOWN_PACKAGE', version ?? 'UNKNOWN_VERSION']);
  }

  private fallbackFingerprint(category: string, f: NormalizedFinding): string {
    return sha256Parts([
      category,
      'FALLBACK',
      normalizeCodeSnippet(f.title),
      normalizeCodeSnippet(f.description),
    ]);
  }
}
