import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Request as Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { MasterPanelJwtAuthGuard } from './master-panel-jwt-auth.guard';
import { RequirePermissionGuard } from '../accesos/guards';
import { RequirePermission } from '../accesos/decorators/permission.decorator';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { CreateTenantSessionDto } from './dto/create-tenant-session.dto';
import { RegisterExternalTenantDto } from './dto/register-external-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { UpdateTenantPhonesDto } from './dto/update-tenant-phones.dto';
import { MasterTenantsService } from './master-tenants.service';
import { MasterTenantUsersService } from './master-tenant-users.service';
import {
  PreregistrarUsuarioDto,
  ActualizarUsuarioDto,
} from '../accesos/users/dto';

@ApiTags('master-tenants')
@ApiBearerAuth('panel-jwt')
@UseGuards(MasterPanelJwtAuthGuard, RequirePermissionGuard)
@Controller('api/master/tenants')
export class MasterTenantsController {
  constructor(
    private readonly tenantsService: MasterTenantsService,
    private readonly tenantUsers: MasterTenantUsersService,
  ) {}

  @Get()
  @RequirePermission('editar_configuracion')
  list() {
    return this.tenantsService.list();
  }

  @Get(':id')
  @RequirePermission('editar_configuracion')
  getById(@Param('id') id: string) {
    return this.tenantsService.getById(id);
  }

  @Post()
  @RequirePermission('editar_configuracion')
  create(@Body() dto: CreateTenantDto, @Req() req: Request) {
    return this.tenantsService.create(dto, req.userPayload?.id ?? null);
  }

  @Post('external-db')
  @RequirePermission('editar_configuracion')
  registerExternal(
    @Body() dto: RegisterExternalTenantDto,
    @Req() req: Request,
  ) {
    return this.tenantsService.registerExternal(
      dto,
      req.userPayload?.id ?? null,
    );
  }

