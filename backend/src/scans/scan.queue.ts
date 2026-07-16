import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';

export const QUEUE_NAME = 'security-scans';
export const JOB_NAME = 'scan-repository';

export interface ScanJobData {
  scanId: string;
}

@Injectable()
export class ScanQueue implements OnModuleDestroy {
  private readonly logger = new Logger(ScanQueue.name);
  private readonly queue: Queue<ScanJobData>;

  constructor() {
    const host = process.env.REDIS_HOST || 'localhost';
    const port = parseInt(process.env.REDIS_PORT || '6379', 10);
    const password = process.env.REDIS_PASSWORD || undefined;

    if (!host.trim()) {
      throw new Error('Invalid Redis configuration');
    }

    if (!Number.isInteger(port) || port <= 0) {
      throw new Error('Invalid Redis configuration');
    }

    this.queue = new Queue<ScanJobData>(QUEUE_NAME, {
      connection: { host, port, password },
    });
  }

  async enqueue(scanId: string): Promise<void> {
    if (!scanId || typeof scanId !== 'string' || !scanId.trim()) {
      throw new Error('Invalid scan ID');
    }

    try {
      await this.queue.add(JOB_NAME, { scanId }, {
        jobId: `scan-${scanId}`,
        attempts: 2,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: { count: 200 },
        removeOnFail: { count: 500 },
      });
    } catch {
      throw new Error('Failed to enqueue scan job');
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close().catch(() => {});
  }
}
