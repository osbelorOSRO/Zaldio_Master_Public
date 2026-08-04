import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { RequirePermissionGuard } from '../accesos/guards';
import { TransformInterceptor } from '../core';
import { ApplyLegalDeductionsDto } from './dto/apply-legal-deductions.dto';
import { ApplyVacationBonusDto } from './dto/apply-vacation-bonus.dto';
import { CreateVacationPeriodDto } from './dto/create-vacation-period.dto';
import { CreateCommissionPointTierDto } from './dto/create-commission-point-tier.dto';
import { CreateLegalDeductionRuleDto } from './dto/create-legal-deduction-rule.dto';
import { GenerateCommissionPackageDto } from './dto/generate-commission-package.dto';
import { GeneratePayrollRunDto } from './dto/generate-payroll-run.dto';
import { ImportHolidaysCsvDto } from './dto/import-holidays-csv.dto';
import { UpdateCommissionPointTierDto } from './dto/update-commission-point-tier.dto';
import { UpdateCommissionPackageQualityBonusDto } from './dto/update-commission-package-quality-bonus.dto';
import { UpdateLegalDeductionRuleDto } from './dto/update-legal-deduction-rule.dto';
import { UpdatePayrollComponentDto } from './dto/update-payroll-component.dto';
import { CreateSalaryHistoryEntryDto } from './dto/create-salary-history-entry.dto';
import { CreatePrevisionesHistoryEntryDto } from './dto/create-previsiones-history-entry.dto';
import { CreateVacationLegalPeriodDto } from './dto/create-vacation-legal-period.dto';
import { CreateVacationRequestDto } from './dto/create-vacation-request.dto';
import { UpsertEmployeeProfileDto } from './dto/upsert-employee-profile.dto';
import { RemunerationsService } from './remunerations.service';

@ApiTags('Remuneraciones')
@ApiBearerAuth('panel-jwt')
@Controller('api/panel/remunerations')
@UseGuards(PanelJwtAuthGuard, RequirePermissionGuard)
@RequirePermission('administracion')
@UseInterceptors(TransformInterceptor)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }),
)
export class RemunerationsController {
  constructor(private readonly service: RemunerationsService) {}

  @Get('employees')
  @ApiOperation({ summary: 'Listar perfiles laborales remunerables' })
  @ApiResponse({ status: 200, description: 'Lista de colaboradores' })
  listEmployeeProfiles() {
    return this.service.listEmployeeProfiles();
  }

  @Put('employees/:userId')
  @ApiOperation({ summary: 'Crear o actualizar perfil laboral de un usuario' })
  @ApiParam({ name: 'userId', type: Number })
  @ApiResponse({ status: 200, description: 'Perfil laboral guardado' })
  upsertEmployeeProfile(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: UpsertEmployeeProfileDto,
  ) {
    return this.service.upsertEmployeeProfile({ ...dto, user_id: userId });
  }

  @Delete('employees/:userId')
  @ApiOperation({ summary: 'Eliminar perfil laboral de un usuario' })
  @ApiParam({ name: 'userId', type: Number })
  @ApiResponse({ status: 200, description: 'Perfil laboral eliminado' })
  deleteEmployeeProfile(@Param('userId', ParseIntPipe) userId: number) {
    return this.service.deleteEmployeeProfile(userId);
  }

  @Get('employees/:userId/salary-history')
  @ApiOperation({ summary: 'Historial salarial de un colaborador' })
  @ApiParam({ name: 'userId', type: Number })
  getSalaryHistory(@Param('userId', ParseIntPipe) userId: number) {
    return this.service.getSalaryHistory(userId);
  }

  @Post('employees/:userId/salary-history')
  @ApiOperation({ summary: 'Agregar entrada al historial salarial' })
  @ApiParam({ name: 'userId', type: Number })
  addSalaryHistoryEntry(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: CreateSalaryHistoryEntryDto,
  ) {
    return this.service.addSalaryHistoryEntry(userId, dto);
  }

  @Delete('employees/salary-history/:id')
  @ApiOperation({ summary: 'Eliminar entrada del historial salarial' })
  @ApiParam({ name: 'id', type: Number })
  deleteSalaryHistoryEntry(@Param('id', ParseIntPipe) id: number) {
    return this.service.deleteSalaryHistoryEntry(id);
  }

