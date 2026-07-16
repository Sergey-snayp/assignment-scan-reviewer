import { useState, useEffect } from 'react';
import { ScanStatus, ScanProgress, ScanEvent } from '../types/scan.types';
import { sseUrl } from '../api/scans.api';

export function useScanEvents(scanId: string | null) {
  const [status, setStatus] = useState<ScanStatus>('PENDING');
  const [step, setStep] = useState<string | undefined>();
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!scanId) return;

    setStatus('PENDING');
    setStep(undefined);
    setProgress(null);
    setError(null);

    const es = new EventSource(sseUrl(scanId));

    es.onmessage = (msg) => {
      const event: ScanEvent = JSON.parse(msg.data);
      setStatus(event.status);
      setStep(event.step);
      if (event.progress) setProgress(event.progress);
      if (event.error) setError(event.error);

      if (event.status === 'COMPLETED' || event.status === 'FAILED') {
        es.close();
      }
    };

    es.onerror = () => {
      es.close();
    };

    return () => es.close();
  }, [scanId]);

  return { status, step, progress, error };
}
