import { IsNotEmpty, IsString, Matches } from 'class-validator';

const GITHUB_URL_RE = /^https:\/\/github\.com\/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+?(?:\.git)?$/;

export class CreateScanDto {
  @Matches(GITHUB_URL_RE, {
    message: 'repositoryUrl must be a valid GitHub HTTPS repository URL',
  })
  @IsString()
  @IsNotEmpty()
  repositoryUrl!: string;
}