  @Get('employees/:userId/previsiones-history')
  @ApiOperation({ summary: 'Historial de previsiones de un colaborador' })
  @ApiParam({ name: 'userId', type: Number })
  getPrevisionesHistory(@Param('userId', ParseIntPipe) userId: number) {
    return this.service.getPrevisionesHistory(userId);
  }

  @Post('employees/:userId/previsiones-history')
  @ApiOperation({ summary: 'Agregar entrada al historial de previsiones' })
  @ApiParam({ name: 'userId', type: Number })
  addPrevisionesHistoryEntry(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: CreatePrevisionesHistoryEntryDto,
  ) {
    return this.service.addPrevisionesHistoryEntry(userId, dto);
  }

  @Delete('employees/previsiones-history/:id')
  @ApiOperation({ summary: 'Eliminar entrada del historial de previsiones' })
  @ApiParam({ name: 'id', type: Number })
  deletePrevisionesHistoryEntry(@Param('id', ParseIntPipe) id: number) {
    return this.service.deletePrevisionesHistoryEntry(id);
  }

  @Get('employees/:userId/vacation-periods')
  @ApiOperation({ summary: 'Períodos legales de vacaciones de un colaborador' })
  @ApiParam({ name: 'userId', type: Number })
  getVacationLegalPeriods(@Param('userId', ParseIntPipe) userId: number) {
    return this.service.getVacationLegalPeriods(userId);
  }

  @Post('employees/:userId/vacation-periods')
  @ApiOperation({ summary: 'Crear período legal de vacaciones' })
  @ApiParam({ name: 'userId', type: Number })
  createVacationLegalPeriod(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: CreateVacationLegalPeriodDto,
  ) {
    return this.service.createVacationLegalPeriod(userId, dto);
  }

  @Delete('employees/vacation-periods/:id')
  @ApiOperation({
    summary: 'Eliminar período legal de vacaciones (sin solicitudes activas)',
  })
  @ApiParam({ name: 'id', type: Number })
  deleteVacationLegalPeriod(@Param('id', ParseIntPipe) id: number) {
    return this.service.deleteVacationLegalPeriod(id);
  }

  @Post('employees/:userId/vacation-requests')
  @ApiOperation({
    summary: 'Registrar solicitud de vacaciones con validación de días',
  })
  @ApiParam({ name: 'userId', type: Number })
  createVacationRequest(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: CreateVacationRequestDto,
  ) {
    return this.service.createVacationRequest(userId, dto);
  }

  @Post('employees/vacation-requests/:id/annul')
  @ApiOperation({ summary: 'Anular solicitud de vacaciones' })
  @ApiParam({ name: 'id', type: Number })
  annulVacationRequest(@Param('id', ParseIntPipe) id: number) {
    return this.service.annulVacationRequest(id);
  }

  @Get('legal-deduction-rules')
  @ApiOperation({ summary: 'Listar reglas de descuentos legales' })
  @ApiResponse({ status: 200, description: 'Lista de reglas legales' })
  listLegalDeductionRules() {
    return this.service.listLegalDeductionRules();
  }

  @Post('legal-deduction-rules')
  @ApiOperation({ summary: 'Crear regla de descuento legal' })
  @ApiResponse({ status: 201, description: 'Regla legal creada' })
  createLegalDeductionRule(@Body() dto: CreateLegalDeductionRuleDto) {
    return this.service.createLegalDeductionRule(dto);
  }

  @Patch('legal-deduction-rules/:id')
  @ApiOperation({ summary: 'Actualizar regla de descuento legal' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 200, description: 'Regla legal actualizada' })
  updateLegalDeductionRule(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLegalDeductionRuleDto,
  ) {
    return this.service.updateLegalDeductionRule(id, dto);
  }

  @Delete('legal-deduction-rules/:id')
  @ApiOperation({ summary: 'Eliminar regla de descuento legal' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 200, description: 'Regla legal eliminada' })
  deleteLegalDeductionRule(@Param('id', ParseIntPipe) id: number) {
    return this.service.deleteLegalDeductionRule(id);
  }

  @Get('point-tiers')
  @ApiOperation({ summary: 'Listar tramos de bono movil por puntos' })
  @ApiResponse({ status: 200, description: 'Lista de tramos de puntos' })
  listPointTiers() {
    return this.service.listPointTiers();
  }

