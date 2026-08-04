import { Module } from '@nestjs/common';
import { ActorBootstrapService } from './bootstrap/actor-bootstrap.service';
import { ConversationBootstrapService } from './bootstrap/conversation-bootstrap.service';
import { ActorScoringService } from './scoring/actor-scoring.service';
import { ActorTransitionsProcessor } from './transitions/actor-transitions.processor';
import { TransitionRulesService } from './transitions/transition-rules.service';
import { TransitionRulesRepository } from './transitions/repositories/transition-rules.repository';
import { ChangesProcessor } from './pipelines/changes.processor';
import { MessagesProcessor } from './pipelines/messages.processor';
import { MsgDelegationProcessor } from './pipelines/msg-delegation.processor';
import { MsgDelegationCompletionRepository } from './pipelines/repositories/msg-delegation-completion.repository';
import { ServiceAvailabilityService } from './pipelines/service-availability.service';
import { ServiceAvailabilityRepository } from './pipelines/repositories/service-availability.repository';
import { ThreadMsgDelegationProcessor } from './pipelines/thread-msg-delegation.processor';
import { MessageNormalizerService } from './pipelines/services/message-normalizer.service';
import { DelegationGateService } from './pipelines/services/delegation-gate.service';
import { DelegationGateRepository } from './pipelines/repositories/delegation-gate.repository';
import { IncomingMessagePersistenceService } from './pipelines/services/incoming-message-persistence.service';
import { IncomingMessagePersistenceRepository } from './pipelines/repositories/incoming-message-persistence.repository';
import { IncomingLeadRepository } from './pipelines/repositories/incoming-lead.repository';
import { FcaMarketplaceImageSyncGatewayProvider } from './pipelines/fca-marketplace-image-sender.service';
import { WhatsappAdImageSyncGatewayProvider } from './pipelines/whatsapp-ad-image-sender.service';
import { RagSignalClassificationGateway } from './pipelines/gateways/rag-signal-classification.gateway';
import { DelegationMediaTextGateway } from './pipelines/gateways/delegation-media-text.gateway';
import { SIGNAL_CLASSIFICATION_GATEWAY } from './pipelines/interfaces/signal-classification-gateway.interface';
import { QueuesModule } from '../queues/queues.module';
import { ActorEventsModule } from '../actor-events/actor-events.module';
import { CacheConfigModule } from '../cache/cache.module';
import { PrismaService } from '../database/prisma/prisma.service';
import { WebsocketNotifierModule } from '../websocket-notifier/websocket-notifier.module';
import { MetaInboxModule } from '../meta-inbox/meta-inbox.module';

import { IntegrationConfigModule } from '../integration-config/integration-config.module';
import { MinioModule } from '../minio/minio.module';
import { SignalClassificationContextRepository } from './pipelines/repositories/signal-classification-context.repository';
import { MsgSignalResolutionService } from './pipelines/services/msg-signal-resolution.service';
import { SignalClassificationContextService } from './pipelines/services/signal-classification-context.service';
import { DelegationMediaTextService } from './pipelines/services/delegation-media-text.service';
import { SimplificaMessagePublisherService } from './pipelines/services/simplifica-message-publisher.gateway';

@Module({
  imports: [
    QueuesModule,
    ActorEventsModule,
    CacheConfigModule,
    WebsocketNotifierModule,
    MetaInboxModule,
    IntegrationConfigModule,
    MinioModule,
  ],
  providers: [
    PrismaService,
    ActorBootstrapService,
    ConversationBootstrapService,
    ActorScoringService,
    MessageNormalizerService,
    DelegationGateRepository,
    DelegationGateService,
    IncomingLeadRepository,
    FcaMarketplaceImageSyncGatewayProvider,
    WhatsappAdImageSyncGatewayProvider,
    IncomingMessagePersistenceRepository,
    IncomingMessagePersistenceService,
    SignalClassificationContextRepository,
    SignalClassificationContextService,
    MsgDelegationCompletionRepository,
    MsgSignalResolutionService,
    ServiceAvailabilityRepository,
    ServiceAvailabilityService,
    DelegationMediaTextGateway,
    DelegationMediaTextService,
    SimplificaMessagePublisherService,
    {
      provide: SIGNAL_CLASSIFICATION_GATEWAY,
      useClass: RagSignalClassificationGateway,
    },
    ChangesProcessor,
    MessagesProcessor,
    MsgDelegationProcessor,
    ThreadMsgDelegationProcessor,
    TransitionRulesRepository,
    TransitionRulesService,
    ActorTransitionsProcessor,
  ],
  exports: [
    ActorBootstrapService,
    ConversationBootstrapService,
    ActorScoringService,
  ],
})
export class ActorModule {}
