import { IsOptional, IsString } from 'class-validator';

export class StartAgentRunDto {
  @IsOptional()
  @IsString()
  provider?: string;
}
