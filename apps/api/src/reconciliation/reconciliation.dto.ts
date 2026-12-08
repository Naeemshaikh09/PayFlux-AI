import { IsDateString, IsNotEmpty, IsString } from 'class-validator';

export class StartReconciliationDto {
  @IsString()
  @IsNotEmpty()
  provider!: string;

  @IsDateString()
  period_start!: string;

  @IsDateString()
  period_end!: string;
}