  @Post('point-tiers')
  @ApiOperation({ summary: 'Crear tramo de bono movil por puntos' })
  @ApiResponse({ status: 201, description: 'Tramo creado' })
  createPointTier(@Body() dto: CreateCommissionPointTierDto) {
    return this.service.createPointTier(dto);
  }

  @Patch('point-tiers/:id')
  @ApiOperation({ summary: 'Actualizar tramo de bono movil por puntos' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 200, description: 'Tramo actualizado' })
  updatePointTier(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCommissionPointTierDto,
  ) {
    return this.service.updatePointTier(id, dto);
  }

  @Delete('point-tiers/:id')
  @ApiOperation({ summary: 'Eliminar tramo de bono movil por puntos' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 200, description: 'Tramo eliminado' })
  deletePointTier(@Param('id', ParseIntPipe) id: number) {
    return this.service.deletePointTier(id);
  }

  @Get('commercial-preview')
  @ApiOperation({ summary: 'Previsualizar cálculo comercial mensual' })
  @ApiResponse({
    status: 200,
    description: 'Preview comercial por colaborador',
  })
  previewCommercialPeriod(
    @Query('year', ParseIntPipe) year: number,
    @Query('month', ParseIntPipe) month: number,
  ) {
    return this.service.previewCommercialPeriod(year, month);
  }

  @Get('commission-packages')
  @ApiOperation({ summary: 'Listar paquetes comisionables generados' })
  @ApiResponse({ status: 200, description: 'Lista de paquetes' })
  listCommissionPackages() {
    return this.service.listCommissionPackages();
  }

  @Post('commission-packages/generate')
  @ApiOperation({
    summary: 'Generar paquete comisionable con desfase de pago',
  })
  @ApiResponse({ status: 201, description: 'Paquete generado' })
  generateCommissionPackage(@Body() dto: GenerateCommissionPackageDto) {
    return this.service.generateCommissionPackage(dto.year, dto.month);
  }

  @Post('commission-packages/:id/approve')
  @ApiOperation({ summary: 'Aprobar paquete comisionable calculado' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 201, description: 'Paquete aprobado' })
  approveCommissionPackage(@Param('id', ParseIntPipe) id: number) {
    return this.service.approveCommissionPackage(id);
  }

  @Patch('commission-packages/:id/employees/:employeeProfileId/quality-bonus')
  @ApiOperation({
    summary: 'Actualizar bono de calidad dentro del paquete comisionable',
  })
  @ApiParam({ name: 'id', type: Number })
  @ApiParam({ name: 'employeeProfileId', type: Number })
  @ApiResponse({ status: 200, description: 'Paquete recalculado' })
  updateCommissionPackageQualityBonus(
    @Param('id', ParseIntPipe) id: number,
    @Param('employeeProfileId', ParseIntPipe) employeeProfileId: number,
    @Body() dto: UpdateCommissionPackageQualityBonusDto,
  ) {
    return this.service.updateCommissionPackageQualityBonus({
      packageId: id,
      employeeProfileId,
      amount: dto.amount,
    });
  }

  @Post('commission-packages/:id/annul')
  @ApiOperation({ summary: 'Anular paquete comisionable no liquidado' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 201, description: 'Paquete anulado' })
  annulCommissionPackage(@Param('id', ParseIntPipe) id: number) {
    return this.service.annulCommissionPackage(id);
  }

  @Get('holidays')
  @ApiOperation({ summary: 'Listar feriados cargados por año' })
  @ApiResponse({ status: 200, description: 'Calendario de feriados' })
  listHolidays(@Query('year', ParseIntPipe) year: number) {
    return this.service.listHolidays(year);
  }

  @Get('calendar-summary')
  @ApiOperation({ summary: 'Resumen mensual de calendario remuneracional' })
  @ApiResponse({
    status: 200,
    description: 'Días laborales y no laborales pagables del mes',
  })
  getMonthlyCalendarSummary(
    @Query('year', ParseIntPipe) year: number,
    @Query('month', ParseIntPipe) month: number,
  ) {
    return this.service.getMonthlyCalendarSummary(year, month);
  }

