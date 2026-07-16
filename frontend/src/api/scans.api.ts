import { Scan, Finding } from '../types/scan.types';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export async function createScan(repositoryUrl: string): Promise<Scan> {
  const res = await fetch(`${API_BASE}/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repositoryUrl }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || 'Failed to create scan');
  }
  return res.json();
}

export async function getScan(id: string): Promise<Scan> {
  const res = await fetch(`${API_BASE}/scans/${id}`);
  if (!res.ok) throw new Error('Failed to fetch scan');
  return res.json();
}

export async function getFindings(scanId: string): Promise<Finding[]> {
  const res = await fetch(`${API_BASE}/scans/${scanId}/findings`);
  if (!res.ok) throw new Error('Failed to fetch findings');
  return res.json();
}

export function sseUrl(scanId: string): string {
  return `${API_BASE}/scans/${scanId}/events`;
}
