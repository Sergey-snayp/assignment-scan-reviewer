import { Injectable, Logger } from '@nestjs/common';
import { mkdtemp, rm } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import { CommandRunnerService } from '../common/command-runner.service';

@Injectable()
export class RepositoryClonerService {
  private readonly logger = new Logger(RepositoryClonerService.name);

  constructor(private commandRunner: CommandRunnerService) {}

  async clone(url: string): Promise<string> {
    this.validateUrl(url);
    const dir = await mkdtemp(join(tmpdir(), 'scan-'));
    this.logger.log(`Cloning ${url} into ${dir}`);
    await this.commandRunner.run(
      'git',
      ['clone', '--depth', '1', '--single-branch', url, dir],
      { timeout: 120_000 },
    );
    return dir;
  }

  async cleanup(path: string): Promise<void> {
    await rm(path, { recursive: true, force: true }).catch((err) =>
      this.logger.warn(`Cleanup failed for ${path}: ${err.message}`),
    );
  }

  private validateUrl(url: string): void {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      throw new Error('Only HTTP(S) repository URLs are supported');
    }
  }
}
