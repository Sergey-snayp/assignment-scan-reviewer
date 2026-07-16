import { Injectable, Logger } from '@nestjs/common';
import { Scanner } from '../scanner.interface';
import { ScannerResult } from '../scanner.types';
import { CommandRunnerService } from '../../common/command-runner.service';
import { SemgrepNormalizer } from './semgrep.normalizer';
import { SemgrepOutput } from './semgrep.types';

@Injectable()
export class SemgrepScanner implements Scanner {
  readonly name = 'semgrep';
  private readonly logger = new Logger(SemgrepScanner.name);

  constructor(
    private commandRunner: CommandRunnerService,
    private normalizer: SemgrepNormalizer,
  ) {}

  async scan(repoPath: string): Promise<ScannerResult> {
    try {
      const { stdout } = await this.commandRunner.run(
        'semgrep',
        ['scan', '--json', '--config', 'auto', repoPath],
        { timeout: 300_000 },
      );
      return this.parseOutput(stdout);
    } catch (error: unknown) {
      return this.handleError(error);
    }
  }

  private parseOutput(stdout: string): ScannerResult {
    const output: SemgrepOutput = JSON.parse(stdout);
    return {
      scanner: this.name,
      findings: this.normalizer.normalize(output.results),
      errors: output.errors.map((e) => e.message),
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
    this.logger.warn(`Semgrep scan failed: ${err.message}`);
    return { scanner: this.name, findings: [], errors: [err.message ?? 'Unknown semgrep error'] };
  }
}
