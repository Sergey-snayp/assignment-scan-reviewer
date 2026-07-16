import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
function safeCount(value) {
    if (!Number.isFinite(value) || value < 0)
        return 0;
    return Math.floor(value);
}
const counterStyle = {
    display: 'inline-block',
    padding: '8px 16px',
    textAlign: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 4,
    minWidth: 80,
};
export function ScanCounters({ codeFindings, dependencyFindings, totalFindings, }) {
    return (_jsxs("div", { style: { display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }, children: [_jsxs("div", { style: counterStyle, children: [_jsx("div", { style: { fontSize: 20, fontWeight: 600 }, children: safeCount(totalFindings) }), _jsx("div", { style: { fontSize: 12, color: '#666' }, children: "Total" })] }), _jsxs("div", { style: counterStyle, children: [_jsx("div", { style: { fontSize: 20, fontWeight: 600 }, children: safeCount(codeFindings) }), _jsx("div", { style: { fontSize: 12, color: '#666' }, children: "Code" })] }), _jsxs("div", { style: counterStyle, children: [_jsx("div", { style: { fontSize: 20, fontWeight: 600 }, children: safeCount(dependencyFindings) }), _jsx("div", { style: { fontSize: 12, color: '#666' }, children: "Dependency" })] })] }));
}
