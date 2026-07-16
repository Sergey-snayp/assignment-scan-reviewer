import { Injectable } from '@nestjs/common';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

@Injectable()
export class CommandRunnerService {
  async run(
    command: string,
    args: string[],
    options?: { cwd?: string; timeout?: number },
  ): Promise<{ stdout: string; stderr: string }> {
    return execFileAsync(command, args, {
      cwd: options?.cwd,
      timeout: options?.timeout ?? 300_000,
      maxBuffer: 50 * 1024 * 1024,
    });
  }
}
