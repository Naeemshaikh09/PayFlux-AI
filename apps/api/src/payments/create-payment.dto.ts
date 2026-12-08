import { IsIn, IsString, Matches, MaxLength } from 'class-validator';

export class CreatePaymentDto {
  @IsString()
  @Matches(/^\d+$/)
  amount_minor!: string;

  @IsIn(['INR'])
  currency!: string;

  @IsIn(['SIM_UPI'])
  @MaxLength(32)
  method!: string;
}
