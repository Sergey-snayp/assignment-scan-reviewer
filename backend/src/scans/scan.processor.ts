import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Worker, Job } from 'bullmq';
import {
  ScanStatus as PrismaScanStatus,
  ScanStage as PrismaScanStage,
} from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { RepositoryClonerService } from '../repository/repository-cloner.service';
import { SemgrepScanner } from '../scanners/semgrep/semgrep.scanner';
import { OsvScanner } from '../scanners/osv/osv.scanner';
import { DeduplicationService } from '../findings/deduplication.service';
import { FindingsService, SavedFinding } from '../findings/findings.service';
import { TypeScriptContextCollector } from '../context/typescript-context-collector.service';
import { AiReviewService } from '../ai/ai-review.service';
import { ScanEventsService } from './scan-events.service';
import { QUEUE_NAME, JOB_NAME, ScanJobData } from './scan.queue';
import { ScanStage, FindingSummary } from './scan.types';
import { NormalizedFinding } from '../findings/finding.types';
import { CodeContext } from '../context/context.types';
import { AiReview } from '../ai/ai.types';

const STAGE_PROGRESS: Record<string, number> = {
  CLONING: 5,
  SCANNING: 20,
  DEDUPLICATING: 45,
  COLLECTING_CONTEXT: 60,
  AI_REVIEW: 75,
  COMPLETED: 100,
};

const EMPTY_CONTEXT: CodeContext = { code: '', imports: [], calls: [] };

function toPrismaState(stage: ScanStage): {
  status: PrismaScanStatus;
  currentStage: PrismaScanStage | null;
} {
  switch (stage) {
    case 'QUEUED':
      return { status: 'PENDING', currentStage: null };
    case 'CLONING':
      return { status: 'CLONING', currentStage: 'CLONE' };
    case 'SCANNING':
      return { status: 'SCANNING', currentStage: 'SEMGREP' };
    case 'DEDUPLICATING':
      return { status: 'SCANNING', currentStage: 'DEDUP' };
    case 'COLLECTING_CONTEXT':
      return { status: 'ANALYZING', currentStage: 'CONTEXT' };
    case 'AI_REVIEW':
      return { status: 'ANALYZING', currentStage: 'AI_REVIEW' };
    case 'COMPLETED':
      return { status: 'COMPLETED', currentStage: null };
    case 'FAILED':
      return { status: 'FAILED', currentStage: null };
  }
}

