import { Module } from '@nestjs/common';
import { MasterSessionsController } from './master-sessions.controller';
import { MasterSessionsService } from './master-sessions.service';
import { MasterUsersController } from './master-users.controller';
import { MasterUsersService } from './master-users.service';
import { MasterRolesController } from './master-roles.controller';
import { MasterRolesService } from './master-roles.service';
import { MasterSessionsRepository } from './repositories/master-sessions.repository';
import { MasterUsersRepository } from './repositories/master-users.repository';
import { MasterRolesRepository } from './repositories/master-roles.repository';
import { RequirePermissionGuard } from '../accesos/guards';

/**
 * Sessions + Users + Roles de master: paridad de páginas de panel (Perfil,
 * Usuarios) con implementación 100% propia, sin reusar clases de
 * src/accesos/*. RequirePermissionGuard sí se reutiliza — es puro (lee
 * payload.permisos del JWT, sin acceso a datos ni concepto de tenant).
 */
@Module({
  controllers: [
    MasterSessionsController,
    MasterUsersController,
    MasterRolesController,
  ],
  providers: [
    MasterSessionsRepository,
    MasterSessionsService,
    MasterUsersRepository,
    MasterUsersService,
    MasterRolesRepository,
    MasterRolesService,
    RequirePermissionGuard,
  ],
})
export class MasterAccesosModule {}
