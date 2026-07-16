import { Injectable, Logger } from '@nestjs/common';
import { FindingSource, FindingCategory, Severity, AiVerdict, Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { NormalizedFinding } from './finding.types';
import { AiReview } from '../ai/ai.types';

export interface SavedFinding {
  id: string;
  fingerprint: string;
  category: 'CODE' | 'DEPENDENCY';
  filePath?: string;
  startLine?: number;
}

const FINDING_SELECT = {
  id: true,
  fingerprint: true,
  source: true,
  category: true,
  severity: true,
  ruleId: true,
  title: true,
  description: true,
  cwe: true,
  cve: true,
  filePath: true,
  startLine: true,
  endLine: true,
  codeSnippet: true,
  packageName: true,
  packageVersion: true,
  fixedVersion: true,
  createdAt: true,
  aiReview: {
    select: {
      verdict: true,
      confidence: true,
      explanation: true,
      suggestedFix: true,
    },
  },
} as const;

@Injectable()
export class FindingsService {
  private readonly logger = new Logger(FindingsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async saveFindings(
    scanId: string,
    findings: readonly NormalizedFinding[],
  ): Promise<SavedFinding[]> {
    const result: SavedFinding[] = [];

    for (const finding of findings) {
      if (!finding.fingerprint?.trim()) continue;

      try {
        const row = await this.prisma.finding.upsert({
          where: {
            scanId_fingerprint: {
              scanId,
              fingerprint: finding.fingerprint,
            },
          },
          create: {
            scanId,
            fingerprint: finding.fingerprint,
            source: finding.source as FindingSource,
            category: finding.category as FindingCategory,
            severity: finding.severity as Severity,
            ruleId: finding.ruleId ?? null,
            title: finding.title,
            description: finding.description,
            cwe: finding.cwe ?? null,
            cve: finding.cve ?? null,
            filePath: finding.filePath ?? null,
            startLine: finding.startLine ?? null,
            endLine: finding.endLine ?? null,
            codeSnippet: finding.codeSnippet ?? null,
            packageName: finding.packageName ?? null,
            packageVersion: finding.packageVersion ?? null,
            fixedVersion: finding.fixedVersion ?? null,
            rawPayload: (finding.rawPayload ?? {}) as Prisma.InputJsonValue,
          },
          update: {},
          select: {
            id: true,
            fingerprint: true,
            category: true,
            filePath: true,
            startLine: true,
          },
        });

        result.push({
          id: row.id,
          fingerprint: row.fingerprint,
          category: row.category,
          filePath: row.filePath ?? undefined,
          startLine: row.startLine ?? undefined,
        });
      } catch {
        this.logger.warn('Failed to persist a finding');
      }
    }

    return result;
  }

  async getByScanId(scanId: string) {
    return this.prisma.finding.findMany({
      where: { scanId },
      select: FINDING_SELECT,
      orderBy: { createdAt: 'asc' },
    });
  }

  async upsertAiReview(findingId: string, review: AiReview): Promise<void> {
    if (
      !Number.isFinite(review.confidence) ||
      review.confidence < 0 ||
      review.confidence > 1
    ) {
      throw new Error('Invalid AI review: confidence must be between 0 and 1');
    }

    await this.prisma.aiReview.upsert({
      where: { findingId },
      create: {
        findingId,
        verdict: review.verdict as AiVerdict,
        confidence: review.confidence,
        explanation: review.explanation,
        suggestedFix: review.suggestedFix ?? null,
      },
      update: {
        verdict: review.verdict as AiVerdict,
        confidence: review.confidence,
        explanation: review.explanation,
        suggestedFix: review.suggestedFix ?? null,
      },
    });
  }
}