@Injectable()
export class ScanProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ScanProcessor.name);
  private worker!: Worker<ScanJobData>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cloner: RepositoryClonerService,
    private readonly semgrep: SemgrepScanner,
    private readonly osv: OsvScanner,
    private readonly dedup: DeduplicationService,
    private readonly findingsService: FindingsService,
    private readonly contextCollector: TypeScriptContextCollector,
    private readonly aiReviewService: AiReviewService,
    private readonly events: ScanEventsService,
  ) {}

  onModuleInit(): void {
    const host = process.env.REDIS_HOST || 'localhost';
    const port = parseInt(process.env.REDIS_PORT || '6379', 10);
    const password = process.env.REDIS_PASSWORD || undefined;

    if (!host.trim()) throw new Error('Invalid Redis configuration');
    if (!Number.isInteger(port) || port <= 0) throw new Error('Invalid Redis configuration');

    this.worker = new Worker<ScanJobData>(
      QUEUE_NAME,
      (job) => this.processJob(job),
      {
        connection: { host, port, password, maxRetriesPerRequest: null },
        concurrency: 1,
      },
    );

    this.worker.on('error', () => {
      this.logger.warn('Worker error');
    });

    this.worker.on('failed', () => {
      this.logger.warn('Job processing failed');
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close().catch(() => {});
  }

  private async processJob(job: Job<ScanJobData>): Promise<void> {
    if (job.name !== JOB_NAME) {
      throw new Error('Unknown job type');
    }

    const scanId = job.data?.scanId;
    if (!scanId || typeof scanId !== 'string' || !scanId.trim()) {
      throw new Error('Invalid job data');
    }

    let repoPath: string | undefined;

    try {
      const scan = await this.prisma.scan.findUnique({
        where: { id: scanId },
        select: { id: true, repositoryUrl: true },
      });

      if (!scan) {
        throw new Error('Scan record not found');
      }

      await this.prisma.scan.update({
        where: { id: scanId },
        data: { error: null },
      });

      // 2. Clone
      await this.transition(scanId, 'CLONING');
      repoPath = await this.cloner.clone(scanId, scan.repositoryUrl);

      try {
        const sha = await this.cloner.getCommitSha(repoPath);
        await this.prisma.scan.update({
          where: { id: scanId },
          data: { commitSha: sha },
        });
      } catch {
        // SHA collection is non-fatal
      }

      // 3. Run scanners
      await this.transition(scanId, 'SCANNING');

      const [semgrepOutcome, osvOutcome] = await Promise.all([
        this.semgrep.scan({ repositoryPath: repoPath }),
        this.osv.scan({ repositoryPath: repoPath }),
      ]);

      const semgrepFindings = semgrepOutcome.findings;
      const osvFindings = osvOutcome.findings;

      if (osvOutcome.status !== 'OK') {
        this.logger.warn(
          `Dependency scan incomplete (${osvOutcome.status}): ${osvOutcome.detail ?? 'no detail'}`,
        );
      }

      await this.events.publish(scanId, {
        type: 'SCANNERS_COMPLETED',
        codeFindings: semgrepFindings.length,
        dependencyFindings: osvFindings.length,
        dependencyStatus: osvOutcome.status,
        ...(osvOutcome.detail ? { dependencyDetail: osvOutcome.detail } : {}),
      });

      // 4. Deduplicate
      await this.transition(scanId, 'DEDUPLICATING');

      const combined = [...semgrepFindings, ...osvFindings];
      const deduplicated = this.dedup.deduplicate(combined);

      await this.events.publish(scanId, {
        type: 'DEDUPLICATION_COMPLETED',
        before: combined.length,
        after: deduplicated.length,
      });

      // 5. Persist findings
      const saved = await this.findingsService.saveFindings(scanId, deduplicated);

      const normalizedByFingerprint = new Map<string, NormalizedFinding>(
        deduplicated
          .filter((f) => f.fingerprint)
          .map((f) => [f.fingerprint!, f]),
      );

      const codeCount = saved.filter((s) => s.category === 'CODE').length;
      const depCount = saved.filter((s) => s.category === 'DEPENDENCY').length;

      await this.prisma.scan.update({
        where: { id: scanId },
        data: {
          codeFindingsCount: codeCount,
          dependencyFindingsCount: depCount,
          uniqueFindingsCount: saved.length,
        },
      });

      for (const record of saved) {
        if (record.category !== 'DEPENDENCY') continue;
        const normalized = normalizedByFingerprint.get(record.fingerprint);
        if (!normalized) continue;

        await this.events.publish(scanId, {
          type: 'FINDING_READY',
          finding: this.buildSummary(record, normalized, null),
        });
      }

      // 6. Context collection
      await this.transition(scanId, 'COLLECTING_CONTEXT');

      const codeRecords = saved.filter((s) => s.category === 'CODE');
      const contextMap = new Map<string, CodeContext>();

      for (const record of codeRecords) {
        if (record.filePath && record.startLine != null && record.startLine > 0) {
          try {
            contextMap.set(
              record.fingerprint,
              this.contextCollector.collect(repoPath, record.filePath, record.startLine),
            );
          } catch {
            contextMap.set(record.fingerprint, EMPTY_CONTEXT);
          }
        } else {
          contextMap.set(record.fingerprint, EMPTY_CONTEXT);
        }
      }

      // 7. AI review
      await this.transition(scanId, 'AI_REVIEW');

      const aiConfigured = !!(process.env.OPENAI_API_KEY?.trim());
      const aiResults = new Map<string, AiReview>();

      if (!aiConfigured) {
        await this.events.publish(scanId, {
          type: 'AI_REVIEW_SKIPPED',
          reason: 'NOT_CONFIGURED',
        });
      }

      for (let i = 0; i < codeRecords.length; i++) {
        const record = codeRecords[i];

        if (aiConfigured) {
          const normalized = normalizedByFingerprint.get(record.fingerprint);
          const context = contextMap.get(record.fingerprint) ?? EMPTY_CONTEXT;

          if (normalized) {
            try {
              const review = await this.aiReviewService.review(normalized, context);
              if (review) {
                await this.findingsService.upsertAiReview(record.id, review);
                aiResults.set(record.fingerprint, review);
              }
            } catch {
              this.logger.warn('AI review failed for a finding');
            }
          }

          await this.events.publish(scanId, {
            type: 'AI_REVIEW_PROGRESS',
            completed: i + 1,
            total: codeRecords.length,
          });
        }

        // 8. Publish FINDING_READY for CODE finding
        const normalized = normalizedByFingerprint.get(record.fingerprint);
        if (normalized) {
          await this.events.publish(scanId, {
            type: 'FINDING_READY',
            finding: this.buildSummary(
              record,
              normalized,
              aiResults.get(record.fingerprint) ?? null,
            ),
          });
        }
      }

      // 9. Completion
      await this.prisma.scan.update({
        where: { id: scanId },
        data: {
          status: 'COMPLETED',
          currentStage: null,
          progress: 100,
          error: null,
        },
      });

      await this.events.publish(scanId, {
        type: 'STAGE_CHANGED',
        stage: 'COMPLETED',
        progress: 100,
      });

      await this.events.publish(scanId, {
        type: 'SCAN_COMPLETED',
      });
    } catch {
      const maxAttempts = job.opts.attempts ?? 1;
      const isFinalAttempt = job.attemptsMade + 1 >= maxAttempts;

      if (isFinalAttempt) {
        try {
          await this.prisma.scan.update({
            where: { id: scanId },
            data: {
              status: 'FAILED',
              error: 'Scan processing failed',
            },
          });
        } catch {
          // Preserve existing DB state
        }

        try {
          await this.events.publish(scanId, {
            type: 'SCAN_FAILED',
            message: 'Scan processing failed',
          });
        } catch {
          // DB FAILED state preserved
        }
      }

      throw new Error('Scan processing failed');
    } finally {
      if (repoPath) {
        try {
          await this.cloner.cleanup(repoPath);
        } catch {
          this.logger.warn('Repository cleanup failed');
        }
      }
    }
  }

  private async transition(scanId: string, stage: ScanStage): Promise<void> {
    const { status, currentStage } = toPrismaState(stage);
    const progress = STAGE_PROGRESS[stage] ?? 0;

    await this.prisma.scan.update({
      where: { id: scanId },
      data: { status, currentStage, progress },
    });

    await this.events.publish(scanId, {
      type: 'STAGE_CHANGED',
      stage,
      progress,
    });
  }

  private buildSummary(
    record: SavedFinding,
    finding: NormalizedFinding,
    review: AiReview | null,
  ): FindingSummary {
    return {
      id: record.id,
      fingerprint: record.fingerprint,
      source: finding.source,
      category: finding.category,
      severity: finding.severity,
      title: finding.title,
      cwe: finding.cwe,
      cve: finding.cve,
      filePath: finding.filePath,
      startLine: finding.startLine,
      packageName: finding.packageName,
      packageVersion: finding.packageVersion,
      fixedVersion: finding.fixedVersion,
      aiReview: review
        ? {
            verdict: review.verdict,
            confidence: review.confidence,
            explanation: review.explanation,
            suggestedFix: review.suggestedFix,
          }
        : null,
    };
  }
}
