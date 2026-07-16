import { posix, relative, isAbsolute } from 'node:path';

const WINDOWS_DRIVE_RE = /^[a-zA-Z]:[/\\]/;
const UNC_RE = /^[/\\]{2}/;

export function normalizeRelativePath(
  value: string | null | undefined,
): string | undefined {
  if (value == null) return undefined;

  let p = value.trim().replace(/\\/g, '/');

  if (!p) return undefined;
  if (p.startsWith('/')) return undefined;
  if (WINDOWS_DRIVE_RE.test(p)) return undefined;
  if (UNC_RE.test(value)) return undefined;

  p = p.replace(/\/+/g, '/');
  while (p.startsWith('./')) p = p.slice(2);

  p = posix.normalize(p);

  if (p === '.' || p === '..') return undefined;
  if (p.startsWith('../')) return undefined;
  if (p.startsWith('/')) return undefined;

  return p;
}

export function toRepositoryRelativePath(
  filePath: string,
  repositoryPath: string,
): string | undefined {
  const rel = isAbsolute(filePath)
    ? relative(repositoryPath, filePath)
    : filePath;

  return normalizeRelativePath(rel);
}

const MAX_SNIPPET_LENGTH = 500;

export function normalizeCodeSnippet(
  value: string | null | undefined,
): string {
  if (value == null) return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_SNIPPET_LENGTH);
}
