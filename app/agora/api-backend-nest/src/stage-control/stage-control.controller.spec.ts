import { GUARDS_METADATA } from '@nestjs/common/constants';
import { PanelJwtAuthGuard } from '../auth/panel-jwt-auth.guard';
import { PERMISSION_KEY } from '../accesos/decorators/permission.decorator';
import { RequirePermissionGuard } from '../accesos/guards/require-permission.guard';
import { StageControlController } from './stage-control.controller';

describe('StageControlController', () => {
  const service = {
    getThreadStageControl: jest.fn(),
    getStageOptions: jest.fn(),
    saveNote: jest.fn(),
    advanceStage: jest.fn(),
    executeAction: jest.fn(),
    unarchiveStage: jest.fn(),
  };

  const controller = new StageControlController(service as any);
  const req = { userPayload: { id: 22 } } as any;

  beforeEach(() => jest.clearAllMocks());

  it('declara guards y permiso configuracion_comercial a nivel controller', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, StageControlController),
    ).toEqual([PanelJwtAuthGuard, RequirePermissionGuard]);
    expect(Reflect.getMetadata(PERMISSION_KEY, StageControlController)).toEqual(
      ['configuracion_comercial'],
    );
  });

  it('getThread delega sessionId al service', async () => {
    service.getThreadStageControl.mockResolvedValue({ sessionId: 'abc' });

    await expect(controller.getThread('abc')).resolves.toEqual({
      sessionId: 'abc',
    });
    expect(service.getThreadStageControl).toHaveBeenCalledWith('abc');
  });

  it('saveNote delega sessionId, dto y actor autenticado', async () => {
    service.saveNote.mockResolvedValue({ ok: true });

    await expect(
      controller.saveNote('s1', { note: 'hola' } as any, req),
    ).resolves.toEqual({ ok: true });

    expect(service.saveNote).toHaveBeenCalledWith('s1', { note: 'hola' }, 22);
  });

  it('advance delega sessionId, dto y actor autenticado', async () => {
    service.advanceStage.mockResolvedValue({ ok: true });

    await expect(
      controller.advance('s2', { nextStage: 'won' } as any, req),
    ).resolves.toEqual({ ok: true });

    expect(service.advanceStage).toHaveBeenCalledWith(
      's2',
      { nextStage: 'won' },
      22,
    );
  });

  it('action delega sessionId, dto y actor autenticado', async () => {
    service.executeAction.mockResolvedValue({ ok: true });

    await expect(
      controller.action('s3', { action: 'archive' } as any, req),
    ).resolves.toEqual({ ok: true });

    expect(service.executeAction).toHaveBeenCalledWith(
      's3',
      { action: 'archive' },
      22,
    );
  });

  it('unarchive delega sessionId y actor autenticado', async () => {
    service.unarchiveStage.mockResolvedValue({ ok: true });

    await expect(controller.unarchive('s4', req)).resolves.toEqual({
      ok: true,
    });
    expect(service.unarchiveStage).toHaveBeenCalledWith('s4', 22);
  });
});
