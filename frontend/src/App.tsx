import { useState, useEffect } from 'react';
import { createScan, getFindings } from './api/scans.api';
import { useScanEvents } from './hooks/use-scan-events';
import { RepositoryForm } from './components/RepositoryForm';
import { ScanProgress } from './components/ScanProgress';
import { ScanCounters } from './components/ScanCounters';
import { FindingsList } from './components/FindingsList';
import { Finding } from './types/scan.types';

export default function App() {
  const [scanId, setScanId] = useState<string | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { status, step, progress, error } = useScanEvents(scanId);

  const isRunning =
    !!scanId && status !== 'COMPLETED' && status !== 'FAILED';

  const handleSubmit = async (url: string) => {
    setSubmitError(null);
    setFindings([]);
    try {
      const scan = await createScan(url);
      setScanId(scan.id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed');
    }
  };

  useEffect(() => {
    if (status === 'COMPLETED' && scanId) {
      getFindings(scanId).then(setFindings).catch(() => {});
    }
  }, [status, scanId]);

  const handleReset = () => {
    setScanId(null);
    setFindings([]);
    setSubmitError(null);
  };

  return (
    <div className="app">
      <h1>Security Scanner</h1>
      <RepositoryForm onSubmit={handleSubmit} disabled={isRunning} />
      {submitError && <div className="error">{submitError}</div>}
      {scanId && (
        <>
          <ScanProgress status={status} step={step} error={error} />
          <ScanCounters progress={progress} findings={findings} />
          <FindingsList findings={findings} />
          {!isRunning && (
            <button className="btn btn-secondary" onClick={handleReset}>
              New Scan
            </button>
          )}
        </>
      )}
    </div>
  );
}
