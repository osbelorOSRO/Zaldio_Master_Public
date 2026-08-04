import { SimplificaV1Controller } from './simplifica-v1.controller';
import { SimplificaBootstrapService } from './services/bootstrap.service';
import { SimplificaDecisionCommitService } from './services/decision-commit.service';
import { SimplificaSlotsService } from './services/slots.service';
import { SimplificaHandoffService } from './services/handoff.service';
import { SimplificaConfigRuntimeService } from './services/config-runtime.service';
import { MetaInboxService } from '../meta-inbox/meta-inbox.service';
import { SimplificaConfigRuntimeQueryDto } from './dto/config-runtime.dto';
import { SimplificaLifecycleService } from './services/lifecycle.service';
import { SimplificaCheckpointMigrationService } from './services/checkpoint-migration.service';

function makeController() {
  const configRuntime = {
    getRuntimeConfig: jest.fn(),
  } as unknown as jest.Mocked<SimplificaConfigRuntimeService>;

  const controller = new SimplificaV1Controller(
    {} as unknown as SimplificaBootstrapService,
    {} as unknown as SimplificaDecisionCommitService,
    {} as unknown as SimplificaSlotsService,
    {} as unknown as SimplificaHandoffService,
    {} as unknown as MetaInboxService,
    configRuntime,
    {} as unknown as SimplificaLifecycleService,
    {} as unknown as SimplificaCheckpointMigrationService,
    {} as any,
  );

  return { controller, configRuntime };
}

describe('SimplificaV1Controller — config/runtime (TASK-096)', () => {
  it('delega en SimplificaConfigRuntimeService.getRuntimeConfig con el query tal cual', async () => {
    const { controller, configRuntime } = makeController();

    const query: SimplificaConfigRuntimeQueryDto = {
      flowId: 'portabilidad_postpago',
      sessionId: 'sess-1',
    };
    const expected = {
      textCatalogVersion: 2,
      textCatalog: [{ textId: 'a', content: 'texto A', channel: null }],
      offerCatalogSnapshot: null,
      eligibilityTreeVersion: null,
      eligibilityTrees: null,
      flowVersion: 2,
      flowDefinitions: [],
      promptVersion: 2,
      promptCatalog: [],
    };
    (configRuntime.getRuntimeConfig as jest.Mock).mockResolvedValue(expected);

    const result = await controller.getRuntimeConfig(query);

    expect(configRuntime.getRuntimeConfig).toHaveBeenCalledWith(query);
    expect(result).toBe(expected);
    // textCatalog es real (filas), no un placeholder string.
    expect(Array.isArray(result.textCatalog)).toBe(true);
  });
});
