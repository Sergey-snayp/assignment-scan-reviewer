import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState, useRef } from 'react';
import { createScan, getScan } from './api/scans.api';
import { useScanEvents } from './hooks/use-scan-events';
import { RepositoryForm } from './components/RepositoryForm';
import { ScanProgress } from './components/ScanProgress';
import { ScanCounters } from './components/ScanCounters';
import { FindingsList } from './components/FindingsList';
import { RiskOverview } from './components/RiskOverview';
export default function App() {
    const [scanId, setScanId] = useState(null);
    const [detail, setDetail] = useState(null);
    const [liveFindings, setLiveFindings] = useState([]);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [warning, setWarning] = useState(null);
    const [aiMessage, setAiMessage] = useState(null);
    const [filter, setFilter] = useState('ALL');
    const generationRef = useRef(0);
    const refreshingRef = useRef(false);
    const scanActive = !!scanId && (!detail || detail.status === 'QUEUED' || detail.status === 'RUNNING');
    const formDisabled = submitting || scanActive;
    const handleSubmit = async (repositoryUrl) => {
        const gen = ++generationRef.current;
        setError(null);
        setWarning(null);
        setAiMessage(null);
        setDetail(null);
        setLiveFindings([]);
        setScanId(null);
        setFilter('ALL');
        setSubmitting(true);
        try {
            const result = await createScan(repositoryUrl);
            if (gen !== generationRef.current)
                return;
            const now = new Date().toISOString();
            setScanId(result.id);
            setDetail({
                id: result.id,
                repositoryUrl,
                status: 'QUEUED',
                stage: 'QUEUED',
                progress: 0,
                codeFindings: 0,
                dependencyFindings: 0,
                totalFindings: 0,
                createdAt: now,
                updatedAt: now,
                errorMessage: null,
                findings: [],
            });
            try {
                const scanDetail = await getScan(result.id);
                if (gen !== generationRef.current)
                    return;
                setDetail(scanDetail);
            }
            catch {
                if (gen !== generationRef.current)
                    return;
                setWarning('Could not load scan details');
            }
        }
        catch (err) {
            if (gen !== generationRef.current)
                return;
            setError(err instanceof Error ? err.message : 'Failed to start scan');
            setScanId(null);
        }
        finally {
            if (gen === generationRef.current) {
                setSubmitting(false);
            }
        }
    };
    const { connected } = useScanEvents(scanId, {
        onEvent: (event) => {
            switch (event.type) {
                case 'STAGE_CHANGED': {
                    let status;
                    if (event.stage === 'COMPLETED')
                        status = 'COMPLETED';
                    else if (event.stage === 'FAILED')
                        status = 'FAILED';
                    else if (event.stage !== 'QUEUED')
                        status = 'RUNNING';
                    else
                        status = 'QUEUED';
                    setDetail((prev) => prev
                        ? { ...prev, stage: event.stage, progress: event.progress, status }
                        : prev);
                    break;
                }
                case 'SCANNERS_COMPLETED':
                    setDetail((prev) => prev
                        ? {
                            ...prev,
                            codeFindings: event.codeFindings,
                            dependencyFindings: event.dependencyFindings,
                            totalFindings: event.codeFindings + event.dependencyFindings,
                        }
                        : prev);
                    break;
                case 'DEDUPLICATION_COMPLETED':
                    setDetail((prev) => prev ? { ...prev, totalFindings: event.after } : prev);
                    break;
                case 'AI_REVIEW_PROGRESS':
                    setAiMessage(`AI review: ${event.completed} / ${event.total}`);
                    break;
                case 'FINDING_READY': {
                    const incoming = event.finding;
                    setLiveFindings((prev) => {
                        const idx = prev.findIndex((f) => f.id === incoming.id);
                        if (idx >= 0) {
                            const next = [...prev];
                            next[idx] = incoming;
                            return next;
                        }
                        return [...prev, incoming];
                    });
                    break;
                }
                case 'AI_REVIEW_SKIPPED':
                    setAiMessage('AI review was not configured');
                    break;
                case 'SCAN_COMPLETED': {
                    const gen = generationRef.current;
                    if (scanId) {
                        getScan(scanId)
                            .then((restDetail) => {
                            if (generationRef.current !== gen)
                                return;
                            setDetail(restDetail);
                            setLiveFindings([]);
                            setAiMessage(null);
                            setWarning(null);
                        })
                            .catch(() => {
                            if (generationRef.current !== gen)
                                return;
                            setDetail((prev) => prev
                                ? {
                                    ...prev,
                                    status: 'COMPLETED',
                                    stage: 'COMPLETED',
                                    progress: 100,
                                }
                                : prev);
                            setWarning('Scan completed but could not refresh details');
                        });
                    }
                    break;
                }
                case 'SCAN_FAILED': {
                    setDetail((prev) => prev
                        ? {
                            ...prev,
                            status: 'FAILED',
                            stage: 'FAILED',
                            errorMessage: event.message,
                        }
                        : prev);
                    const gen = generationRef.current;
                    if (scanId) {
                        getScan(scanId)
                            .then((restDetail) => {
                            if (generationRef.current !== gen)
                                return;
                            setDetail(restDetail);
                            setLiveFindings([]);
                        })
                            .catch(() => {
                            // retain event state
                        });
                    }
                    break;
                }
            }
        },
        onConnectionError: () => {
            if (refreshingRef.current || !scanId)
                return;
            refreshingRef.current = true;
            const gen = generationRef.current;
            getScan(scanId)
                .then((restDetail) => {
                if (generationRef.current !== gen)
                    return;
                setDetail(restDetail);
                if (restDetail.status === 'COMPLETED' || restDetail.status === 'FAILED') {
                    setLiveFindings([]);
                    setAiMessage(null);
                }
                setWarning(null);
            })
                .catch(() => {
                if (generationRef.current !== gen)
                    return;
                setWarning('Live updates disconnected');
            })
                .finally(() => {
                refreshingRef.current = false;
            });
        },
    });
    const hasLive = liveFindings.length > 0;
    const displayCodeFindings = hasLive
        ? liveFindings.filter((f) => f.category === 'CODE').length
        : (detail?.codeFindings ?? 0);
    const displayDepFindings = hasLive
        ? liveFindings.filter((f) => f.category === 'DEPENDENCY').length
        : (detail?.dependencyFindings ?? 0);
    const displayTotalFindings = hasLive
        ? liveFindings.length
        : (detail?.totalFindings ?? 0);
    const displayFindings = hasLive
        ? liveFindings
        : (detail?.findings ?? []);
    const filteredFindings = filter === 'ALL'
        ? displayFindings
        : displayFindings.filter((f) => f.category === filter);
    return (_jsxs("div", { style: {
            maxWidth: 900,
            margin: '0 auto',
            padding: '24px 16px',
            fontFamily: 'system-ui, sans-serif',
        }, children: [_jsx("h1", { style: { marginBottom: 4 }, children: "Security Scanner" }), _jsx("p", { style: { color: '#666', marginTop: 0, marginBottom: 20 }, children: "Scan public GitHub repositories for security vulnerabilities" }), _jsx(RepositoryForm, { disabled: formDisabled, onSubmit: handleSubmit }), error && (_jsx("div", { style: { color: '#d32f2f', marginTop: 12, fontSize: 14 }, children: error })), warning && (_jsx("div", { style: { color: '#f57c00', marginTop: 12, fontSize: 14 }, children: warning })), scanId && (_jsxs("div", { style: { marginTop: 20 }, children: [_jsxs("div", { style: { fontSize: 12, color: '#999', marginBottom: 12 }, children: ["Scan: ", scanId] }), detail && (_jsxs(_Fragment, { children: [_jsx(ScanProgress, { stage: detail.stage, progress: detail.progress, connected: connected }), _jsx(ScanCounters, { codeFindings: displayCodeFindings, dependencyFindings: displayDepFindings, totalFindings: displayTotalFindings, selectedFilter: filter, onFilterChange: setFilter })] })), detail?.status === 'FAILED' && detail.errorMessage && (_jsx("div", { style: { color: '#d32f2f', fontSize: 14, marginBottom: 12 }, children: detail.errorMessage })), aiMessage && (_jsx("div", { style: { fontSize: 13, color: '#666', marginBottom: 12 }, children: aiMessage })), filter !== 'ALL' && (_jsxs("div", { style: { fontSize: 13, color: '#666', marginBottom: 8 }, children: ["Showing: ", filteredFindings.length, ' ', filter === 'CODE' ? 'application' : 'dependency', ' ', "vulnerabilit", filteredFindings.length !== 1 ? 'ies' : 'y'] })), _jsx(RiskOverview, { findings: filteredFindings }), _jsx(FindingsList, { findings: filteredFindings, activeFilter: filter })] }))] }));
}
