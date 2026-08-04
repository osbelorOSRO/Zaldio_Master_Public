import { GUARDS_METADATA } from '@nestjs/common/constants';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { PERMISSION_KEY } from '../accesos/decorators/permission.decorator';
import { RequirePermissionGuard } from '../accesos/guards/require-permission.guard';
import { RemunerationsController } from './remunerations.controller';

describe('RemunerationsController', () => {
  const service = {
    listEmployeeProfiles: jest.fn(),
    upsertEmployeeProfile: jest.fn(),
    previewCommercialPeriod: jest.fn(),
    updateCommissionPackageQualityBonus: jest.fn(),
    generateCommissionPackage: jest.fn(),
  };

  const controller = new RemunerationsController(service as any);

  beforeEach(() => jest.clearAllMocks());

  it('declara guards y permiso administracion a nivel controller', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, RemunerationsController),
    ).toEqual([PanelJwtAuthGuard, RequirePermissionGuard]);
    expect(
      Reflect.getMetadata(PERMISSION_KEY, RemunerationsController),
    ).toEqual(['administracion']);
  });

  it('listEmployeeProfiles delega al service', async () => {
    service.listEmployeeProfiles.mockResolvedValue([{ user_id: 1 }]);

    await expect(controller.listEmployeeProfiles()).resolves.toEqual([
      { user_id: 1 },
    ]);
    expect(service.listEmployeeProfiles).toHaveBeenCalledTimes(1);
  });

  it('upsertEmployeeProfile mezcla userId de ruta dentro del dto', async () => {
    service.upsertEmployeeProfile.mockResolvedValue({ user_id: 7 });

    await expect(
      controller.upsertEmployeeProfile(7, { afp_code: 'HABITAT' } as any),
    ).resolves.toEqual({ user_id: 7 });

    expect(service.upsertEmployeeProfile).toHaveBeenCalledWith({
      afp_code: 'HABITAT',
      user_id: 7,
    });
  });

  it('previewCommercialPeriod delega year y month al service', async () => {
    service.previewCommercialPeriod.mockResolvedValue({ rows: [] });

    await expect(controller.previewCommercialPeriod(2026, 7)).resolves.toEqual({
      rows: [],
    });
    expect(service.previewCommercialPeriod).toHaveBeenCalledWith(2026, 7);
  });

  it('updateCommissionPackageQualityBonus normaliza payload esperado por service', async () => {
    service.updateCommissionPackageQualityBonus.mockResolvedValue({ ok: true });

    await expect(
      controller.updateCommissionPackageQualityBonus(5, 9, {
        amount: 25000,
      } as any),
    ).resolves.toEqual({ ok: true });

    expect(service.updateCommissionPackageQualityBonus).toHaveBeenCalledWith({
      packageId: 5,
      employeeProfileId: 9,
      amount: 25000,
    });
  });

  it('generateCommissionPackage delega year y month del dto', async () => {
    service.generateCommissionPackage.mockResolvedValue({ id: 3 });

    await expect(
      controller.generateCommissionPackage({ year: 2026, month: 7 } as any),
    ).resolves.toEqual({ id: 3 });
    expect(service.generateCommissionPackage).toHaveBeenCalledWith(2026, 7);
  });
});
