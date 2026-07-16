export type FindingSource = 'SEMGREP' | 'OSV';

export type FindingCategory = 'CODE' | 'DEPENDENCY';

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export interface NormalizedFinding {
  source: FindingSource;
  category: FindingCategory;
  severity: Severity;
  ruleId?: string;
  title: string;
  description: string;
  cwe?: string;
  cve?: string;
  filePath?: string;
  startLine?: number;
  endLine?: number;
  codeSnippet?: string;
  packageName?: string;
  packageVersion?: string;
  fixedVersion?: string;
  rawPayload: Record<string, unknown>;
  fingerprint?: string;
}
