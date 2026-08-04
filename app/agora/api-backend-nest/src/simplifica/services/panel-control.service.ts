import { Injectable } from '@nestjs/common';
import { IntegrationConfigRepository } from '../../integration-config/repositories/integration-config.repository';
import { SimplificaFlowCatalogRepository } from '../repositories/flow-catalog.repository';
import { SimplificaPromptCatalogRepository } from '../repositories/prompt-catalog.repository';
import { SimplificaTextCatalogRepository } from '../repositories/text-catalog.repository';

@Injectable()
export class SimplificaPanelControlService {
  constructor(
    private readonly flowCatalog: SimplificaFlowCatalogRepository,
    private readonly textCatalog: SimplificaTextCatalogRepository,
    private readonly promptCatalog: SimplificaPromptCatalogRepository,
    private readonly integrationConfigRepo: IntegrationConfigRepository,
  ) {}

  async getSimplificaControl() {
    const [
      flowVersion,
      textVersion,
      promptVersion,
      textCount,
      flowCount,
      promptCount,
      channelConfigs,
    ] = await Promise.all([
      this.flowCatalog.findLatestPublishedVersion(),
      this.textCatalog.findLatestPublishedVersion(),
      this.promptCatalog.findLatestPublishedVersion(),
      this.textCatalog.countAll(),
      this.flowCatalog.countAll(),
      this.promptCatalog.countAll(),
      this.integrationConfigRepo.findAll(),
    ]);

    const channels = (channelConfigs || []).map((config: any) => ({
      channel: config.integration_type,
      simplifica_enabled: !!config.simplifica_enabled,
      enabled_tramites: config.enabled_tramites || null,
      activeThreads: 0,
    }));

    return {
      artifacts: {
        textCatalogVersion: textVersion || 1,
        flowVersion: flowVersion || 1,
        promptVersion: promptVersion || 1,
        textCount,
        flowCount,
        promptCount,
      },
      channels,
    };
  }
}
