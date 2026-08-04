import { IsInt, Min } from 'class-validator';

export class UpdatePayrollComponentDto {
  @IsInt()
  @Min(0)
  amount!: number;
}
