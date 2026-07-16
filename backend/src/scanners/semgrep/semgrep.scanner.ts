import { Injectable, Logger } from '@nestjs/common';
import { Scanner } from '../scanner.interface';
import { ScannerInput } from '../scanner.types';
import { NormalizedFinding } from '../../findings/finding.types';
import { CommandRunnerService } from '../../common/command-runner.service';
import { normalizeSemgrepResult } from './semgrep.normalizer';
import { SemgrepOutput } from './semgrep.types';

const SEMGREP_TIMEOUT_MS = 300_000;

@Injectable()
export class SemgrepScanner implements Scanner {
  readonly name = 'SEMGREP';
  private readonly binary: string;
  private readonly logger = new Logger(SemgrepScanner.name);

  constructor(private readonly commandRunner: CommandRunnerService) {
    this.binary = process.env.SEMGREP_BINARY || 'semgrep';
  }

  async scan(input: ScannerInput): Promise<NormalizedFinding[]> {
    const result = await this.commandRunner.run({
      command: this.binary,
      args: [
        'scan',
        '--config=p/security-audit',
        '--json',
        '--metrics=off',
        '--error',
        input.repositoryPath,
      ],
      timeoutMs: SEMGREP_TIMEOUT_MS,
    });

    if (result.timedOut) {
      throw new Error('Semgrep scan timed out');
    }

    if (result.exitCode !== 0 && result.exitCode !== 1) {
      throw new Error(`Semgrep scan failed (exit code ${result.exitCode})`);
    }

    const output = this.parseOutput(result.stdout);
    return output.results.map((r) => normalizeSemgrepResult(r, input.repositoryPath));
  }

  private parseOutput(stdout: string): SemgrepOutput {
    let parsed: unknown;
    try {
      parsed = JSON.parse(stdout);
    } catch {
      throw new Error('Semgrep returned invalid JSON output');
    }

    if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as SemgrepOutput).results)) {
      throw new Error('Semgrep output is missing the results array');
    }

    return parsed as SemgrepOutput;
  }
}
