import {
  Injectable,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { Observable, defer, from, switchMap } from 'rxjs';
import {
  ScanStatus as PrismaScanStatus,
  ScanStage as PrismaScanStage,
} from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { ScanQueue } from './scan.queue';
import { ScanEventsService } from './scan-events.service';
import { FindingsService } from '../findings/findings.service';
import { ScanStatus, ScanStage } from './scan.types';

interface MessageEvent {
  data: string | object;
}

@Injectable()
export class ScansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scanQueue: ScanQueue,
    private readonly events: ScanEventsService,
    private readonly findings: FindingsService,
  ) {}

  async create(
    repositoryUrl: string,
  ): Promise<{ id: string; status: 'QUEUED' }> {
    if (!repositoryUrl || typeof repositoryUrl !== 'string' || !repositoryUrl.trim()) {
      throw new BadRequestException('Invalid repository URL');
    }

    const scan = await this.prisma.scan.create({
      data: { repositoryUrl },
      select: { id: true },
    });

    try {
      await this.scanQueue.enqueue(scan.id);
    } catch {
      await this.prisma.scan
        .update({
          where: { id: scan.id },
          data: {
            status: 'FAILED',
            error: 'Scan could not be started',
          },
        })
        .catch(() => {});

      throw new InternalServerErrorException('Failed to start scan');
    }

    return { id: scan.id, status: 'QUEUED' };
  }

  async getById(scanId: string) {
    if (!scanId || typeof scanId !== 'string' || !scanId.trim()) {
      throw new NotFoundException('Scan not found');
    }

    const scan = await this.prisma.scan.findUnique({
      where: { id: scanId },
      select: {
        id: true,
        repositoryUrl: true,
        status: true,
        currentStage: true,
        progress: true,
        codeFindingsCount: true,
        dependencyFindingsCount: true,
        uniqueFindingsCount: true,
        error: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!scan) {
      throw new NotFoundException('Scan not found');
    }

    const findings = await this.findings.getByScanId(scanId);

    return {
      id: scan.id,
      repositoryUrl: scan.repositoryUrl,
      status: mapStatus(scan.status),
      stage: mapStage(scan.status, scan.currentStage),
      progress: scan.progress,
      codeFindings: scan.codeFindingsCount,
      dependencyFindings: scan.dependencyFindingsCount,
      totalFindings: scan.uniqueFindingsCount,
      createdAt: scan.createdAt,
      updatedAt: scan.updatedAt,
      errorMessage: scan.error,
      findings,
    };
  }

  subscribe(scanId: string): Observable<MessageEvent> {
    if (!scanId || typeof scanId !== 'string' || !scanId.trim()) {
      throw new NotFoundException('Scan not found');
    }

    return defer(() =>
      from(
        this.prisma.scan.findUnique({
          where: { id: scanId },
          select: { id: true },
        }),
      ).pipe(
        switchMap((scan) => {
          if (!scan) {
            throw new NotFoundException('Scan not found');
          }

          return this.events.subscribe(scanId);
        }),
      ),
    );
  }
}

function mapStatus(prismaStatus: PrismaScanStatus): ScanStatus {
  switch (prismaStatus) {
    case 'PENDING':
      return 'QUEUED';
    case 'CLONING':
    case 'SCANNING':
    case 'ANALYZING':
      return 'RUNNING';
    case 'COMPLETED':
      return 'COMPLETED';
    case 'FAILED':
      return 'FAILED';
  }
}

function mapStage(
  prismaStatus: PrismaScanStatus,
  prismaStage: PrismaScanStage | null,
): ScanStage {
  if (prismaStatus === 'PENDING') return 'QUEUED';
  if (prismaStatus === 'COMPLETED') return 'COMPLETED';
  if (prismaStatus === 'FAILED') return 'FAILED';
  if (!prismaStage) return 'QUEUED';

  switch (prismaStage) {
    case 'CLONE':
      return 'CLONING';
    case 'SEMGREP':
    case 'OSV':
      return 'SCANNING';
    case 'DEDUP':
      return 'DEDUPLICATING';
    case 'CONTEXT':
      return 'COLLECTING_CONTEXT';
    case 'AI_REVIEW':
      return 'AI_REVIEW';
    case 'SAVE':
      return 'AI_REVIEW';
  }
}
