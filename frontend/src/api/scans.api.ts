import { CreateScanResponse, ScanDetail } from '../types/scan.types';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000')
  .replace(/\/+$/, '');

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = 'Request failed';
    try {
      const body = await res.json();
      if (typeof body?.message === 'string' && body.message.trim()) {
        message = body.message.slice(0, 300);
      }
    } catch {
      // ignore parse errors
    }
    throw new Error(message);
  }
  return res.json();
}

export async function createScan(repositoryUrl: string): Promise<CreateScanResponse> {
  if (!repositoryUrl || !repositoryUrl.trim()) {
    throw new Error('Repository URL is required');
  }

  const res = await fetch(`${BASE_URL}/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repositoryUrl }),
  });

  return handleResponse<CreateScanResponse>(res);
}

export async function getScan(scanId: string): Promise<ScanDetail> {
  if (!scanId || !scanId.trim()) {
    throw new Error('Scan ID is required');
  }

  const res = await fetch(`${BASE_URL}/scans/${encodeURIComponent(scanId)}`);

  return handleResponse<ScanDetail>(res);
}

export function getScanEventsUrl(scanId: string): string {
  if (!scanId || !scanId.trim()) {
    throw new Error('Scan ID is required');
  }

  return `${BASE_URL}/scans/${encodeURIComponent(scanId)}/events`;
}
