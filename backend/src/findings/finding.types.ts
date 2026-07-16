export enum FindingSource {
  SEMGREP = 'SEMGREP',
  OSV = 'OSV',
}

export enum FindingType {
  CODE = 'CODE',
  DEPENDENCY = 'DEPENDENCY',
}

export enum Severity {
  CRITICAL = 'CRITICAL',
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
  INFO = 'INFO',
}

export interface NormalizedFinding {
  fingerprint: string;
  source: FindingSource;
  type: FindingType;
  severity: Severity;
  title: string;
  description: string;
  filePath?: string;
  startLine?: number;
  endLine?: number;
  snippet?: string;
  ruleId?: string;
  packageName?: string;
  packageVersion?: string;
  fixedVersion?: string;
  cveIds: string[];
}

export interface EnrichedFinding extends NormalizedFinding {
  contextSnippet?: string;
  aiExplanation?: string;
  aiSuggestion?: string;
  aiSeverity?: Severity;
  aiConfidence?: number;
}
