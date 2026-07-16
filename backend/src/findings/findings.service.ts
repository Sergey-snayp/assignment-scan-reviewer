import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { EnrichedFinding } from './finding.types';

@Injectable()
export class FindingsService {
  constructor(private prisma: PrismaService) {}

  async saveAll(scanId: string, findings: EnrichedFinding[]): Promise<void> {
    await this.prisma.finding.createMany({
      data: findings.map((f) => ({
        scanId,
        fingerprint: f.fingerprint,
        source: f.source,
        type: f.type,
        severity: f.severity,
        title: f.title,
        description: f.description,
        filePath: f.filePath,
        startLine: f.startLine,
        endLine: f.endLine,
        snippet: f.snippet,
        ruleId: f.ruleId,
        packageName: f.packageName,
        packageVersion: f.packageVersion,
        fixedVersion: f.fixedVersion,
        cveIds: f.cveIds,
        aiExplanation: f.aiExplanation,
        aiSuggestion: f.aiSuggestion,
        aiSeverity: f.aiSeverity,
        aiConfidence: f.aiConfidence,
        contextSnippet: f.contextSnippet,
      })),
      skipDuplicates: true,
    });
  }

  async findByScanId(scanId: string) {
    return this.prisma.finding.findMany({
      where: { scanId },
      orderBy: [
        { severity: 'asc' },
        { createdAt: 'asc' },
      ],
    });
  }
}
