import { ScanProgress, Finding } from '../types/scan.types';

interface Props {
  progress: ScanProgress | null;
  findings: Finding[];
}

export function ScanCounters({ progress, findings }: Props) {
  const total = findings.length || progress?.totalFindings || 0;
  const analyzed = progress?.analyzedFindings || 0;

  const bySeverity = findings.reduce(
    (acc, f) => {
      const key = f.severity.toLowerCase();
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <div className="counters">
      <div className="counter">
        <div className="value">{total}</div>
        <div className="label">Total</div>
      </div>
      {findings.length === 0 && analyzed > 0 && (
        <div className="counter">
          <div className="value">{analyzed}</div>
          <div className="label">Analyzed</div>
        </div>
      )}
      {findings.length > 0 && (
        <>
          <div className="counter critical">
            <div className="value">{bySeverity['critical'] || 0}</div>
            <div className="label">Critical</div>
          </div>
          <div className="counter high">
            <div className="value">{bySeverity['high'] || 0}</div>
            <div className="label">High</div>
          </div>
          <div className="counter medium">
            <div className="value">{bySeverity['medium'] || 0}</div>
            <div className="label">Medium</div>
          </div>
          <div className="counter low">
            <div className="value">{bySeverity['low'] || 0}</div>
            <div className="label">Low</div>
          </div>
        </>
      )}
    </div>
  );
}
