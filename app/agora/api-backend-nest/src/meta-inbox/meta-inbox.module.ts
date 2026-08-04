import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { N8nAuthGuard } from '../shared/guards';
import { MetaInboxThreadModule } from './meta-inbox-thread.module';
import { MetaInboxContactModule } from './meta-inbox-contact.module';
import { MetaInboxMessagingModule } from './meta-inbox-messaging.module';
import { MetaInboxOffersModule } from './meta-inbox-offers.module';
import { CacheConfigModule } from '../cache/cache.module';
import { MetaInboxController } from './meta-inbox.controller';
import { MetaInboxN8nController } from './meta-inbox-n8n.controller';
import { MetaInboxPanelController } from './meta-inbox-panel.controller';
import { MetaInboxService } from './meta-inbox.service';
import { LeadsPipelineService } from './services/leads-pipeline.service';
import { ConversationalTurnService } from './services/conversational-turn.service';
import { LeadsPipelineRepository } from './repositories/leads-pipeline.repository';
import { ConversationalTurnRepository } from './repositories/conversational-turn.repository';
import { META_INBOX_GATEWAY } from './interfaces/meta-inbox-gateway.interface';

@Module({
  imports: [
    AuthModule,
    MetaInboxThreadModule,
    MetaInboxContactModule,
    MetaInboxMessagingModule,
    MetaInboxOffersModule,
    CacheConfigModule,
  ],
  controllers: [
    MetaInboxController,
    MetaInboxN8nController,
    MetaInboxPanelController,
  ],
  providers: [
    N8nAuthGuard,
    MetaInboxService,
    LeadsPipelineRepository,
    LeadsPipelineService,
    ConversationalTurnRepository,
    ConversationalTurnService,
    { provide: META_INBOX_GATEWAY, useExisting: MetaInboxService },
  ],
  exports: [MetaInboxService, META_INBOX_GATEWAY, MetaInboxThreadModule],
})
export class MetaInboxModule {}
