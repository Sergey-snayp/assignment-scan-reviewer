import { Injectable, Logger } from '@nestjs/common';
import { mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { CommandRunnerService } from '../common/command-runner.service';

const CLONE_TIMEOUT_MS = 120_000;
const SHA_TIMEOUT_MS = 10_000;
const TEMP_PREFIX = 'scanner-';
const GITHUB_URL_RE = /^https:\/\/github\.com\/([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+?)(?:\.git)?$/;
const COMMIT_SHA_RE = /^[0-9a-f]{40}$/;

@Injectable()
export class RepositoryClonerService {
  private readonly logger = new Logger(RepositoryClonerService.name);
  private readonly tempBase = resolve(tmpdir());

  async clone(scanId: string, repositoryUrl: string): Promise<string> {
    this.validateScanId(scanId);
    this.validateUrl(repositoryUrl);

    const dir = await mkdtemp(join(this.tempBase, TEMP_PREFIX));
    this.logger.log(`Clone started for scan ${scanId}`);

    try {
      const result = await this.commandRunner.run({
        command: 'git',
        args: ['clone', '--depth', '1', '--single-branch', '--no-tags', repositoryUrl, dir],
        timeoutMs: CLONE_TIMEOUT_MS,
      });

      if (result.timedOut) {
        throw new Error('Repository clone timed out');
      }

      if (result.exitCode !== 0) {
        throw new Error(`Clone failed with exit code ${result.exitCode}`);
      }

      return dir;
    } catch (error) {
      await this.forceRemove(dir);
      throw error;
    }
  }

  async getCommitSha(repositoryPath: string): Promise<string> {
    this.assertInsideTempBase(repositoryPath);

    const result = await this.commandRunner.run({
      command: 'git',
      args: ['rev-parse', 'HEAD'],
      cwd: repositoryPath,
      timeoutMs: SHA_TIMEOUT_MS,
    });

    if (result.exitCode !== 0) {
      throw new Error('Failed to read commit SHA');
    }

    const sha = result.stdout.trim();

    if (!COMMIT_SHA_RE.test(sha)) {
      throw new Error('Failed to read commit SHA');
    }

    return sha;
  }

  async cleanup(repositoryPath: string): Promise<void> {
    this.assertInsideTempBase(repositoryPath);
    await this.forceRemove(repositoryPath);
  }

  private validateScanId(scanId: string): void {
    if (!scanId || typeof scanId !== 'string') {
      throw new Error('Invalid scan ID');
    }
  }

  private validateUrl(url: string): void {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error('Invalid repository URL');
    }

    if (parsed.protocol !== 'https:') {
      throw new Error('Only HTTPS repository URLs are supported');
    }

    if (parsed.hostname !== 'github.com') {
      throw new Error('Only github.com repositories are supported');
    }

    if (parsed.username || parsed.password) {
      throw new Error('Repository URL must not contain credentials');
    }

    if (parsed.search || parsed.hash) {
      throw new Error('Repository URL must not contain query parameters or fragments');
    }

    if (!GITHUB_URL_RE.test(url)) {
      throw new Error('Invalid GitHub repository URL format');
    }
  }

  private assertInsideTempBase(dirPath: string): void {
    const resolved = resolve(dirPath);
    if (!resolved.startsWith(this.tempBase + '/') || !resolved.includes(TEMP_PREFIX)) {
      throw new Error('Path is outside the scanner temporary directory');
    }
  }

  private async forceRemove(dirPath: string): Promise<void> {
    await rm(dirPath, { recursive: true, force: true }).catch(() => {});
  }

  constructor(private readonly commandRunner: CommandRunnerService) {}
}
