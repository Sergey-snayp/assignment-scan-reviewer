import { createHash } from 'node:crypto';

type Part = string | number | boolean | null | undefined;

export function sha256Parts(parts: ReadonlyArray<Part>): string {
  const hash = createHash('sha256');

  for (const part of parts) {
    const encoded = encodePart(part);
    hash.update(encoded);
  }

  return hash.digest('hex');
}

function encodePart(part: Part): string {
  if (part === undefined) return 'u:';
  if (part === null) return 'n:';
  if (typeof part === 'boolean') return `b:${part}`;
  if (typeof part === 'number') return `d:${part}`;
  return `s:${part.length}:${part}`;
}
