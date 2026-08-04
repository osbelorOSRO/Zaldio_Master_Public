import { IsInt, Max, Min } from 'class-validator';

export class GenerateCommissionPackageDto {
  @IsInt()
  @Min(2020)
  @Max(2100)
  year!: number;

  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;
}
