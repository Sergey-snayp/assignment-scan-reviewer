import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SCAN_QUEUE } from './scans/scan.queue';
import { ScansController } from './scans/scans.controller';
import { ScansService } from './scans/scans.service';
import { ScanProcessor } from './scans/scan.processor';
import { ScanEventsService } from './scans/scan-events.service';
import { PrismaService } from './database/prisma.service';
import { RepositoryClonerService } from './repository/repository-cloner.service';
import { SemgrepScanner } from './scanners/semgrep/semgrep.scanner';
import { SemgrepNormalizer } from './scanners/semgrep/semgrep.normalizer';
import { OsvScanner } from './scanners/osv/osv.scanner';
import { OsvNormalizer } from './scanners/osv/osv.normalizer';
import { FindingsService } from './findings/findings.service';
import { DeduplicationService } from './findings/deduplication.service';
import { TypescriptContextCollectorService } from './context/typescript-context-collector.service';
import { AiReviewService } from './ai/ai-review.service';
import { CommandRunnerService } from './common/command-runner.service';

@Module({
  imports: [
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
      },
    }),
    BullModule.registerQueue({ name: SCAN_QUEUE }),
  ],
  controllers: [ScansController],
  providers: [
    PrismaService,
    ScansService,
    ScanProcessor,
    ScanEventsService,
    RepositoryClonerService,
    SemgrepScanner,
    SemgrepNormalizer,
    OsvScanner,
    OsvNormalizer,
    FindingsService,
    DeduplicationService,
    TypescriptContextCollectorService,
    AiReviewService,
    CommandRunnerService,
  ],
})
export class AppModule {}
