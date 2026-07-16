import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const SEVERITY_COLORS = {
    CRITICAL: '#d32f2f',
    HIGH: '#f57c00',
    MEDIUM: '#ed6c02',
    LOW: '#2e7d32',
    INFO: '#1976d2',
};
const SEVERITY_ORDER = {
    CRITICAL: 0,
    HIGH: 1,
    MEDIUM: 2,
    LOW: 3,
    INFO: 4,
};
const SEVERITY_GROUPS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO', 'UNKNOWN'];
const VERDICT_LABELS = {
    LIKELY_TRUE_POSITIVE: 'Likely True Positive',
    LIKELY_FALSE_POSITIVE: 'Likely False Positive',
    NEEDS_REVIEW: 'Needs Review',
};
const EMPTY_MESSAGES = {
    ALL: 'No findings',
    CODE: 'No application vulnerabilities',
    DEPENDENCY: 'No dependency vulnerabilities',
};
const CWE_NAMES = {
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
function truncate(text, max) {
    if (text.length <= max)
        return text;
    return text.slice(0, max) + '…';
}
function getVulnerabilityType(finding) {
    const cwe = finding.cwe;
    if (cwe) {
        const mapped = CWE_NAMES[cwe];
        if (mapped)
            return mapped;
        return cwe;
    }
    if (finding.title)
        return truncate(finding.title, 80);
    return 'Application security issue';
}
function fileName(filePath) {
    const idx = filePath.lastIndexOf('/');
    return idx >= 0 ? filePath.slice(idx + 1) : filePath;
}
function getFindingDisplayTitle(finding) {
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
function normalizeWhitespace(text) {
    return text.replace(/\s+/g, ' ').trim();
}
function isDuplicateText(a, b) {
    const na = normalizeWhitespace(a);
    const nb = normalizeWhitespace(b);
    if (!na || !nb)
        return false;
    return na === nb || nb.startsWith(na) || na.startsWith(nb);
}
function groupBySeverity(findings) {
    const groups = new Map();
    for (const sev of SEVERITY_GROUPS) {
        groups.set(sev, []);
    }
    for (const f of findings) {
        const key = SEVERITY_ORDER[f.severity] != null ? f.severity : 'UNKNOWN';
        groups.get(key).push(f);
    }
    return groups;
}
export function FindingsList({ findings, activeFilter }) {
    if (findings.length === 0) {
        return (_jsx("div", { style: { color: '#666', fontStyle: 'italic', padding: 16 }, children: EMPTY_MESSAGES[activeFilter] }));
    }
    const groups = groupBySeverity(findings);
    return (_jsxs("div", { children: [_jsxs("h3", { style: { marginBottom: 12 }, children: ["Findings (", findings.length, ")"] }), SEVERITY_GROUPS.map((sev) => {
                const items = groups.get(sev);
                if (items.length === 0)
                    return null;
                const color = SEVERITY_COLORS[sev] || '#999';
                return (_jsxs("details", { style: {
                        border: '1px solid #e0e0e0',
                        borderRadius: 6,
                        marginBottom: 10,
                        borderLeft: `4px solid ${color}`,
                    }, children: [_jsxs("summary", { style: {
                                padding: 12,
                                cursor: 'pointer',
                                listStyle: 'none',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                fontWeight: 500,
                                fontSize: 14,
                            }, children: [_jsx("span", { style: { fontSize: 12, color: '#999', flexShrink: 0 }, children: "\u25B6" }), _jsx(Badge, { color: color, light: false, children: sev }), _jsxs("span", { children: [items.length, " finding", items.length !== 1 ? 's' : ''] })] }), _jsx("div", { style: { padding: '0 8px 8px' }, children: items.map((f) => (_jsx(FindingItem, { finding: f }, f.id))) })] }, sev));
            })] }));
}
function FindingItem({ finding: f }) {
    const displayTitle = getFindingDisplayTitle(f);
    const vulnType = f.category === 'CODE' ? getVulnerabilityType(f) : 'Dependency';
    const title = f.title;
    const description = 'description' in f && f.description ? String(f.description) : '';
    const showTitle = title && !isDuplicateText(title, description);
    return (_jsxs("details", { style: {
            border: '1px solid #e0e0e0',
            borderRadius: 6,
            marginBottom: 6,
            marginTop: 6,
            borderLeft: `3px solid ${SEVERITY_COLORS[f.severity] || '#999'}`,
        }, children: [_jsxs("summary", { style: {
                    padding: 10,
                    cursor: 'pointer',
                    listStyle: 'none',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: 8,
                }, children: [_jsxs("div", { style: { flex: 1, minWidth: 0 }, children: [_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 8 }, children: [_jsx("span", { style: { fontSize: 12, color: '#999', flexShrink: 0 }, children: "\u25B6" }), _jsx("strong", { style: { fontSize: 13 }, children: displayTitle })] }), _jsxs("div", { style: {
                                    fontSize: 12,
                                    color: '#666',
                                    marginTop: 4,
                                    marginLeft: 20,
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: 8,
                                }, children: [f.cwe && _jsx("span", { children: f.cwe }), f.cve && _jsx("span", { children: f.cve }), f.filePath && (_jsxs("span", { children: [f.filePath, f.startLine != null ? `:${f.startLine}` : ''] })), f.packageName && (_jsxs("span", { children: [f.packageName, 'packageVersion' in f && f.packageVersion
                                                ? `@${f.packageVersion}`
                                                : ''] })), _jsx("span", { style: { color: '#999' }, children: "Click to expand" })] })] }), _jsxs("div", { style: { display: 'flex', gap: 6, flexShrink: 0 }, children: [_jsx(Badge, { children: f.source }), _jsx(Badge, { children: vulnType })] })] }), _jsxs("div", { style: { padding: '0 10px 10px', borderTop: '1px solid #f0f0f0' }, children: [showTitle && (_jsxs("div", { style: { marginTop: 8 }, children: [_jsx("div", { style: { fontSize: 12, fontWeight: 500, color: '#888', marginBottom: 2 }, children: "Scanner finding" }), _jsx("p", { style: { fontSize: 13, margin: '0', color: '#333' }, children: truncate(title, 500) })] })), description && (_jsxs("div", { style: { marginTop: 8 }, children: [_jsx("div", { style: { fontSize: 12, fontWeight: 500, color: '#888', marginBottom: 2 }, children: "Description and remediation" }), _jsx("p", { style: { fontSize: 13, margin: '0', color: '#333' }, children: truncate(description, 500) })] })), 'codeSnippet' in f && f.codeSnippet && (_jsx("pre", { style: {
                            fontSize: 12,
                            backgroundColor: '#f5f5f5',
                            padding: 8,
                            borderRadius: 4,
                            overflow: 'auto',
                            marginTop: 8,
                            maxHeight: 200,
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                        }, children: truncate(String(f.codeSnippet), 2000) })), f.fixedVersion && (_jsxs("div", { style: { fontSize: 13, marginTop: 8, color: '#333' }, children: [_jsx("span", { style: { fontWeight: 500 }, children: "Fixed in: " }), f.fixedVersion] })), f.aiReview && _jsx(AiReviewBlock, { review: f.aiReview })] })] }));
}
function Badge({ children, color, light = true, }) {
    return (_jsx("span", { style: {
            fontSize: 11,
            padding: '2px 6px',
            borderRadius: 3,
            backgroundColor: light ? '#e0e0e0' : (color || '#999'),
            color: light ? '#333' : '#fff',
        }, children: children }));
}
function AiReviewBlock({ review }) {
    return (_jsxs("div", { style: {
            marginTop: 8,
            padding: 8,
            backgroundColor: '#f9f9f9',
            borderRadius: 4,
            fontSize: 13,
        }, children: [_jsxs("div", { style: { fontWeight: 500, marginBottom: 4 }, children: ["AI Review: ", VERDICT_LABELS[review.verdict] || review.verdict, _jsxs("span", { style: { fontWeight: 400, color: '#666', marginLeft: 8 }, children: [Math.round(review.confidence * 100), "% confidence"] })] }), _jsx("p", { style: { margin: '4px 0', color: '#444' }, children: truncate(review.explanation, 1000) }), review.suggestedFix && (_jsxs("div", { style: { marginTop: 4 }, children: [_jsx("span", { style: { fontWeight: 500 }, children: "Suggested fix: " }), truncate(review.suggestedFix, 1000)] }))] }));
}
