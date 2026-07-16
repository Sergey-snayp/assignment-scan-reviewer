import { Finding } from '../types/scan.types';

interface Props {
  findings: Finding[];
}

export function FindingsList({ findings }: Props) {
  if (findings.length === 0) return null;

  return (
    <div className="findings">
      <h2>Findings ({findings.length})</h2>
      {findings.map((f) => (
        <div key={f.id} className="finding">
          <div className="finding-header">
            <div>
              <span className="finding-title">{f.title}</span>
              <div className="finding-meta">
                <span className={`badge ${f.type.toLowerCase()}`}>
                  {f.type}
                </span>{' '}
                <span className={`badge ${f.severity.toLowerCase()}`}>
                  {f.severity}
                </span>{' '}
                {f.source}
                {f.filePath && ` · ${f.filePath}`}
                {f.startLine != null && `:${f.startLine}`}
              </div>
            </div>
          </div>

          <div className="finding-desc">{f.description}</div>

          {f.packageName && (
            <div className="finding-meta" style={{ marginTop: 8 }}>
              Package: {f.packageName}@{f.packageVersion}
              {f.fixedVersion && ` → fix: ${f.fixedVersion}`}
              {f.cveIds.length > 0 && ` · ${f.cveIds.join(', ')}`}
            </div>
          )}

          {f.snippet && (
            <div className="finding-snippet">{f.snippet}</div>
          )}

          {f.aiExplanation && (
            <div className="finding-ai">
              <h4>
                AI Assessment
                {f.aiConfidence != null &&
                  ` (${Math.round(f.aiConfidence * 100)}% confidence)`}
                {f.aiSeverity &&
                  f.aiSeverity !== f.severity &&
                  ` — adjusted: ${f.aiSeverity}`}
              </h4>
              <p>{f.aiExplanation}</p>
              {f.aiSuggestion && (
                <>
                  <h4 style={{ marginTop: 8 }}>Suggestion</h4>
                  <p>{f.aiSuggestion}</p>
                </>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
