import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { CreateScanDto } from './dto/create-scan.dto';
import { ScanStatus } from './scan.types';
import { SCAN_QUEUE } from './scan.queue';

@Injectable()
export class ScansService {
  constructor(
    private prisma: PrismaService,
    @InjectQueue(SCAN_QUEUE) private scanQueue: Queue,
  ) {}

  async create(dto: CreateScanDto) {
    const scan = await this.prisma.scan.create({
      data: { repositoryUrl: dto.repositoryUrl },
    });

    await this.scanQueue.add('scan', {
      scanId: scan.id,
      repositoryUrl: scan.repositoryUrl,
    });

    return scan;
  }

  async findOne(id: string) {
    return this.prisma.scan.findUnique({
      where: { id },
    });
  }

  async getFindings(id: string) {
    return this.prisma.finding.findMany({
      where: { scanId: id },
      orderBy: [{ severity: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async updateStatus(id: string, status: ScanStatus, error?: string) {
    return this.prisma.scan.update({
      where: { id },
      data: {
        status,
        error,
        ...(status === ScanStatus.COMPLETED ? { completedAt: new Date() } : {}),
      },
    });
  }
}
