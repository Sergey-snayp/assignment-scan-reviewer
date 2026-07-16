import { Finding, FindingSummary, AiReview, FindingFilter } from '../types/scan.types';

interface FindingsListProps {
  findings: readonly (Finding | FindingSummary)[];
  activeFilter: FindingFilter;
}

const SEVERITY_COLORS: Record<string, string> = {
  CRITICAL: '#d32f2f',
  HIGH: '#f57c00',
  MEDIUM: '#ed6c02',
  LOW: '#2e7d32',
  INFO: '#1976d2',
};

const SEVERITY_ORDER: Record<string, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
  INFO: 4,
};

const SEVERITY_GROUPS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO', 'UNKNOWN'] as const;

const VERDICT_LABELS: Record<string, string> = {
  LIKELY_TRUE_POSITIVE: 'Likely True Positive',
  LIKELY_FALSE_POSITIVE: 'Likely False Positive',
  NEEDS_REVIEW: 'Needs Review',
};

const EMPTY_MESSAGES: Record<FindingFilter, string> = {
  ALL: 'No findings',
  CODE: 'No application vulnerabilities',
  DEPENDENCY: 'No dependency vulnerabilities',
};

const CWE_NAMES: Record<string, string> = {
  'CWE-22': 'Path Traversal',
  'CWE-78': 'OS Command Injection',
  'CWE-79': 'Cross-Site Scripting (XSS)',
  'CWE-89': 'SQL Injection',
  'CWE-94': 'Code Injection',
  'CWE-287': 'Improper Authentication',
  'CWE-306': 'Missing Authentication',
  'CWE-327': 'Broken or Risky Cryptography',
  'CWE-352': 'Cross-Site Request Forgery (CSRF)',
  'CWE-502': 'Unsafe Deserialization',
  'CWE-611': 'XML External Entity (XXE)',
  'CWE-798': 'Hard-Coded Credentials',
  'CWE-918': 'Server-Side Request Forgery (SSRF)',
};

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max) + '…';
}

function getVulnerabilityType(finding: Finding | FindingSummary): string {
  const cwe = finding.cwe;
  if (cwe) {
    const mapped = CWE_NAMES[cwe];
    if (mapped) return mapped;
    return cwe;
  }
  if (finding.title) return truncate(finding.title, 80);
  return 'Application security issue';
}

function fileName(filePath: string): string {
  const idx = filePath.lastIndexOf('/');
  return idx >= 0 ? filePath.slice(idx + 1) : filePath;
}

