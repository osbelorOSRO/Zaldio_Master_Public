import { PartialType } from '@nestjs/swagger';
import { CreateLegalDeductionRuleDto } from './create-legal-deduction-rule.dto';

export class UpdateLegalDeductionRuleDto extends PartialType(
  CreateLegalDeductionRuleDto,
) {}
