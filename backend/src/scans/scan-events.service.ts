import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Observable } from 'rxjs';
import Redis from 'ioredis';
import { ScanEvent } from './scan.types';

interface MessageEvent {
  data: string | object;
  id?: string;
  type?: string;
  retry?: number;
}

@Injectable()
export class ScanEventsService implements OnModuleDestroy {
  private publisher: Redis;

  constructor() {
    this.publisher = this.createRedis();
  }

  async publish(event: ScanEvent): Promise<void> {
    await this.publisher.publish(
      `scan:${event.scanId}`,
      JSON.stringify(event),
    );
  }

  subscribe(scanId: string): Observable<MessageEvent> {
    return new Observable((subscriber) => {
      const sub = this.createRedis();

      sub.subscribe(`scan:${scanId}`).catch((err) => {
        subscriber.error(err);
      });

      sub.on('message', (_channel, message) => {
        const event: ScanEvent = JSON.parse(message);
        subscriber.next({ data: event });
      });

      return () => {
        sub.unsubscribe().catch(() => {});
        sub.quit().catch(() => {});
      };
    });
  }

  async onModuleDestroy() {
    await this.publisher.quit();
  }

  private createRedis(): Redis {
    return new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
    });
  }
}