function getFindingDisplayTitle(finding: Finding | FindingSummary): string {
  if (finding.category === 'CODE') {
    const vulnType = getVulnerabilityType(finding);
    if (finding.filePath) {
      return `${vulnType} in ${fileName(finding.filePath)}`;
    }
    return vulnType;
  }
  const pkg = finding.packageName || 'Unknown package';
  const identifier = finding.cve || truncate(finding.title, 80);
  return `${pkg} — ${identifier}`;
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function isDuplicateText(a: string, b: string): boolean {
  const na = normalizeWhitespace(a);
  const nb = normalizeWhitespace(b);
  if (!na || !nb) return false;
  return na === nb || nb.startsWith(na) || na.startsWith(nb);
}

function groupBySeverity(
  findings: readonly (Finding | FindingSummary)[],
): Map<string, (Finding | FindingSummary)[]> {
  const groups = new Map<string, (Finding | FindingSummary)[]>();

  for (const sev of SEVERITY_GROUPS) {
    groups.set(sev, []);
  }

  for (const f of findings) {
    const key = SEVERITY_ORDER[f.severity] != null ? f.severity : 'UNKNOWN';
    groups.get(key)!.push(f);
  }

  return groups;
}

export function FindingsList({ findings, activeFilter }: FindingsListProps) {
  if (findings.length === 0) {
    return (
      <div style={{ color: '#666', fontStyle: 'italic', padding: 16 }}>
        {EMPTY_MESSAGES[activeFilter]}
      </div>
    );
  }

  const groups = groupBySeverity(findings);

  return (
    <div>
      <h3 style={{ marginBottom: 12 }}>Findings ({findings.length})</h3>
      {SEVERITY_GROUPS.map((sev) => {
        const items = groups.get(sev)!;
        if (items.length === 0) return null;

        const color = SEVERITY_COLORS[sev] || '#999';

        return (
          <details
            key={sev}
            style={{
              border: '1px solid #e0e0e0',
              borderRadius: 6,
              marginBottom: 10,
              borderLeft: `4px solid ${color}`,
            }}
          >
            <summary
              style={{
                padding: 12,
                cursor: 'pointer',
                listStyle: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontWeight: 500,
                fontSize: 14,
              }}
            >
              <span style={{ fontSize: 12, color: '#999', flexShrink: 0 }}>&#9654;</span>
              <Badge color={color} light={false}>{sev}</Badge>
              <span>{items.length} finding{items.length !== 1 ? 's' : ''}</span>
            </summary>

            <div style={{ padding: '0 8px 8px' }}>
              {items.map((f) => (
                <FindingItem key={f.id} finding={f} />
              ))}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function FindingItem({ finding: f }: { finding: Finding | FindingSummary }) {
  const displayTitle = getFindingDisplayTitle(f);
  const vulnType = f.category === 'CODE' ? getVulnerabilityType(f) : 'Dependency';

  const title = f.title;
  const description = 'description' in f && f.description ? String(f.description) : '';
  const showTitle = title && !isDuplicateText(title, description);

  return (
    <details
      style={{
        border: '1px solid #e0e0e0',
        borderRadius: 6,
        marginBottom: 6,
        marginTop: 6,
        borderLeft: `3px solid ${SEVERITY_COLORS[f.severity] || '#999'}`,
      }}
    >
      <summary
        style={{
          padding: 10,
          cursor: 'pointer',
          listStyle: 'none',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: '#999', flexShrink: 0 }}>&#9654;</span>
            <strong style={{ fontSize: 13 }}>{displayTitle}</strong>
          </div>
          <div
            style={{
              fontSize: 12,
              color: '#666',
              marginTop: 4,
              marginLeft: 20,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            {f.cwe && <span>{f.cwe}</span>}
            {f.cve && <span>{f.cve}</span>}
            {f.filePath && (
              <span>
                {f.filePath}
                {f.startLine != null ? `:${f.startLine}` : ''}
              </span>
            )}
            {f.packageName && (
              <span>
                {f.packageName}
                {'packageVersion' in f && f.packageVersion
                  ? `@${f.packageVersion}`
                  : ''}
              </span>
            )}
            <span style={{ color: '#999' }}>Click to expand</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          <Badge>{f.source}</Badge>
          <Badge>{vulnType}</Badge>
        </div>
      </summary>

      <div style={{ padding: '0 10px 10px', borderTop: '1px solid #f0f0f0' }}>
        {showTitle && (
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 500, color: '#888', marginBottom: 2 }}>
              Scanner finding
            </div>
            <p style={{ fontSize: 13, margin: '0', color: '#333' }}>
              {truncate(title, 500)}
            </p>
          </div>
        )}

        {description && (
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 500, color: '#888', marginBottom: 2 }}>
              Description and remediation
            </div>
            <p style={{ fontSize: 13, margin: '0', color: '#333' }}>
              {truncate(description, 500)}
            </p>
          </div>
        )}

        {'codeSnippet' in f && f.codeSnippet && (
          <pre
            style={{
              fontSize: 12,
              backgroundColor: '#f5f5f5',
              padding: 8,
              borderRadius: 4,
              overflow: 'auto',
              marginTop: 8,
              maxHeight: 200,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {truncate(String(f.codeSnippet), 2000)}
          </pre>
        )}

        {f.fixedVersion && (
          <div style={{ fontSize: 13, marginTop: 8, color: '#333' }}>
            <span style={{ fontWeight: 500 }}>Fixed in: </span>
            {f.fixedVersion}
          </div>
        )}

        {f.aiReview && <AiReviewBlock review={f.aiReview} />}
      </div>
    </details>
  );
}

function Badge({
  children,
  color,
  light = true,
}: {
  children: string;
  color?: string;
  light?: boolean;
}) {
  return (
    <span
      style={{
        fontSize: 11,
        padding: '2px 6px',
        borderRadius: 3,
        backgroundColor: light ? '#e0e0e0' : (color || '#999'),
        color: light ? '#333' : '#fff',
      }}
    >
      {children}
    </span>
  );
}

function AiReviewBlock({ review }: { review: AiReview }) {
  return (
    <div
      style={{
        marginTop: 8,
        padding: 8,
        backgroundColor: '#f9f9f9',
        borderRadius: 4,
        fontSize: 13,
      }}
    >
      <div style={{ fontWeight: 500, marginBottom: 4 }}>
        AI Review: {VERDICT_LABELS[review.verdict] || review.verdict}
        <span style={{ fontWeight: 400, color: '#666', marginLeft: 8 }}>
          {Math.round(review.confidence * 100)}% confidence
        </span>
      </div>
      <p style={{ margin: '4px 0', color: '#444' }}>
        {truncate(review.explanation, 1000)}
      </p>
      {review.suggestedFix && (
        <div style={{ marginTop: 4 }}>
          <span style={{ fontWeight: 500 }}>Suggested fix: </span>
          {truncate(review.suggestedFix, 1000)}
        </div>
      )}
    </div>
  );
}
