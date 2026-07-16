import { Module } from '@nestjs/common';
import { ScansController } from './scans/scans.controller';
import { ScansService } from './scans/scans.service';
import { ScanProcessor } from './scans/scan.processor';
import { ScanQueue } from './scans/scan.queue';
import { ScanEventsService } from './scans/scan-events.service';
import { PrismaService } from './database/prisma.service';
import { RepositoryClonerService } from './repository/repository-cloner.service';
import { SemgrepScanner } from './scanners/semgrep/semgrep.scanner';
import { OsvScanner } from './scanners/osv/osv.scanner';
import { FindingsService } from './findings/findings.service';
import { DeduplicationService } from './findings/deduplication.service';
import { TypeScriptContextCollector } from './context/typescript-context-collector.service';
import { AiReviewService } from './ai/ai-review.service';
import { CommandRunnerService } from './common/command-runner.service';

@Module({
  controllers: [ScansController],
  providers: [
    PrismaService,
    CommandRunnerService,
    RepositoryClonerService,
    SemgrepScanner,
    OsvScanner,
    DeduplicationService,
    FindingsService,
    TypeScriptContextCollector,
    AiReviewService,
    ScanQueue,
    ScanEventsService,
    ScansService,
    ScanProcessor,
  ],
})
export class AppModule {}
