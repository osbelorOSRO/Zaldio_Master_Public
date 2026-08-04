import { Controller, Get, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { TransformInterceptor } from '../core';
import { SimplificaPanelControlService } from './services/panel-control.service';

@Controller('api/panel/simplifica-control')
@ApiBearerAuth()
@UseGuards(PanelJwtAuthGuard)
@UseInterceptors(TransformInterceptor)
export class SimplificaPanelController {
  constructor(private readonly panelControl: SimplificaPanelControlService) {}

  @Get()
  getSimplificaControl() {
    return this.panelControl.getSimplificaControl();
  }
}
