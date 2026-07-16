import { toRepositoryRelativePath, normalizeRelativePath } from './path.util';

describe('toRepositoryRelativePath', () => {
  const repoPath = '/tmp/scanner-abc123';

  it('strips absolute clone prefix and returns relative path', () => {
    expect(
      toRepositoryRelativePath('/tmp/scanner-abc123/app/views/profile.html', repoPath),
    ).toBe('app/views/profile.html');
  });

  it('handles nested directories', () => {
    expect(
      toRepositoryRelativePath('/tmp/scanner-abc123/src/utils/auth.ts', repoPath),
    ).toBe('src/utils/auth.ts');
  });

  it('returns root-level files', () => {
    expect(
      toRepositoryRelativePath('/tmp/scanner-abc123/package-lock.json', repoPath),
    ).toBe('package-lock.json');
  });

  it('rejects paths outside the repository', () => {
    expect(
      toRepositoryRelativePath('/etc/passwd', repoPath),
    ).toBeUndefined();
  });

  it('rejects traversal above repository root', () => {
    expect(
      toRepositoryRelativePath('/tmp/scanner-abc123/../../../etc/passwd', repoPath),
    ).toBeUndefined();
  });

  it('passes through already-relative paths', () => {
    expect(
      toRepositoryRelativePath('app/views/profile.html', repoPath),
    ).toBe('app/views/profile.html');
  });

  it('strips leading ./ from relative paths', () => {
    expect(
      toRepositoryRelativePath('./src/index.ts', repoPath),
    ).toBe('src/index.ts');
  });

  it('normalizes backslashes in relative paths', () => {
    expect(
      toRepositoryRelativePath('.\\src\\index.ts', repoPath),
    ).toBe('src/index.ts');
  });
});

describe('normalizeRelativePath', () => {
  it('rejects absolute paths', () => {
    expect(normalizeRelativePath('/tmp/scanner-abc123/file.ts')).toBeUndefined();
  });

  it('accepts clean relative paths', () => {
    expect(normalizeRelativePath('app/views/profile.html')).toBe('app/views/profile.html');
  });
});
