import { FindingsService } from './findings.service';
import { NormalizedFinding } from './finding.types';

function makeFinding(overrides: Partial<NormalizedFinding> = {}): NormalizedFinding {
  return {
    source: 'SEMGREP',
    category: 'CODE',
    severity: 'MEDIUM',
    title: 'XSS vulnerability',
    description: 'Detected potential XSS',
    fingerprint: 'abc123def456',
    rawPayload: {},
    ...overrides,
  };
}

describe('FindingsService', () => {
  describe('saveFindings', () => {
    it('repeated upsert for same scanId+fingerprint returns existing row without creating duplicate', async () => {
      const existingRow = {
        id: 'row-1',
        fingerprint: 'abc123def456',
        category: 'CODE',
        filePath: null,
        startLine: null,
      };

      const mockUpsert = jest.fn().mockResolvedValue(existingRow);
      const mockPrisma = {
        finding: { upsert: mockUpsert },
      } as any;

      const service = new FindingsService(mockPrisma);
      const finding = makeFinding({ fingerprint: 'abc123def456' });

      const first = await service.saveFindings('scan-1', [finding]);
      const second = await service.saveFindings('scan-1', [finding]);

      expect(first).toHaveLength(1);
      expect(second).toHaveLength(1);
      expect(first[0].id).toBe(second[0].id);

      expect(mockUpsert).toHaveBeenCalledTimes(2);
      for (const call of mockUpsert.mock.calls) {
        expect(call[0].where).toEqual({
          scanId_fingerprint: { scanId: 'scan-1', fingerprint: 'abc123def456' },
        });
        expect(call[0].update).toEqual({});
      }
    });

    it('skips findings with empty fingerprint', async () => {
      const mockUpsert = jest.fn();
      const mockPrisma = {
        finding: { upsert: mockUpsert },
      } as any;

      const service = new FindingsService(mockPrisma);

      const result = await service.saveFindings('scan-1', [
        makeFinding({ fingerprint: '' }),
        makeFinding({ fingerprint: '   ' }),
        makeFinding({ fingerprint: undefined }),
      ]);

      expect(result).toHaveLength(0);
      expect(mockUpsert).not.toHaveBeenCalled();
    });

    it('continues saving remaining findings when one fails', async () => {
      const mockUpsert = jest.fn()
        .mockRejectedValueOnce(new Error('DB error'))
        .mockResolvedValueOnce({
          id: 'row-2',
          fingerprint: 'fp-2',
          category: 'CODE',
          filePath: null,
          startLine: null,
        });

      const mockPrisma = {
        finding: { upsert: mockUpsert },
      } as any;

      const service = new FindingsService(mockPrisma);

      const result = await service.saveFindings('scan-1', [
        makeFinding({ fingerprint: 'fp-1' }),
        makeFinding({ fingerprint: 'fp-2' }),
      ]);

      expect(result).toHaveLength(1);
      expect(result[0].fingerprint).toBe('fp-2');
    });
  });
});
