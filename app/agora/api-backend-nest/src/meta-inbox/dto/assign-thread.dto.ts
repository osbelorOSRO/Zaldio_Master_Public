import { IsInt, Min } from 'class-validator';

export class AssignThreadDto {
  @IsInt()
  @Min(1)
  userId!: number;
}