  @Get('weekly-rest-preview')
  @ApiOperation({ summary: 'Previsualizar semana corrida de un paquete' })
  @ApiResponse({
    status: 200,
    description: 'Semana corrida calculada desde snapshot comercial',
  })
  previewWeeklyRest(@Query('packageId', ParseIntPipe) packageId: number) {
    return this.service.previewWeeklyRest(packageId);
  }

  @Get('payroll-preview')
  @ApiOperation({
    summary: 'Previsualizar componentes de remuneración mensual',
  })
  @ApiResponse({
    status: 200,
    description: 'Preview mensual de remuneración por colaborador',
  })
  previewMonthlyPayroll(
    @Query('year', ParseIntPipe) year: number,
    @Query('month', ParseIntPipe) month: number,
  ) {
    return this.service.previewMonthlyPayroll(year, month);
  }

  @Get('payroll-runs')
  @ApiOperation({ summary: 'Listar liquidaciones mensuales generadas' })
  @ApiResponse({ status: 200, description: 'Lista de corridas de liquidación' })
  listPayrollRuns() {
    return this.service.listPayrollRuns();
  }

  @Post('payroll-runs/generate')
  @ApiOperation({
    summary: 'Generar borrador de liquidación mensual desde el preview',
  })
  @ApiResponse({ status: 201, description: 'Borrador de liquidación generado' })
  generatePayrollRun(@Body() dto: GeneratePayrollRunDto) {
    return this.service.generatePayrollRun(dto.year, dto.month);
  }

  @Patch('payroll-components/:id')
  @ApiOperation({ summary: 'Actualizar componente editable de liquidación' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 200, description: 'Liquidación recalculada' })
  updatePayrollComponent(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePayrollComponentDto,
  ) {
    return this.service.updatePayrollComponent(id, dto.amount);
  }

  @Post('payroll-runs/:id/approve')
  @ApiOperation({ summary: 'Aprobar borrador de liquidación mensual' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 201, description: 'Liquidación aprobada' })
  approvePayrollRun(@Param('id', ParseIntPipe) id: number) {
    return this.service.approvePayrollRun(id);
  }

  @Post('payroll-runs/:id/annul')
  @ApiOperation({ summary: 'Anular liquidación mensual no pagada' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 201, description: 'Liquidación anulada' })
  annulPayrollRun(@Param('id', ParseIntPipe) id: number) {
    return this.service.annulPayrollRun(id);
  }

  @Get('vacations')
  @ApiOperation({ summary: 'Listar periodos de vacaciones' })
  @ApiResponse({ status: 200, description: 'Lista de vacaciones' })
  listVacationPeriods(
    @Query('year', ParseIntPipe) year: number,
    @Query('month', ParseIntPipe) month: number,
  ) {
    return this.service.listVacationPeriods(year, month);
  }

  @Post('vacations')
  @ApiOperation({ summary: 'Registrar periodo de vacaciones' })
  @ApiResponse({ status: 201, description: 'Periodo de vacaciones creado' })
  createVacationPeriod(@Body() dto: CreateVacationPeriodDto) {
    return this.service.createVacationPeriod(dto);
  }

  @Post('vacations/:id/annul')
  @ApiOperation({ summary: 'Anular periodo de vacaciones' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 201, description: 'Periodo de vacaciones anulado' })
  annulVacationPeriod(@Param('id', ParseIntPipe) id: number) {
    return this.service.annulVacationPeriod(id);
  }

  @Post('payroll-runs/:id/apply-vacation-bonus')
  @ApiOperation({ summary: 'Calcular/aplicar bono vacaciones en liquidación' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 201, description: 'Liquidación recalculada' })
  applyVacationBonus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApplyVacationBonusDto,
  ) {
    return this.service.applyVacationBonus(id, dto);
  }

  @Post('payroll-runs/:id/apply-legal-deductions')
  @ApiOperation({ summary: 'Calcular/aplicar descuentos legales' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 201, description: 'Liquidación recalculada' })
  applyLegalDeductions(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApplyLegalDeductionsDto,
  ) {
    return this.service.applyLegalDeductions(id, dto);
  }

  @Post('holidays/import-csv')
  @ApiOperation({
    summary: 'Reemplazar calendario anual de feriados desde CSV',
  })
  @ApiResponse({ status: 201, description: 'Calendario anual importado' })
  importHolidaysCsv(@Body() dto: ImportHolidaysCsvDto) {
    return this.service.importHolidaysCsv(dto);
  }
}
