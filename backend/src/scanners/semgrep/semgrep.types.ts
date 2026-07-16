export interface SemgrepOutput {
  results: SemgrepResult[];
  errors?: SemgrepError[];
}

export interface SemgrepResult {
  check_id: string;
  path: string;
  start: { line: number };
  end: { line: number };
  extra: {
    message: string;
    severity: string;
    lines?: string;
    metadata?: Record<string, unknown>;
  };
}

export interface SemgrepError {
  message: string;
}
