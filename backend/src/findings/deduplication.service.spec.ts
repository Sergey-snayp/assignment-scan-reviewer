import { DeduplicationService } from './deduplication.service';
import { NormalizedFinding } from './finding.types';

function makeCodeFinding(overrides: Partial<NormalizedFinding> = {}): NormalizedFinding {
  return {
    source: 'SEMGREP',
    category: 'CODE',
    severity: 'MEDIUM',
    ruleId: 'javascript.express.security.audit.xss',
    title: 'Detected potential XSS',
    description: 'User input flows into HTML output',
    cwe: 'CWE-79',
    filePath: 'app/views/profile.html',
    startLine: 42,
    codeSnippet: '<div>{{user.name}}</div>',
    rawPayload: {},
    ...overrides,
  };
}

function makeDepFinding(overrides: Partial<NormalizedFinding> = {}): NormalizedFinding {
  return {
    source: 'OSV',
    category: 'DEPENDENCY',
    severity: 'HIGH',
    ruleId: 'GHSA-abc-123',
    title: 'Prototype Pollution in lodash',
    description: 'Vulnerable to prototype pollution',
    cve: 'CVE-2020-28500',
    packageName: 'lodash',
    packageVersion: '4.17.15',
    fixedVersion: '4.17.21',
    rawPayload: {},
    ...overrides,
  };
}

