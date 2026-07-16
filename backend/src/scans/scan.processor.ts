import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { SCAN_QUEUE } from './scan.queue';
import { ScanStatus, ScanStep, ScanProgress } from './scan.types';
import { ScansService } from './scans.service';
import { ScanEventsService } from './scan-events.service';
import { RepositoryClonerService } from '../repository/repository-cloner.service';
import { SemgrepScanner } from '../scanners/semgrep/semgrep.scanner';
import { OsvScanner } from '../scanners/osv/osv.scanner';
import { DeduplicationService } from '../findings/deduplication.service';
import { FindingsService } from '../findings/findings.service';
import { TypescriptContextCollectorService } from '../context/typescript-context-collector.service';
import { AiReviewService } from '../ai/ai-review.service';
import {
  FindingType,
  EnrichedFinding,
  Severity,
} from '../findings/finding.types';

@Processor(SCAN_QUEUE)
export class ScanProcessor extends WorkerHost {
  private readonly logger = new Logger(ScanProcessor.name);

  constructor(
    private scansService: ScansService,
    private events: ScanEventsService,
    private cloner: RepositoryClonerService,
    private semgrep: SemgrepScanner,
    private osv: OsvScanner,
    private dedup: DeduplicationService,
    private findingsService: FindingsService,
    private contextCollector: TypescriptContextCollectorService,
    private aiReview: AiReviewService,
  ) {
    super();
  }

  async process(
    job: Job<{ scanId: string; repositoryUrl: string }>,
  ): Promise<void> {
    const { scanId, repositoryUrl } = job.data;
    let repoPath: string | undefined;

    try {
      await this.publishProgress(scanId, ScanStatus.CLONING, ScanStep.CLONE);
      repoPath = await this.cloner.clone(repositoryUrl);

      await this.publishProgress(scanId, ScanStatus.SCANNING, ScanStep.SEMGREP);
      const [semgrepResult, osvResult] = await Promise.all([
        this.semgrep.scan(repoPath),
        this.osv.scan(repoPath),
      ]);

      this.logger.log(
        `Scan ${scanId}: semgrep=${semgrepResult.findings.length}, osv=${osvResult.findings.length}`,
      );

      const allFindings = [
        ...semgrepResult.findings,
        ...osvResult.findings,
      ];
      const dedupedFindings = this.dedup.deduplicate(allFindings);

      const codeFindings = dedupedFindings.filter(
        (f) => f.type === FindingType.CODE,
      );
      const depFindings: EnrichedFinding[] = dedupedFindings
        .filter((f) => f.type === FindingType.DEPENDENCY)
        .map((f) => ({ ...f }));

      await this.publishProgress(
        scanId,
        ScanStatus.ANALYZING,
        ScanStep.AI_REVIEW,
        { totalFindings: dedupedFindings.length, analyzedFindings: 0 },
      );

      const enrichedCode: EnrichedFinding[] = [];

      for (let i = 0; i < codeFindings.length; i++) {
        const finding = codeFindings[i];
        const enriched: EnrichedFinding = { ...finding };

        try {
          const context = this.contextCollector.collectContext(
            repoPath,
            finding.filePath!,
            finding.startLine!,
            finding.endLine!,
          );
          if (context) {
            enriched.contextSnippet = context.snippet;
            try {
              const aiResult = await this.aiReview.review(finding, context);
              enriched.aiExplanation = aiResult.explanation;
              enriched.aiSuggestion = aiResult.suggestion;
              enriched.aiSeverity = aiResult.adjustedSeverity as Severity;
              enriched.aiConfidence = aiResult.confidence;
            } catch (err) {
              this.logger.warn(`AI review failed for finding ${i}: ${err}`);
            }
          }
        } catch (err) {
          this.logger.warn(`Context collection failed for finding ${i}: ${err}`);
        }

        enrichedCode.push(enriched);

        await this.publishProgress(
          scanId,
          ScanStatus.ANALYZING,
          ScanStep.AI_REVIEW,
          { totalFindings: dedupedFindings.length, analyzedFindings: i + 1 },
        );
      }

      await this.publishProgress(scanId, ScanStatus.ANALYZING, ScanStep.SAVE, {
        totalFindings: dedupedFindings.length,
        analyzedFindings: codeFindings.length,
      });

      await this.findingsService.saveAll(scanId, [
        ...enrichedCode,
        ...depFindings,
      ]);

      await this.publishProgress(scanId, ScanStatus.COMPLETED, undefined, {
        totalFindings: dedupedFindings.length,
        analyzedFindings: codeFindings.length,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Scan ${scanId} failed: ${message}`);
      await this.publishProgress(
        scanId,
        ScanStatus.FAILED,
        undefined,
        undefined,
        message,
      );
    } finally {
      if (repoPath) {
        await this.cloner.cleanup(repoPath);
      }
    }
  }

  private async publishProgress(
    scanId: string,
    status: ScanStatus,
    step?: ScanStep,
    progress?: ScanProgress,
    error?: string,
  ): Promise<void> {
    await this.scansService.updateStatus(scanId, status, error);
    await this.events.publish({
      scanId,
      status,
      step,
      progress,
      error,
      timestamp: new Date().toISOString(),
    });
  }
}
