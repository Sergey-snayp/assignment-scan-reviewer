import { CSSProperties } from 'react';
import { FindingFilter } from '../types/scan.types';

interface ScanCountersProps {
  codeFindings: number;
  dependencyFindings: number;
  totalFindings: number;
  selectedFilter: FindingFilter;
  onFilterChange: (filter: FindingFilter) => void;
}

function safeCount(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

const baseStyle: CSSProperties = {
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

function counterStyle(active: boolean): CSSProperties {
  return {
    ...baseStyle,
    backgroundColor: active ? '#1976d2' : '#f5f5f5',
    color: active ? '#fff' : 'inherit',
    borderColor: active ? '#1565c0' : 'transparent',
  };
}

export function ScanCounters({
  codeFindings,
  dependencyFindings,
  totalFindings,
  selectedFilter,
  onFilterChange,
}: ScanCountersProps) {
  const filters: { filter: FindingFilter; label: string; count: number }[] = [
    { filter: 'ALL', label: 'Total', count: totalFindings },
    { filter: 'CODE', label: 'Application', count: codeFindings },
    { filter: 'DEPENDENCY', label: 'Dependency', count: dependencyFindings },
  ];

  return (
    <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
      {filters.map(({ filter, label, count }) => (
        <button
          key={filter}
          type="button"
          style={counterStyle(selectedFilter === filter)}
          aria-pressed={selectedFilter === filter}
          onClick={() => onFilterChange(filter)}
        >
          <div style={{ fontSize: 20, fontWeight: 600 }}>{safeCount(count)}</div>
          <div
            style={{
              fontSize: 12,
              color: selectedFilter === filter ? 'rgba(255,255,255,0.85)' : '#666',
            }}
          >
            {label}
          </div>
        </button>
      ))}
    </div>
  );
}
