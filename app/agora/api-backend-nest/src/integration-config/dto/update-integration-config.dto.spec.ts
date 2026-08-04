import { validateSync } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateIntegrationConfigDto } from './update-integration-config.dto';

// Fase B (2026-08-01, "salida de N8N"): automation_enabled/automation_webhook_url
// se retiraron del todo del DTO — la delegación ya no depende de un enum N8N.
describe('UpdateIntegrationConfigDto', () => {
  it('acepta simplifica_enabled boolean', () => {
    const dto = plainToInstance(UpdateIntegrationConfigDto, {
      simplifica_enabled: true,
    });

    const errors = validateSync(dto);

    expect(errors).toHaveLength(0);
  });

  it('rechaza simplifica_enabled string', () => {
    const dto = plainToInstance(UpdateIntegrationConfigDto, {
      simplifica_enabled: 'true',
    });

    const errors = validateSync(dto);

    expect(
      errors.some((error) => error.property === 'simplifica_enabled'),
    ).toBe(true);
  });
});
