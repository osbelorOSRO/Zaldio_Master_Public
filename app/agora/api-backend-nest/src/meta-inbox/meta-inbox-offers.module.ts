import { Module } from '@nestjs/common';
import { OfferContextService } from './services/offer-context.service';
import { OfferContextRepository } from './repositories/offer-context.repository';

@Module({
  providers: [OfferContextRepository, OfferContextService],
  exports: [OfferContextService],
})
export class MetaInboxOffersModule {}