describe('DeduplicationService', () => {
  let service: DeduplicationService;

  beforeEach(() => {
    service = new DeduplicationService();
  });

  describe('deduplicate', () => {
    it('removes identical CODE findings', () => {
      const a = makeCodeFinding();
      const b = makeCodeFinding();

      const result = service.deduplicate([a, b]);

      expect(result).toHaveLength(1);
    });

    it('removes identical DEPENDENCY findings', () => {
      const a = makeDepFinding();
      const b = makeDepFinding();

      const result = service.deduplicate([a, b]);

      expect(result).toHaveLength(1);
    });

    it('preserves input order — first occurrence wins', () => {
      const first = makeCodeFinding({ title: 'First occurrence' });
      const second = makeCodeFinding({ title: 'Second occurrence' });

      const result = service.deduplicate([first, second]);

      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('First occurrence');
    });

    it('deduplicates CODE findings across scanner sources by CWE/path/line/snippet', () => {
      const semgrep = makeCodeFinding({ source: 'SEMGREP' });
      const osv = makeCodeFinding({ source: 'OSV' });

      const result = service.deduplicate([semgrep, osv]);

      expect(result).toHaveLength(1);
      expect(result[0].source).toBe('SEMGREP');
    });

    it('deduplicates DEPENDENCY findings across scanner sources by CVE/package/version', () => {
      const osv = makeDepFinding({ source: 'OSV' });
      const semgrep = makeDepFinding({ source: 'SEMGREP' });

      const result = service.deduplicate([osv, semgrep]);

      expect(result).toHaveLength(1);
      expect(result[0].source).toBe('OSV');
    });

    it('keeps findings with different CWE as separate', () => {
      const xss = makeCodeFinding({ cwe: 'CWE-79' });
      const sqli = makeCodeFinding({ cwe: 'CWE-89', title: 'SQL Injection' });

      const result = service.deduplicate([xss, sqli]);

      expect(result).toHaveLength(2);
    });

    it('keeps findings with different file paths as separate', () => {
      const a = makeCodeFinding({ filePath: 'src/a.ts' });
      const b = makeCodeFinding({ filePath: 'src/b.ts' });

      const result = service.deduplicate([a, b]);

      expect(result).toHaveLength(2);
    });

    it('keeps findings with different start lines as separate', () => {
      const a = makeCodeFinding({ startLine: 10 });
      const b = makeCodeFinding({ startLine: 20 });

      const result = service.deduplicate([a, b]);

      expect(result).toHaveLength(2);
    });

    it('keeps dependency findings with different CVE as separate', () => {
      const a = makeDepFinding({ cve: 'CVE-2020-28500' });
      const b = makeDepFinding({ cve: 'CVE-2021-23337' });

      const result = service.deduplicate([a, b]);

      expect(result).toHaveLength(2);
    });

    it('keeps dependency findings with different packages as separate', () => {
      const a = makeDepFinding({ packageName: 'lodash' });
      const b = makeDepFinding({ packageName: 'underscore' });

      const result = service.deduplicate([a, b]);

      expect(result).toHaveLength(2);
    });

    it('keeps dependency findings with different versions as separate', () => {
      const a = makeDepFinding({ packageVersion: '4.17.15' });
      const b = makeDepFinding({ packageVersion: '4.17.20' });

      const result = service.deduplicate([a, b]);

      expect(result).toHaveLength(2);
    });

    it('keeps malformed fallback findings with different title/description separate', () => {
      const a = makeCodeFinding({
        cwe: undefined,
        ruleId: undefined,
        filePath: undefined,
        startLine: undefined,
        codeSnippet: undefined,
        title: 'Issue A',
        description: 'Description A',
      });
      const b = makeCodeFinding({
        cwe: undefined,
        ruleId: undefined,
        filePath: undefined,
        startLine: undefined,
        codeSnippet: undefined,
        title: 'Issue B',
        description: 'Description B',
      });

      const result = service.deduplicate([a, b]);

      expect(result).toHaveLength(2);
    });

    it('deduplicates identical malformed fallback findings', () => {
      const a = makeCodeFinding({
        cwe: undefined,
        ruleId: undefined,
        filePath: undefined,
        startLine: undefined,
        codeSnippet: undefined,
        title: 'Same issue',
        description: 'Same description',
      });
      const b = makeCodeFinding({
        cwe: undefined,
        ruleId: undefined,
        filePath: undefined,
        startLine: undefined,
        codeSnippet: undefined,
        title: 'Same issue',
        description: 'Same description',
      });

      const result = service.deduplicate([a, b]);

      expect(result).toHaveLength(1);
    });

    it('handles empty input', () => {
      expect(service.deduplicate([])).toEqual([]);
    });

    it('handles single finding', () => {
      const result = service.deduplicate([makeCodeFinding()]);

      expect(result).toHaveLength(1);
    });

    it('assigns fingerprint to each deduplicated finding', () => {
      const result = service.deduplicate([makeCodeFinding(), makeDepFinding()]);

      for (const f of result) {
        expect(f.fingerprint).toBeDefined();
        expect(typeof f.fingerprint).toBe('string');
        expect(f.fingerprint!.length).toBe(64);
      }
    });

    it('does not mutate input findings', () => {
      const original = makeCodeFinding();
      const frozen = { ...original };

      service.deduplicate([original]);

      expect(original.fingerprint).toBeUndefined();
      expect(original).toEqual(frozen);
    });
  });

  describe('buildFingerprint', () => {
    it('is deterministic', () => {
      const finding = makeCodeFinding();

      const fp1 = service.buildFingerprint(finding);
      const fp2 = service.buildFingerprint(finding);

      expect(fp1).toBe(fp2);
    });

    it('excludes scanner source from identity', () => {
      const semgrep = makeCodeFinding({ source: 'SEMGREP' });
      const osv = makeCodeFinding({ source: 'OSV' });

      expect(service.buildFingerprint(semgrep)).toBe(service.buildFingerprint(osv));
    });

    it('uses ruleId when CWE is missing for CODE findings', () => {
      const withCwe = makeCodeFinding({ cwe: 'CWE-79', ruleId: 'rule1' });
      const withRule = makeCodeFinding({ cwe: undefined, ruleId: 'rule1' });

      expect(service.buildFingerprint(withCwe)).not.toBe(service.buildFingerprint(withRule));
    });

    it('uses ruleId when CVE is missing for DEPENDENCY findings', () => {
      const withCve = makeDepFinding({ cve: 'CVE-2020-1234', ruleId: 'GHSA-xyz' });
      const withRule = makeDepFinding({ cve: undefined, ruleId: 'GHSA-xyz' });

      expect(service.buildFingerprint(withCve)).not.toBe(service.buildFingerprint(withRule));
    });
  });
});
