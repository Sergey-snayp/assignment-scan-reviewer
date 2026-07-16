export interface SemgrepOutput {
  results: SemgrepResult[];
  errors: SemgrepError[];
}

export interface SemgrepResult {
  check_id: string;
  path: string;
  start: { line: number; col: number; offset: number };
  end: { line: number; col: number; offset: number };
  extra: {
    message: string;
    severity: string;
    metadata: Record<string, unknown>;
    lines: string;
    fix?: string;
  };
}

export interface SemgrepError {
  message: string;
  level: string;
}
