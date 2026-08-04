import { Module } from '@nestjs/common';
import { CacheConfigModule } from '../cache/cache.module';
import { WebsocketNotifierModule } from '../websocket-notifier/websocket-notifier.module';
import { SessionsModule } from '../accesos/sessions/sessions.module';
import { QueuesModule } from '../queues/queues.module';
import { ThreadEventRepository } from './repositories/thread-event.repository';
import { ThreadEventService } from './services/thread-event.service';
import { ThreadService } from './services/thread.service';
import { ThreadAssignmentService } from './services/thread-assignment.service';
import { ThreadAssignmentRepository } from './repositories/thread-assignment.repository';
import { ThreadSlaSchedulerService } from './services/thread-sla-scheduler.service';
import { ThreadQueryService } from './services/thread-query.service';
import { ThreadNotificationService } from './services/thread-notification.service';
import { ThreadAssignmentUseCase } from './services/thread-assignment-usecase.service';
import { ThreadControlUseCase } from './services/thread-control-usecase.service';
import { ThreadRepository } from './repositories/thread.repository';
import { QueueSlaProcessor } from './services/queue-sla.processor';
import { THREAD_GATEWAY } from './interfaces/thread-gateway.interface';

@Module({
  imports: [
    CacheConfigModule,
    WebsocketNotifierModule,
    SessionsModule,
    QueuesModule,
  ],
  providers: [
    ThreadEventRepository,
    ThreadEventService,
    ThreadAssignmentRepository,
    ThreadAssignmentService,
    ThreadSlaSchedulerService,
    ThreadRepository,
    ThreadNotificationService,
    ThreadQueryService,
    ThreadAssignmentUseCase,
    ThreadControlUseCase,
    ThreadService,
    QueueSlaProcessor,
    { provide: THREAD_GATEWAY, useExisting: ThreadService },
  ],
  exports: [ThreadEventService, ThreadService, THREAD_GATEWAY],
})
export class MetaInboxThreadModule {}
