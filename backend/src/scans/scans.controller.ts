import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Sse,
  NotFoundException,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { ScansService } from './scans.service';
import { ScanEventsService } from './scan-events.service';
import { CreateScanDto } from './dto/create-scan.dto';

interface MessageEvent {
  data: string | object;
  id?: string;
  type?: string;
  retry?: number;
}

@Controller('scans')
export class ScansController {
  constructor(
    private scansService: ScansService,
    private eventsService: ScanEventsService,
  ) {}

  @Post()
  create(@Body() dto: CreateScanDto) {
    return this.scansService.create(dto);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const scan = await this.scansService.findOne(id);
    if (!scan) throw new NotFoundException();
    return scan;
  }

  @Get(':id/findings')
  findings(@Param('id') id: string) {
    return this.scansService.getFindings(id);
  }

  @Sse(':id/events')
  events(@Param('id') id: string): Observable<MessageEvent> {
    return this.eventsService.subscribe(id);
  }
}
