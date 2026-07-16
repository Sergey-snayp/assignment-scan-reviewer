import { Injectable, Logger } from '@nestjs/common';
import { Scanner } from '../scanner.interface';
import { ScannerResult } from '../scanner.types';
import { CommandRunnerService } from '../../common/command-runner.service';
import { OsvNormalizer } from './osv.normalizer';
import { OsvOutput } from './osv.types';

@Injectable()
export class OsvScanner implements Scanner {
  readonly name = 'osv';
  private readonly logger = new Logger(OsvScanner.name);

  constructor(
    private commandRunner: CommandRunnerService,
    private normalizer: OsvNormalizer,
  ) {}

  async scan(repoPath: string): Promise<ScannerResult> {
    try {
      const { stdout } = await this.commandRunner.run(
        'osv-scanner',
        ['--json', '-r', repoPath],
        { timeout: 300_000 },
      );
      return this.parseOutput(stdout);
    } catch (error: unknown) {
      return this.handleError(error);
    }
  }

  private parseOutput(stdout: string): ScannerResult {
    const output: OsvOutput = JSON.parse(stdout);
    return {
      scanner: this.name,
      findings: this.normalizer.normalize(output.results ?? []),
      errors: [],
    };
  }

  private handleError(error: unknown): ScannerResult {
    const err = error as { stdout?: string; message?: string };
    if (err.stdout) {
      try {
        return this.parseOutput(err.stdout);
      } catch {
        // stdout wasn't valid JSON
      }
    }
    this.logger.warn(`OSV scan failed: ${err.message}`);
    return { scanner: this.name, findings: [], errors: [err.message ?? 'Unknown OSV error'] };
  }
}
