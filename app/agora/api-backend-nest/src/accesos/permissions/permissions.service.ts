import { Injectable } from '@nestjs/common';
import { AUTH_PERMISSIONS } from '../../auth/bootstrap-access.constants';
import { PermissionsRepository } from './repositories/permissions.repository';

@Injectable()
export class PermissionsService {
  constructor(private readonly repo: PermissionsRepository) {}

  obtenerPermisos() {
    return this.repo.findAllByNames(AUTH_PERMISSIONS);
  }
}
