import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
function safeCount(value) {
    if (!Number.isFinite(value) || value < 0)
        return 0;
    return Math.floor(value);
}
const baseStyle = {
    display: 'inline-block',
    padding: '8px 16px',
    textAlign: 'center',
    borderRadius: 4,
    minWidth: 80,
    border: '2px solid transparent',
    cursor: 'pointer',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    lineHeight: 'inherit',
};
function counterStyle(active) {
    return {
        ...baseStyle,
        backgroundColor: active ? '#1976d2' : '#f5f5f5',
        color: active ? '#fff' : 'inherit',
        borderColor: active ? '#1565c0' : 'transparent',
    };
}
export function ScanCounters({ codeFindings, dependencyFindings, totalFindings, selectedFilter, onFilterChange, }) {
    const filters = [
        { filter: 'ALL', label: 'Total', count: totalFindings },
        { filter: 'CODE', label: 'Application', count: codeFindings },
        { filter: 'DEPENDENCY', label: 'Dependency', count: dependencyFindings },
    ];
    return (_jsx("div", { style: { display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }, children: filters.map(({ filter, label, count }) => (_jsxs("button", { type: "button", style: counterStyle(selectedFilter === filter), "aria-pressed": selectedFilter === filter, onClick: () => onFilterChange(filter), children: [_jsx("div", { style: { fontSize: 20, fontWeight: 600 }, children: safeCount(count) }), _jsx("div", { style: {
                        fontSize: 12,
                        color: selectedFilter === filter ? 'rgba(255,255,255,0.85)' : '#666',
                    }, children: label })] }, filter))) }));
}
