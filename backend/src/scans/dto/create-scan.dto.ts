import { IsNotEmpty, IsUrl } from 'class-validator';

export class CreateScanDto {
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  @IsNotEmpty()
  repositoryUrl!: string;
}
