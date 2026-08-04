// nestjs-doctor-ignore-file security/require-guards-on-endpoints -- healthchecks públicos por diseño, consumidos por monitoring/orquestador sin JWT
import { Controller, Get } from '@nestjs/common';
import { MasterDatabaseService } from './master-database.service';

@Controller('ping')
export class MasterHealthController {
  constructor(private readonly db: MasterDatabaseService) {}

  @Get()
  ping() {
    return { ok: true };
  }

  @Get('db')
  async pingDb() {
    await this.db.healthcheck();
    return { ok: true };
  }
}
