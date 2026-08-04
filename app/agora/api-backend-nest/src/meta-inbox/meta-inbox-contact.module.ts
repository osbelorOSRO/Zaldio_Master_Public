import { Module } from '@nestjs/common';
import { MetaInboxThreadModule } from './meta-inbox-thread.module';
import { BaileysModule } from '../baileys/baileys.module';
import { WebsocketNotifierModule } from '../websocket-notifier/websocket-notifier.module';
import { ContactService } from './services/contact.service';
import { WhatsappIdentityService } from './services/whatsapp-identity.service';
import { LeadSalesAnalysisService } from './services/lead-sales-analysis.service';
import { LeadCatalogRepository } from './repositories/lead-catalog.repository';
import { ContactRepository } from './repositories/contact.repository';
import { LeadSalesAnalysisRepository } from './repositories/lead-sales-analysis.repository';
import { WhatsappIdentityRepository } from './repositories/whatsapp-identity.repository';

@Module({
  imports: [MetaInboxThreadModule, BaileysModule, WebsocketNotifierModule],
  providers: [
    WhatsappIdentityRepository,
    WhatsappIdentityService,
    ContactRepository,
    ContactService,
    LeadSalesAnalysisRepository,
    LeadSalesAnalysisService,
    LeadCatalogRepository,
  ],
  exports: [
    ContactService,
    WhatsappIdentityService,
    LeadSalesAnalysisService,
    LeadCatalogRepository,
  ],
})
export class MetaInboxContactModule {}
