import { IsArray, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateProposalDto {
  @IsString()
  provider!: string;

  @IsNumber()
  @Min(0)
  @Max(1)
  weight!: number;

  @IsString()
  reason!: string;

  @IsArray()
  @IsString({ each: true })
  evidence_ids!: string[];

  @IsOptional()
  @IsString()
  incident_id?: string;
}
