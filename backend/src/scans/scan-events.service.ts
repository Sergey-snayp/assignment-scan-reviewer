import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Observable, Subscriber } from 'rxjs';
import Redis from 'ioredis';
import { ScanEvent, ScanStage } from './scan.types';

interface MessageEvent {
  data: string | object;
}

const MAX_FAILED_MESSAGE_LENGTH = 1000;

const VALID_STAGES = new Set<ScanStage>([
  'QUEUED', 'CLONING', 'SCANNING', 'DEDUPLICATING',
  'COLLECTING_CONTEXT', 'AI_REVIEW', 'COMPLETED', 'FAILED',
]);

@Injectable()
export class ScanEventsService implements OnModuleDestroy {
  private readonly logger = new Logger(ScanEventsService.name);
  private readonly publisher: Redis;
  private readonly subscriber: Redis;
  private readonly channels = new Map<string, Set<Subscriber<MessageEvent>>>();

  constructor() {
    const config = this.buildRedisConfig();
    this.publisher = new Redis(config);
    this.subscriber = new Redis(config);

    this.publisher.on('error', () => {
      this.logger.warn('Redis publisher connection error');
    });

    this.subscriber.on('error', () => {
      this.logger.warn('Redis subscriber connection error');
    });

    this.subscriber.on('message', (channel: string, message: string) => {
      this.handleMessage(channel, message);
    });
  }

  async publish(scanId: string, event: ScanEvent): Promise<void> {
    this.validateScanId(scanId);
    this.validateEvent(event);

    try {
      await this.publisher.publish(`scan:${scanId}`, JSON.stringify(event));
    } catch {
      throw new Error('Failed to publish scan event');
    }
  }

  subscribe(scanId: string): Observable<MessageEvent> {
    this.validateScanId(scanId);
    const channel = `scan:${scanId}`;

    return new Observable<MessageEvent>((observer) => {
      const existing = this.channels.get(channel);
      const observers = existing ?? new Set<Subscriber<MessageEvent>>();

      if (!existing) {
        this.channels.set(channel, observers);
        this.subscriber.subscribe(channel).catch(() => {
          this.logger.warn('Failed to subscribe to scan channel');
        });
      }

      observers.add(observer);

      return () => {
        observers.delete(observer);
        if (observers.size === 0 && this.channels.has(channel)) {
          this.channels.delete(channel);
          this.subscriber.unsubscribe(channel).catch(() => {});
        }
      };
    });
  }

  async onModuleDestroy(): Promise<void> {
    for (const observers of this.channels.values()) {
      for (const observer of [...observers]) {
        observer.complete();
      }
    }
    this.channels.clear();

    await this.subscriber.quit().catch(() => {});
    await this.publisher.quit().catch(() => {});
  }

  private handleMessage(channel: string, message: string): void {
    const observers = this.channels.get(channel);
    if (!observers || observers.size === 0) return;

    let event: unknown;
    try {
      event = JSON.parse(message);
    } catch {
      return;
    }

    if (!event || typeof event !== 'object' || !('type' in event)) return;

    const messageEvent: MessageEvent = { data: event };

    for (const observer of observers) {
      observer.next(messageEvent);
    }

    const type = (event as { type: string }).type;
    if (type === 'SCAN_COMPLETED' || type === 'SCAN_FAILED') {
      this.channels.delete(channel);
      this.subscriber.unsubscribe(channel).catch(() => {});
      for (const observer of [...observers]) {
        observer.complete();
      }
    }
  }

  private validateScanId(scanId: string): void {
    if (!scanId || typeof scanId !== 'string' || !scanId.trim()) {
      throw new Error('Invalid scan ID');
    }
  }

  private validateEvent(event: ScanEvent): void {
    if (!event || typeof event !== 'object' || !('type' in event)) {
      throw new Error('Invalid scan event');
    }

    switch (event.type) {
      case 'STAGE_CHANGED':
        if (!VALID_STAGES.has(event.stage)) {
          throw new Error('Invalid scan event');
        }
        if (!Number.isFinite(event.progress) || event.progress < 0 || event.progress > 100) {
          throw new Error('Invalid scan event');
        }
        break;

      case 'SCANNERS_COMPLETED':
        if (!this.isNonNegativeInt(event.codeFindings) || !this.isNonNegativeInt(event.dependencyFindings)) {
          throw new Error('Invalid scan event');
        }
        if (event.dependencyStatus !== 'OK' && event.dependencyStatus !== 'NO_SOURCES') {
          throw new Error('Invalid scan event');
        }
        break;

      case 'DEDUPLICATION_COMPLETED':
        if (!this.isNonNegativeInt(event.before) || !this.isNonNegativeInt(event.after)) {
          throw new Error('Invalid scan event');
        }
        break;

      case 'AI_REVIEW_PROGRESS':
        if (!this.isNonNegativeInt(event.completed) || !this.isNonNegativeInt(event.total)) {
          throw new Error('Invalid scan event');
        }
        if (event.completed > event.total) {
          throw new Error('Invalid scan event');
        }
        break;

      case 'FINDING_READY':
        if (!event.finding || typeof event.finding !== 'object') {
          throw new Error('Invalid scan event');
        }
        break;

      case 'AI_REVIEW_SKIPPED':
        if (event.reason !== 'NOT_CONFIGURED') {
          throw new Error('Invalid scan event');
        }
        break;

      case 'SCAN_COMPLETED':
        break;

      case 'SCAN_FAILED':
        if (!event.message || typeof event.message !== 'string' || !event.message.trim()) {
          throw new Error('Invalid scan event');
        }
        if (event.message.length > MAX_FAILED_MESSAGE_LENGTH) {
          throw new Error('Invalid scan event');
        }
        break;

      default:
        throw new Error('Invalid scan event');
    }
  }

  private isNonNegativeInt(value: number): boolean {
    return Number.isInteger(value) && value >= 0;
  }

  private buildRedisConfig() {
    const host = process.env.REDIS_HOST || 'localhost';
    const port = parseInt(process.env.REDIS_PORT || '6379', 10);
    const password = process.env.REDIS_PASSWORD || undefined;

    if (!host.trim()) {
      throw new Error('Invalid Redis configuration');
    }

    if (!Number.isInteger(port) || port <= 0) {
      throw new Error('Invalid Redis configuration');
    }

    return { host, port, password, maxRetriesPerRequest: null };
  }
}
