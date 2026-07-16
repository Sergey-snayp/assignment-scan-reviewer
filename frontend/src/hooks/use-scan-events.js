import { useState, useEffect, useRef } from 'react';
import { getScanEventsUrl } from '../api/scans.api';
const VALID_EVENT_TYPES = new Set([
    'STAGE_CHANGED',
    'SCANNERS_COMPLETED',
    'DEDUPLICATION_COMPLETED',
    'AI_REVIEW_PROGRESS',
    'FINDING_READY',
    'AI_REVIEW_SKIPPED',
    'SCAN_COMPLETED',
    'SCAN_FAILED',
]);
const TERMINAL_TYPES = new Set(['SCAN_COMPLETED', 'SCAN_FAILED']);
export function useScanEvents(scanId, handlers) {
    const [connected, setConnected] = useState(false);
    const handlersRef = useRef(handlers);
    handlersRef.current = handlers;
    useEffect(() => {
        if (!scanId || !scanId.trim()) {
            setConnected(false);
            return;
        }
        let url;
        try {
            url = getScanEventsUrl(scanId);
        }
        catch {
            setConnected(false);
            return;
        }
        const es = new EventSource(url);
        es.onopen = () => {
            setConnected(true);
        };
        es.onmessage = (msg) => {
            try {
                const parsed = JSON.parse(msg.data);
                if (typeof parsed !== 'object' ||
                    parsed === null ||
                    !('type' in parsed) ||
                    !VALID_EVENT_TYPES.has(parsed.type)) {
                    return;
                }
                const event = parsed;
                handlersRef.current.onEvent(event);
                if (TERMINAL_TYPES.has(event.type)) {
                    es.close();
                    setConnected(false);
                }
            }
            catch {
                // ignore malformed messages
            }
        };
        es.onerror = () => {
            setConnected(false);
            handlersRef.current.onConnectionError?.();
        };
        return () => {
            es.close();
            setConnected(false);
        };
    }, [scanId]);
    return { connected };
}
