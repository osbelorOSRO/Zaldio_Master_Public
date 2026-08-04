import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import {
  Controller,
  Get,
  Query,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { TransformInterceptor } from '../core';
import { LeadsPipelineService } from './services/leads-pipeline.service';
import { LeadsFilterDto } from './dto/leads-filter.dto';
import { PipelineFilterDto } from './dto/pipeline-filter.dto';

@ApiTags('meta-inbox-panel')
@ApiBearerAuth()
@UseGuards(PanelJwtAuthGuard)
@UseInterceptors(TransformInterceptor)
@Controller('api/panel')
export class MetaInboxPanelController {
  constructor(private readonly leadsPipeline: LeadsPipelineService) {}

  @Get('leads')
  @ApiOperation({ summary: 'List leads with filters and pagination' })
  @ApiQuery({ name: 'dateFrom', required: false })
  @ApiQuery({ name: 'dateTo', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'mode', required: false })
  @ApiQuery({ name: 'stage', required: false })
  @ApiQuery({
    name: 'flow',
    required: false,
    description: 'Pass "null" for unclassified threads',
  })
  @ApiQuery({ name: 'leadResult', required: false })
  @ApiQuery({ name: 'ageRange', required: false })
  @ApiQuery({ name: 'sex', required: false })
  @ApiQuery({ name: 'lifecycle', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'offset', required: false })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  getLeads(@Query() filters: LeadsFilterDto) {
    return this.leadsPipeline.getLeads(filters);
  }

  @Get('pipeline')
  @ApiOperation({
    summary: 'Pipeline view — threads grouped by stage with filters',
  })
  @ApiQuery({ name: 'dateFrom', required: false })
  @ApiQuery({ name: 'dateTo', required: false })
  @ApiQuery({
    name: 'flow',
    required: false,
    description: 'Pass "null" for unclassified threads',
  })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'mode', required: false })
  @ApiQuery({ name: 'leadResult', required: false })
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  getPipeline(@Query() filters: PipelineFilterDto) {
    return this.leadsPipeline.getPipeline(filters);
  }
}
