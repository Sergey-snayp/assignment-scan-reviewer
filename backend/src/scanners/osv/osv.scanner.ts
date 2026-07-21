import { Injectable, Logger } from '@nestjs/common';
import { writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Scanner } from '../scanner.interface';
import { ScannerInput, ScanOutcome } from '../scanner.types';
import { NormalizedFinding } from '../../findings/finding.types';
import { CommandRunnerService } from '../../common/command-runner.service';
import { normalizeOsvResult } from './osv.normalizer';
import { OsvOutput } from './osv.types';

const OSV_TIMEOUT_MS = 300_000;

@Injectable()
export class OsvScanner implements Scanner {
  readonly name = 'OSV';
  private readonly binary: string;
  private readonly logger = new Logger(OsvScanner.name);

  constructor(private readonly commandRunner: CommandRunnerService) {
    this.binary = process.env.OSV_SCANNER_BINARY || 'osv-scanner';
  }

  async scan(input: ScannerInput): Promise<ScanOutcome> {
    const configPath = join(tmpdir(), `osv-config-${Date.now()}.toml`);

    try {
      await writeFile(configPath, '', 'utf-8');

      const result = await this.commandRunner.run({
        command: this.binary,
        args: [
          'scan', 'source',
          '-r', input.repositoryPath,
          '--format', 'json',
          '--config', configPath,
        ],
        timeoutMs: OSV_TIMEOUT_MS,
      });

      if (result.timedOut) {
        throw new Error('OSV scan timed out');
      }

      // Documented osv-scanner exit codes: 0 = packages found / no vulns,
      // 1 = packages found / vulns found, 127 = general error,
      // 128 = no packages found.
      if (result.exitCode === 128) {
        // Nothing scannable (e.g. no lockfile committed). Reporting this as an
        // empty finding list would claim the dependencies are clean when they
        // were never checked.
        this.logger.warn('OSV found no package sources — dependencies were not checked');
        return {
          status: 'NO_SOURCES',
          findings: [],
          detail: 'No dependency manifest or lockfile found to scan',
        };
      }

      if (result.exitCode !== 0 && result.exitCode !== 1) {
        throw new Error(`OSV scan failed (exit code ${result.exitCode})`);
      }

      const output = this.parseOutput(result.stdout);
      return {
        status: 'OK',
        findings: this.flatten(output, input.repositoryPath),
      };
    } finally {
      await rm(configPath, { force: true }).catch(() => {});
    }
  }

  private parseOutput(stdout: string): OsvOutput {
    let parsed: unknown;
    try {
      parsed = JSON.parse(stdout);
    } catch {
      throw new Error('OSV scanner returned invalid JSON output');
    }

    if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as OsvOutput).results)) {
      throw new Error('OSV scanner output is missing the results array');
    }

    return parsed as OsvOutput;
  }

  private flatten(output: OsvOutput, repositoryPath: string): NormalizedFinding[] {
    const findings: NormalizedFinding[] = [];

    for (const result of output.results) {
      for (const pkg of result.packages ?? []) {
        for (const vuln of pkg.vulnerabilities ?? []) {
          try {
            findings.push(normalizeOsvResult(result, pkg, vuln, repositoryPath));
          } catch {
            this.logger.debug('Skipping malformed vulnerability entry');
          }
        }
      }
    }

    return findings;
  }
}
