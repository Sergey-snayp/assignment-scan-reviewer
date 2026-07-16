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
const VERDICT_LABELS = {
    LIKELY_TRUE_POSITIVE: 'Likely True Positive',
    LIKELY_FALSE_POSITIVE: 'Likely False Positive',
    NEEDS_REVIEW: 'Needs Review',
};
function truncate(text, max) {
    if (text.length <= max)
        return text;
    return text.slice(0, max) + '…';
}
function sortBySeverity(findings) {
    return [...findings].sort((a, b) => {
        const aOrder = SEVERITY_ORDER[a.severity] ?? 5;
        const bOrder = SEVERITY_ORDER[b.severity] ?? 5;
        return aOrder - bOrder;
    });
}
export function FindingsList({ findings }) {
    if (findings.length === 0) {
        return (_jsx("div", { style: { color: '#666', fontStyle: 'italic', padding: 16 }, children: "No findings yet" }));
    }
    const sorted = sortBySeverity(findings);
    return (_jsxs("div", { children: [_jsxs("h3", { style: { marginBottom: 12 }, children: ["Findings (", findings.length, ")"] }), sorted.map((f) => (_jsxs("details", { style: {
                    border: '1px solid #e0e0e0',
                    borderRadius: 6,
                    marginBottom: 8,
                    borderLeft: `4px solid ${SEVERITY_COLORS[f.severity] || '#999'}`,
                }, children: [_jsxs("summary", { style: {
                            padding: 12,
                            cursor: 'pointer',
                            listStyle: 'none',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            flexWrap: 'wrap',
                            gap: 8,
                        }, children: [_jsxs("div", { style: { flex: 1, minWidth: 0 }, children: [_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 8 }, children: [_jsx("span", { style: { fontSize: 12, color: '#999', flexShrink: 0 }, children: "\u25B6" }), _jsx("strong", { style: { fontSize: 14 }, children: truncate(f.title, 200) })] }), _jsxs("div", { style: {
                                            fontSize: 12,
                                            color: '#666',
                                            marginTop: 4,
                                            marginLeft: 20,
                                            display: 'flex',
                                            flexWrap: 'wrap',
                                            gap: 8,
                                        }, children: [f.cwe && _jsxs("span", { children: ["CWE: ", f.cwe] }), f.cve && _jsxs("span", { children: ["CVE: ", f.cve] }), f.filePath && (_jsxs("span", { children: [f.filePath, f.startLine != null ? `:${f.startLine}` : ''] })), f.packageName && (_jsxs("span", { children: [f.packageName, 'packageVersion' in f && f.packageVersion
                                                        ? `@${f.packageVersion}`
                                                        : ''] }))] })] }), _jsxs("div", { style: { display: 'flex', gap: 6, flexShrink: 0 }, children: [_jsx(Badge, { color: SEVERITY_COLORS[f.severity] || '#999', light: false, children: f.severity }), _jsx(Badge, { children: f.source }), _jsx(Badge, { children: f.category })] })] }), _jsxs("div", { style: { padding: '0 12px 12px', borderTop: '1px solid #f0f0f0' }, children: ['description' in f && f.description && (_jsx("p", { style: { fontSize: 13, margin: '8px 0 0', color: '#333' }, children: truncate(String(f.description), 500) })), 'codeSnippet' in f && f.codeSnippet && (_jsx("pre", { style: {
                                    fontSize: 12,
                                    backgroundColor: '#f5f5f5',
                                    padding: 8,
                                    borderRadius: 4,
                                    overflow: 'auto',
                                    marginTop: 8,
                                    maxHeight: 200,
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word',
                                }, children: truncate(String(f.codeSnippet), 2000) })), f.fixedVersion && (_jsxs("div", { style: { fontSize: 13, marginTop: 8, color: '#333' }, children: [_jsx("span", { style: { fontWeight: 500 }, children: "Fixed in: " }), f.fixedVersion] })), f.aiReview && _jsx(AiReviewBlock, { review: f.aiReview })] })] }, f.id)))] }));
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
