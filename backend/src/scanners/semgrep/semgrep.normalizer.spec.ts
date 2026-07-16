import { normalizeSemgrepResult } from './semgrep.normalizer';
import { SemgrepResult } from './semgrep.types';

const REPO_PATH = '/tmp/scanner-abc123';

function makeSemgrepResult(overrides: Partial<SemgrepResult> = {}): SemgrepResult {
  return {
    check_id: 'javascript.express.security.audit.xss',
    path: '/tmp/scanner-abc123/app/views/profile.html',
    start: { line: 42 },
    end: { line: 42 },
    extra: {
      message: 'Detected potential XSS',
      severity: 'WARNING',
      lines: '<div>{{user.name}}</div>',
    },
    ...overrides,
  };
}

describe('normalizeSemgrepResult', () => {
  it('converts absolute path to repository-relative', () => {
    const finding = normalizeSemgrepResult(makeSemgrepResult(), REPO_PATH);

    expect(finding.filePath).toBe('app/views/profile.html');
    expect(finding.filePath).not.toContain('/tmp/');
    expect(finding.filePath).not.toContain(REPO_PATH);
  });

  it('sanitizes path in rawPayload', () => {
    const finding = normalizeSemgrepResult(makeSemgrepResult(), REPO_PATH);
    const payload = finding.rawPayload as Record<string, unknown>;

    expect(payload['path']).toBe('app/views/profile.html');
    expect(JSON.stringify(payload)).not.toContain('/tmp/');
  });

  it('rejects paths outside the repository', () => {
    const result = makeSemgrepResult({ path: '/etc/passwd' });
    const finding = normalizeSemgrepResult(result, REPO_PATH);

    expect(finding.filePath).toBeUndefined();
  });

  it('preserves other finding fields', () => {
    const finding = normalizeSemgrepResult(makeSemgrepResult(), REPO_PATH);

    expect(finding.source).toBe('SEMGREP');
    expect(finding.category).toBe('CODE');
    expect(finding.severity).toBe('MEDIUM');
    expect(finding.startLine).toBe(42);
    expect(finding.title).toBe('Detected potential XSS');
  });
});
