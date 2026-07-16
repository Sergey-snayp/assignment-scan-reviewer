import { NormalizedFinding, Severity } from '../../findings/finding.types';
import { SemgrepResult } from './semgrep.types';
import { toRepositoryRelativePath } from '../../common/path.util';

const CWE_ID_RE = /CWE-\d+/;

export function normalizeSemgrepResult(
  result: SemgrepResult,
  repositoryPath: string,
): NormalizedFinding {
  const relativePath = toRepositoryRelativePath(result.path, repositoryPath);

  return {
    source: 'SEMGREP',
    category: 'CODE',
    severity: mapSeverity(result.extra.severity),
    ruleId: result.check_id,
    title: result.extra.message,
    description: result.extra.message,
    cwe: extractCwe(result.extra.metadata),
    filePath: relativePath,
    startLine: result.start.line,
    endLine: result.end.line,
    codeSnippet: result.extra.lines,
    rawPayload: { ...result, path: relativePath } as unknown as Record<string, unknown>,
  };
}

function mapSeverity(severity: string): Severity {
  switch (severity.toUpperCase()) {
    case 'ERROR':
      return 'HIGH';
    case 'WARNING':
      return 'MEDIUM';
    case 'INFO':
      return 'LOW';
    default:
      return 'MEDIUM';
  }
}

function extractCwe(metadata: Record<string, unknown> | undefined): string | undefined {
  if (!metadata) return undefined;

  const raw = metadata['cwe'] ?? metadata['CWE'];
  if (!raw) return undefined;

  if (typeof raw === 'string') return parseCweId(raw);

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry === 'string') {
        const id = parseCweId(entry);
        if (id) return id;
      }
    }
  }

  return undefined;
}

function parseCweId(value: string): string | undefined {
  const match = value.match(CWE_ID_RE);
  return match ? match[0] : undefined;
}