  @Patch(':id')
  @RequirePermission('editar_configuracion')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTenantDto,
    @Req() req: Request,
  ) {
    return this.tenantsService.update(id, dto, req.userPayload?.id ?? null);
  }

  @Get(':id/status')
  @RequirePermission('editar_configuracion')
  status(@Param('id') id: string) {
    return this.tenantsService.getStatus(id);
  }

  @Get(':id/phones')
  @RequirePermission('editar_configuracion')
  phones(@Param('id') id: string) {
    return this.tenantsService.getPhones(id);
  }

  // ── Sesiones de bot (WhatsApp) ───────────────────────────────────────────
  // control_bot: generar/operar sesiones. vista_bot: solo ver estado.

  @Post(':id/sessions')
  @RequirePermission('control_bot')
  createSession(
    @Param('id') id: string,
    @Body() dto: CreateTenantSessionDto,
    @Req() req: Request,
  ) {
    return this.tenantsService.createSession(
      id,
      dto,
      req.userPayload?.id ?? null,
    );
  }

  @Get(':id/sessions')
  @RequirePermission('vista_bot', 'control_bot')
  sessions(@Param('id') id: string) {
    return this.tenantsService.getSessions(id);
  }

  @Post(':id/sessions/:sessionId/start')
  @RequirePermission('control_bot')
  startSession(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
  ) {
    return this.tenantsService.runSessionCommand(
      id,
      sessionId,
      'start',
      req.userPayload?.id ?? null,
    );
  }

  @Post(':id/sessions/:sessionId/restart')
  @RequirePermission('control_bot')
  restartSession(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
  ) {
    return this.tenantsService.runSessionCommand(
      id,
      sessionId,
      'restart',
      req.userPayload?.id ?? null,
    );
  }

  @Post(':id/sessions/:sessionId/logout')
  @RequirePermission('control_bot')
  logoutSession(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
  ) {
    return this.tenantsService.runSessionCommand(
      id,
      sessionId,
      'logout',
      req.userPayload?.id ?? null,
    );
  }

  @Delete(':id/sessions/:sessionId')
  @RequirePermission('control_bot')
  deleteSession(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
  ) {
    return this.tenantsService.deleteSession(
      id,
      sessionId,
      req.userPayload?.id ?? null,
    );
  }

  @Post(':id/phones')
  @RequirePermission('editar_configuracion')
  replacePhones(
    @Param('id') id: string,
    @Body() body: UpdateTenantPhonesDto,
    @Req() req: Request,
  ) {
    return this.tenantsService.replacePhones(
      id,
      body.items,
      req.userPayload?.id ?? null,
    );
  }

  @Post(':id/suspend')
  @RequirePermission('editar_configuracion')
  suspend(@Param('id') id: string, @Req() req: Request) {
    return this.tenantsService.suspend(id, req.userPayload?.id ?? null);
  }

  @Post(':id/reactivate')
  @RequirePermission('editar_configuracion')
  reactivate(@Param('id') id: string, @Req() req: Request) {
    return this.tenantsService.reactivate(id, req.userPayload?.id ?? null);
  }

  @Post(':id/archive')
  @RequirePermission('editar_configuracion')
  archive(@Param('id') id: string, @Req() req: Request) {
    return this.tenantsService.archive(id, req.userPayload?.id ?? null);
  }

  // ── Gestión de usuarios del tenant ──────────────────────────────────────

  @Get(':id/usuarios')
  @RequirePermission('gestionar_usuarios')
  async listUsuarios(@Param('id') id: string) {
    const tenant = await this.tenantsService.getById(id);
    return this.tenantUsers.listUsers(tenant.backendUrl!);
  }

  @Post(':id/usuarios')
  @HttpCode(201)
  @RequirePermission('gestionar_usuarios')
  async preregistrarUsuario(
    @Param('id') id: string,
    @Body() dto: PreregistrarUsuarioDto,
  ) {
    const tenant = await this.tenantsService.getById(id);
    return this.tenantUsers.preregistrar(
      tenant.backendUrl!,
      dto.username,
      dto.rolId,
    );
  }

  @Patch(':id/usuarios/:uid')
  @HttpCode(200)
  @RequirePermission('gestionar_usuarios')
  async actualizarUsuario(
    @Param('id') id: string,
    @Param('uid', ParseIntPipe) uid: number,
    @Body() dto: ActualizarUsuarioDto,
  ) {
    const tenant = await this.tenantsService.getById(id);
    return this.tenantUsers.updateUser(tenant.backendUrl!, uid, dto);
  }

  @Post(':id/usuarios/:uid/reset-password')
  @HttpCode(200)
  @RequirePermission('gestionar_usuarios')
  async resetPassword(
    @Param('id') id: string,
    @Param('uid', ParseIntPipe) uid: number,
  ) {
    const tenant = await this.tenantsService.getById(id);
    return this.tenantUsers.resetPassword(tenant.backendUrl!, uid);
  }

  @Post(':id/usuarios/:uid/reset-2fa')
  @HttpCode(200)
  @RequirePermission('gestionar_usuarios')
  async reset2FA(
    @Param('id') id: string,
    @Param('uid', ParseIntPipe) uid: number,
  ) {
    const tenant = await this.tenantsService.getById(id);
    return this.tenantUsers.reset2FA(tenant.backendUrl!, uid);
  }

  @Post(':id/usuarios/:uid/desbloquear')
  @HttpCode(200)
  @RequirePermission('gestionar_usuarios')
  async desbloquear(
    @Param('id') id: string,
    @Param('uid', ParseIntPipe) uid: number,
  ) {
    const tenant = await this.tenantsService.getById(id);
    return this.tenantUsers.desbloquear(tenant.backendUrl!, uid);
  }

  @Post(':id/usuarios/:uid/regenerar-invitacion')
  @HttpCode(200)
  @RequirePermission('gestionar_usuarios')
  async regenerarInvitacion(
    @Param('id') id: string,
    @Param('uid', ParseIntPipe) uid: number,
  ) {
    const tenant = await this.tenantsService.getById(id);
    return this.tenantUsers.regenerarInvitacion(tenant.backendUrl!, uid);
  }
}
