import { Module } from '@nestjs/common';
import { ActorEventsService } from './actor-events.service';
import { ActorEventsRepository } from './repositories/actor-events.repository';
import { PrismaService } from '../database/prisma/prisma.service';

@Module({
  imports: [],
  providers: [ActorEventsService, ActorEventsRepository, PrismaService],
  exports: [ActorEventsService],
})
export class ActorEventsModule {}
