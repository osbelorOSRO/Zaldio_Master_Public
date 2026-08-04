import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MetaInboxModule } from '../meta-inbox/meta-inbox.module';
import { MetaInboxContactModule } from '../meta-inbox/meta-inbox-contact.module';
import { QueuesModule } from '../queues/queues.module';
import { SimplificaAdminGuard, SimplificaAuthGuard } from '../shared/guards';
import { SimplificaController } from './simplifica.controller';
import { IntegrationConfigModule } from '../integration-config/integration-config.module';
import { IntegrationConfigRepository } from '../integration-config/repositories/integration-config.repository';
import { SimplificaPanelController } from './simplifica-panel.controller';
import { SimplificaV1Controller } from './simplifica-v1.controller';
import { SimplificaCheckpointRepository } from './repositories/checkpoint.repository';
import { SimplificaDecisionCommitRepository } from './repositories/decision-commit.repository';
import { SimplificaSlotsRepository } from './repositories/slots.repository';
import { SimplificaBootstrapRepository } from './repositories/bootstrap.repository';
import { SimplificaCommercialCheckRepository } from './repositories/commercial-check.repository';
import { SimplificaEvaluationCallbackRepository } from './repositories/evaluation-callback.repository';
import { SimplificaProcessedEventRepository } from './repositories/processed-event.repository';
import { SimplificaTextCatalogRepository } from './repositories/text-catalog.repository';
import { SimplificaFlowCatalogRepository } from './repositories/flow-catalog.repository';
import { SimplificaPromptCatalogRepository } from './repositories/prompt-catalog.repository';
import { SimplificaAdminAuditRepository } from './repositories/admin-audit.repository';
import { SimplificaOutboxRepository } from './repositories/outbox.repository';

import { SimplificaBootstrapService } from './services/bootstrap.service';
import { SimplificaConfigRuntimeService } from './services/config-runtime.service';
import { SimplificaLifecycleService } from './services/lifecycle.service';
import { SimplificaCheckpointMigrationService } from './services/checkpoint-migration.service';
import { SimplificaDecisionCommitService } from './services/decision-commit.service';
import { SimplificaSlotsService } from './services/slots.service';
import { SimplificaHandoffService } from './services/handoff.service';
import { SimplificaEvaluationRequestService } from './services/evaluation-request.service';
import { SimplificaEvaluationReconcileProcessor } from './services/evaluation-reconcile.processor';
import { SimplificaEvaluationCompletionService } from './services/evaluation-completion.service';
import { SimplificaCallbackRetryService } from './services/evaluation-callback-retry.service';
import { SimplificaLateResultGuardService } from './services/late-result-guard.service';
import { SimplificaWebhookPublisherService } from './services/simplifica-webhook-publisher.gateway';
import { ThreadProjectionMapper } from './services/thread-projection.mapper';
import { PrecheckClientService } from './precheck/precheck-client.gateway';
import { SimplificaOutboxService } from './services/outbox.service';
import { SimplificaPanelControlService } from './services/panel-control.service';
import { PrecheckWebhookController } from './precheck-webhook.controller';

@Module({
  imports: [
    AuthModule,
    MetaInboxModule,
    MetaInboxContactModule,
    QueuesModule,
    IntegrationConfigModule,
  ],
  controllers: [
    SimplificaController,
    SimplificaV1Controller,
    SimplificaPanelController,
    PrecheckWebhookController,
  ],
  providers: [
    SimplificaAuthGuard,
    SimplificaAdminGuard,
    SimplificaCheckpointRepository,
    SimplificaDecisionCommitRepository,
    SimplificaSlotsRepository,
    SimplificaBootstrapRepository,
    SimplificaCommercialCheckRepository,
    SimplificaEvaluationCallbackRepository,
    SimplificaProcessedEventRepository,
    SimplificaTextCatalogRepository,
    SimplificaFlowCatalogRepository,
    SimplificaPromptCatalogRepository,
    SimplificaAdminAuditRepository,
    SimplificaOutboxRepository,
    IntegrationConfigRepository,
    SimplificaBootstrapService,
    SimplificaConfigRuntimeService,
    SimplificaLifecycleService,
    SimplificaCheckpointMigrationService,
    SimplificaDecisionCommitService,
    SimplificaOutboxService,
    SimplificaSlotsService,
    SimplificaHandoffService,
    SimplificaEvaluationRequestService,
    SimplificaEvaluationReconcileProcessor,
    SimplificaEvaluationCompletionService,
    SimplificaCallbackRetryService,
    SimplificaLateResultGuardService,
    SimplificaWebhookPublisherService,
    SimplificaPanelControlService,
    ThreadProjectionMapper,
    PrecheckClientService,
  ],
  exports: [
    PrecheckClientService,
    SimplificaCommercialCheckRepository,
    SimplificaEvaluationCallbackRepository,
    SimplificaProcessedEventRepository,
    SimplificaEvaluationRequestService,
    SimplificaLateResultGuardService,
    SimplificaWebhookPublisherService,
  ],
})
export class SimplificaModule {}
