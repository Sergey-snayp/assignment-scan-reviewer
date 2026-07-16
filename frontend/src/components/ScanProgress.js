import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const STAGE_LABELS = {
    QUEUED: 'Waiting to start…',
    CLONING: 'Cloning repository…',
    SCANNING: 'Running security scanners…',
    DEDUPLICATING: 'Deduplicating findings…',
    COLLECTING_CONTEXT: 'Collecting code context…',
    AI_REVIEW: 'Running AI review…',
    COMPLETED: 'Scan complete',
    FAILED: 'Scan failed',
};
export function ScanProgress({ stage, progress, connected }) {
    const clamped = Math.max(0, Math.min(100, Math.round(progress)));
    const isTerminal = stage === 'COMPLETED' || stage === 'FAILED';
    const barColor = stage === 'FAILED' ? '#d32f2f' : stage === 'COMPLETED' ? '#388e3c' : '#1976d2';
    return (_jsxs("div", { style: { marginBottom: 16 }, children: [_jsxs("div", { style: {
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 6,
                }, children: [_jsx("span", { style: { fontWeight: 500 }, children: STAGE_LABELS[stage] }), _jsxs("span", { style: { fontSize: 13, color: '#666' }, children: [clamped, "%"] })] }), _jsx("div", { style: {
                    width: '100%',
                    height: 8,
                    backgroundColor: '#e0e0e0',
                    borderRadius: 4,
                    overflow: 'hidden',
                }, children: _jsx("div", { style: {
                        width: `${clamped}%`,
                        height: '100%',
                        backgroundColor: barColor,
                        borderRadius: 4,
                        transition: 'width 0.3s ease',
                    } }) }), !isTerminal && (_jsx("div", { style: {
                    fontSize: 12,
                    color: connected ? '#388e3c' : '#f57c00',
                    marginTop: 4,
                }, children: connected ? 'Live updates connected' : 'Live updates disconnected' }))] }));
}
