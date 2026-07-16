import { Finding, FindingSummary, AiReview } from '../types/scan.types';

interface FindingsListProps {
  findings: readonly (Finding | FindingSummary)[];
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

const VERDICT_LABELS: Record<string, string> = {
  LIKELY_TRUE_POSITIVE: 'Likely True Positive',
  LIKELY_FALSE_POSITIVE: 'Likely False Positive',
  NEEDS_REVIEW: 'Needs Review',
};

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max) + '…';
}

function sortBySeverity(
  findings: readonly (Finding | FindingSummary)[],
): (Finding | FindingSummary)[] {
  return [...findings].sort((a, b) => {
    const aOrder = SEVERITY_ORDER[a.severity] ?? 5;
    const bOrder = SEVERITY_ORDER[b.severity] ?? 5;
    return aOrder - bOrder;
  });
}

export function FindingsList({ findings }: FindingsListProps) {
  if (findings.length === 0) {
    return (
      <div style={{ color: '#666', fontStyle: 'italic', padding: 16 }}>
        No findings yet
      </div>
    );
  }

  const sorted = sortBySeverity(findings);

  return (
    <div>
      <h3 style={{ marginBottom: 12 }}>Findings ({findings.length})</h3>
      {sorted.map((f) => (
        <details
          key={f.id}
          style={{
            border: '1px solid #e0e0e0',
            borderRadius: 6,
            marginBottom: 8,
            borderLeft: `4px solid ${SEVERITY_COLORS[f.severity] || '#999'}`,
          }}
        >
          <summary
            style={{
              padding: 12,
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
                <strong style={{ fontSize: 14 }}>{truncate(f.title, 200)}</strong>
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
                {f.cwe && <span>CWE: {f.cwe}</span>}
                {f.cve && <span>CVE: {f.cve}</span>}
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
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <Badge color={SEVERITY_COLORS[f.severity] || '#999'} light={false}>
                {f.severity}
              </Badge>
              <Badge>{f.source}</Badge>
              <Badge>{f.category}</Badge>
            </div>
          </summary>

          <div style={{ padding: '0 12px 12px', borderTop: '1px solid #f0f0f0' }}>
            {'description' in f && f.description && (
              <p style={{ fontSize: 13, margin: '8px 0 0', color: '#333' }}>
                {truncate(String(f.description), 500)}
              </p>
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
      ))}
    </div>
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
