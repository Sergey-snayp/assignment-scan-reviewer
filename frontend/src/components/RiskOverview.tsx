import { Finding, FindingSummary, AiReview } from '../types/scan.types';

interface RiskOverviewProps {
  findings: readonly (Finding | FindingSummary)[];
}

const SEVERITY_ORDER: Record<string, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
  INFO: 4,
};

const SEVERITY_COLORS: Record<string, string> = {
  CRITICAL: '#d32f2f',
  HIGH: '#f57c00',
  MEDIUM: '#ed6c02',
  LOW: '#2e7d32',
  INFO: '#1976d2',
};

const VERDICT_LABELS: Record<string, string> = {
  LIKELY_TRUE_POSITIVE: 'Likely True Positive',
  LIKELY_FALSE_POSITIVE: 'Likely False Positive',
  NEEDS_REVIEW: 'Needs Review',
};

const MAX_CVES = 3;
const MAX_ACTIONS = 5;

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max) + '…';
}

function severityRank(severity: string): number {
  return SEVERITY_ORDER[severity] ?? 5;
}

interface DepGroup {
  packageName: string;
  packageVersion: string;
  highestSeverity: string;
  count: number;
  cves: string[];
  fixedVersions: string[];
}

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

function getDisplayTitle(finding: Finding | FindingSummary): string {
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

interface ActionCard {
  kind: 'CODE' | 'DEPENDENCY';
  kindLabel: string;
  severity: string;
  displayTitle: string;
  vulnType: string;
  cwe: string | null;
  action: string;
  location: string;
  count: number;
  aiVerdict?: string;
  aiConfidence?: number;
}

function groupDependencies(
  findings: readonly (Finding | FindingSummary)[],
): DepGroup[] {
  const groups = new Map<string, DepGroup>();

  for (const f of findings) {
    if (f.category !== 'DEPENDENCY' || !f.packageName) continue;

    const version = ('packageVersion' in f ? f.packageVersion : null) ?? 'unknown';
    const key = `${f.packageName}@${version}`;

    let group = groups.get(key);
    if (!group) {
      group = {
        packageName: f.packageName,
        packageVersion: version,
        highestSeverity: f.severity,
        count: 0,
        cves: [],
        fixedVersions: [],
      };
      groups.set(key, group);
    }

    group.count++;

    if (severityRank(f.severity) < severityRank(group.highestSeverity)) {
      group.highestSeverity = f.severity;
    }

    const cve = f.cve ?? ('cve' in f ? f.cve : null);
    if (cve && !group.cves.includes(cve)) {
      group.cves.push(cve);
    }

    const fix = f.fixedVersion ?? ('fixedVersion' in f ? f.fixedVersion : null);
    if (fix && typeof fix === 'string' && !group.fixedVersions.includes(fix)) {
      group.fixedVersions.push(fix);
    }
  }

  return Array.from(groups.values());
}

function buildDepAction(group: DepGroup): string {
  const pkg = group.packageName;
  const ver = group.packageVersion;

  if (group.fixedVersions.length === 1) {
    return `Upgrade ${pkg} from ${ver} to ${group.fixedVersions[0]} or later.`;
  }
  if (group.fixedVersions.length > 1) {
    return `Upgrade ${pkg} from ${ver}. Known fixed versions: ${group.fixedVersions.join(', ')}.`;
  }
  return `Review ${pkg}@${ver} for a supported upgrade, replacement, or mitigation.`;
}

function buildCodeAction(f: Finding | FindingSummary): string {
  const review = f.aiReview;
  if (review && review.suggestedFix && review.suggestedFix.trim()) {
    return review.suggestedFix.trim();
  }

  if ('description' in f && f.description && typeof f.description === 'string') {
    return f.description;
  }

  return 'Review the reported location and apply the scanner guidance.';
}

function buildActions(
  findings: readonly (Finding | FindingSummary)[],
): ActionCard[] {
  const candidates: ActionCard[] = [];

  const codeFindings = findings.filter((f) => f.category === 'CODE');
  for (const f of codeFindings) {
    const loc = f.filePath
      ? `${f.filePath}${f.startLine != null ? `:${f.startLine}` : ''}`
      : 'Unknown location';

    const card: ActionCard = {
      kind: 'CODE',
      kindLabel: 'Application',
      severity: f.severity,
      displayTitle: getDisplayTitle(f),
      vulnType: getVulnerabilityType(f),
      cwe: f.cwe ?? null,
      action: buildCodeAction(f),
      location: loc,
      count: 1,
    };

    if (f.aiReview) {
      card.aiVerdict = f.aiReview.verdict;
      card.aiConfidence = f.aiReview.confidence;
    }

    candidates.push(card);
  }

  const depGroups = groupDependencies(findings);
  for (const group of depGroups) {
    const cveText = group.cves.length > 0
      ? group.cves.slice(0, MAX_CVES).join(', ') +
        (group.cves.length > MAX_CVES ? ` (+${group.cves.length - MAX_CVES} more)` : '')
      : '';

    candidates.push({
      kind: 'DEPENDENCY',
      kindLabel: 'Dependency',
      severity: group.highestSeverity,
      displayTitle: cveText
        ? `${group.packageName} — ${cveText}`
        : `${group.packageName}@${group.packageVersion}`,
      vulnType: 'Dependency vulnerability',
      cwe: null,
      action: buildDepAction(group),
      location: `${group.packageName}@${group.packageVersion}`,
      count: group.count,
    });
  }

  candidates.sort((a, b) => {
    const sevDiff = severityRank(a.severity) - severityRank(b.severity);
    if (sevDiff !== 0) return sevDiff;
    if (a.kind !== b.kind) return a.kind === 'CODE' ? -1 : 1;
    return 0;
  });

  return candidates;
}

export function RiskOverview({ findings }: RiskOverviewProps) {
  if (findings.length === 0) return null;

  const counts: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
  let fixableCount = 0;

  for (const f of findings) {
    if (f.severity in counts) {
      counts[f.severity]++;
    }
    if (f.category === 'DEPENDENCY' && f.fixedVersion) {
      fixableCount++;
    }
  }

  const actions = buildActions(findings);
  const shown = actions.slice(0, MAX_ACTIONS);
  const remaining = actions.length - shown.length;

  return (
    <div style={{ marginBottom: 24 }}>
      <h3 style={{ marginBottom: 4 }}>Most important risks</h3>
      <p style={{ fontSize: 13, color: '#666', marginTop: 0, marginBottom: 12 }}>
        Prioritized by scanner severity and available remediation data.
        Severity reflects scanner classification and does not prove runtime exploitability or reachability.
      </p>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 16,
          fontSize: 13,
        }}
      >
        <CountChip label="Critical" count={counts.CRITICAL} color={SEVERITY_COLORS.CRITICAL} />
        <CountChip label="High" count={counts.HIGH} color={SEVERITY_COLORS.HIGH} />
        <CountChip label="Medium" count={counts.MEDIUM} color={SEVERITY_COLORS.MEDIUM} />
        <CountChip label="Low" count={counts.LOW} color={SEVERITY_COLORS.LOW} />
        <CountChip label="Fixable deps" count={fixableCount} color="#1976d2" />
      </div>

      {shown.length > 0 && (
        <div>
          <div style={{ fontWeight: 500, fontSize: 14, marginBottom: 8 }}>
            Recommended next actions
          </div>
          {shown.map((card, i) => (
            <div
              key={i}
              style={{
                border: '1px solid #e0e0e0',
                borderRadius: 6,
                padding: 12,
                marginBottom: 8,
                borderLeft: `4px solid ${SEVERITY_COLORS[card.severity] || '#999'}`,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                }}
              >
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#999',
                    flexShrink: 0,
                    minWidth: 18,
                  }}
                >
                  {i + 1}.
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '2px 6px',
                        borderRadius: 3,
                        backgroundColor: SEVERITY_COLORS[card.severity] || '#999',
                        color: '#fff',
                      }}
                    >
                      {card.severity}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '2px 6px',
                        borderRadius: 3,
                        backgroundColor: '#e0e0e0',
                        color: '#333',
                      }}
                    >
                      {card.kindLabel}
                    </span>
                    {card.count > 1 && (
                      <span style={{ fontSize: 12, color: '#666' }}>
                        {card.count} findings
                      </span>
                    )}
                  </div>

                  {card.kind === 'CODE' && (
                    <div style={{ fontSize: 13, fontWeight: 500, marginTop: 4, color: '#555' }}>
                      {card.vulnType}
                      {card.cwe && (
                        <span style={{ fontWeight: 400, color: '#888', marginLeft: 8 }}>
                          {card.cwe}
                        </span>
                      )}
                    </div>
                  )}

                  <div style={{ fontSize: 14, fontWeight: 500, marginTop: 4 }}>
                    {truncate(card.displayTitle, 200)}
                  </div>

                  <div style={{ fontSize: 12, color: '#666', marginTop: 2 }}>
                    {card.location}
                  </div>

                  <div style={{ fontSize: 13, marginTop: 6, color: '#333' }}>
                    {truncate(card.action, 400)}
                  </div>

                  {card.aiVerdict && (
                    <div style={{ fontSize: 12, color: '#888', marginTop: 4, fontStyle: 'italic' }}>
                      AI advisory: {VERDICT_LABELS[card.aiVerdict] || card.aiVerdict}
                      {card.aiConfidence != null &&
                        ` (${Math.round(card.aiConfidence * 100)}% confidence)`}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}

          {remaining > 0 && (
            <p style={{ fontSize: 13, color: '#666', fontStyle: 'italic' }}>
              Additional findings are available in the full list below.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function CountChip({
  label,
  count,
  color,
}: {
  label: string;
  count: number;
  color: string;
}) {
  const safeCount = Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  return (
    <span
      style={{
        padding: '4px 10px',
        borderRadius: 4,
        backgroundColor: safeCount > 0 ? color : '#e0e0e0',
        color: safeCount > 0 ? '#fff' : '#999',
        fontWeight: 500,
      }}
    >
      {label}: {safeCount}
    </span>
  );
}
