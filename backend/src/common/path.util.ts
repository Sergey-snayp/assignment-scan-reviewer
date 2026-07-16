import { resolve, relative, normalize } from 'path';

export function safeJoin(base: string, untrustedPath: string): string {
  const resolved = resolve(base, normalize(untrustedPath));
  if (!resolved.startsWith(resolve(base))) {
    throw new Error('Path traversal detected');
  }
  return resolved;
}

export function toRelativePath(base: string, absolutePath: string): string {
  return relative(base, absolutePath);
}
