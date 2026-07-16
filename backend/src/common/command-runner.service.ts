import { Injectable, Logger } from '@nestjs/common';
import { spawn } from 'node:child_process';

export interface CommandInput {
  command: string;
  args: string[];
  cwd?: string;
  timeoutMs?: number;
}

export interface CommandResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

const DEFAULT_TIMEOUT_MS = 300_000;
const MAX_OUTPUT_BYTES = 50 * 1024 * 1024;

@Injectable()
export class CommandRunnerService {
  private readonly logger = new Logger(CommandRunnerService.name);

  run(input: CommandInput): Promise<CommandResult> {
    return new Promise((resolve, reject) => {
      const { command, args, cwd, timeoutMs = DEFAULT_TIMEOUT_MS } = input;

      this.logger.debug(`Spawning: ${command} [${args.length} args]`);

      const child = spawn(command, args, {
        cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,
      });

      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];
      let stdoutLen = 0;
      let stderrLen = 0;
      let timedOut = false;
      let killed = false;

      child.stdout.on('data', (chunk: Buffer) => {
        if (stdoutLen < MAX_OUTPUT_BYTES) {
          const remaining = MAX_OUTPUT_BYTES - stdoutLen;
          stdoutChunks.push(chunk.length <= remaining ? chunk : chunk.subarray(0, remaining));
        }
        stdoutLen += chunk.length;
      });

      child.stderr.on('data', (chunk: Buffer) => {
        if (stderrLen < MAX_OUTPUT_BYTES) {
          const remaining = MAX_OUTPUT_BYTES - stderrLen;
          stderrChunks.push(chunk.length <= remaining ? chunk : chunk.subarray(0, remaining));
        }
        stderrLen += chunk.length;
      });

      const timer = setTimeout(() => {
        timedOut = true;
        killed = true;
        child.kill('SIGKILL');
      }, timeoutMs);

      child.on('error', (err) => {
        clearTimeout(timer);
        reject(new Error(`Failed to spawn "${command}": ${err.message}`));
      });

      child.on('close', (exitCode) => {
        clearTimeout(timer);
        if (killed && !timedOut) return;

        resolve({
          exitCode,
          stdout: Buffer.concat(stdoutChunks).toString('utf-8'),
          stderr: Buffer.concat(stderrChunks).toString('utf-8'),
          timedOut,
        });
      });
    });
  }
}
