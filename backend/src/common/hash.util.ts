import { createHash } from 'crypto';

export function fingerprint(
  ...parts: (string | number | undefined)[]
): string {
  const hash = createHash('sha256');
  for (const part of parts) {
    if (part !== undefined) {
      hash.update(String(part));
      hash.update('\0');
    }
  }
  return hash.digest('hex');
}
