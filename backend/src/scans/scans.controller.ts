import { Controller, Post, Get, Param, Body, Sse } from '@nestjs/common';
import { Observable } from 'rxjs';
import { ScansService } from './scans.service';
import { CreateScanDto } from './dto/create-scan.dto';

interface MessageEvent {
  data: string | object;
}

@Controller('scans')
export class ScansController {
  constructor(private readonly scansService: ScansService) {}

  @Post()
  create(@Body() dto: CreateScanDto) {
    return this.scansService.create(dto.repositoryUrl);
  }

  @Get(':scanId')
  getById(@Param('scanId') scanId: string) {
    return this.scansService.getById(scanId);
  }

  @Sse(':scanId/events')
  events(@Param('scanId') scanId: string): Observable<MessageEvent> {
    return this.scansService.subscribe(scanId);
  }
}
