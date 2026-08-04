import type { UsuarioJWT } from '../../auth/interfaces/usuario.interface';
import type {
  QueueAlertLevel,
  QueueTimingFields,
} from './thread-schedule-sla.utils';

export type QueueSupervisionSnapshot = {
  generatedAt: Date;
  slaRunningNow: boolean;
  thresholds: { warningMinutes: number; criticalMinutes: number };
  queue: {
    total: number;
    warning: number;
    critical: number;
    threads: Array<{
      sessionId: string;
      displayName: string | null;
      phone: string | null;
      objectType: string | null;
      sourceChannel: string | null;
      threadStage: string | null;
      queueEnteredAt: Date | string | null;
      queueBusinessAgeMs: number;
      queueAlertLevel: QueueAlertLevel | null;
      queueSlaRunning: boolean;
    }>;
  };
  agents: {
    connected: number;
    saturated: number;
    zeroLoad: number;
    maxOpenThreadsPerUser: number | null;
    items: Array<{
      userId: number;
      username: string;
      displayName: string | null;
      connected: boolean;
      openThreads: number;
      saturated: boolean;
    }>;
  };
};

export type ThreadRow = {
  threadId: string;
  sessionId: string;
  actorExternalId: string;
  objectType: string;
  sourceChannel: string | null;
  threadStatus: string;
  attentionMode: string;
  threadStage: string;
  threadFlow?: string | null;
  assignedUserId: number | null;
  assignedUsername: string | null;
  assignedDisplayName: string | null;
  assignedAt: Date | string | null;
  assignmentSource: string | null;
  lastAssignedUserId: number | null;
  queueEnteredAt: Date | string | null;
  metadata: unknown;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  rut: string | null;
  address: string | null;
  email: string | null;
  notes: string | null;
  city: string | null;
  region: string | null;
  comuna: string | null;
  whatsappBlockStatus: string | null;
  whatsappBlockUpdatedAt: Date | string | null;
  whatsappBlockJidUsed: string | null;
  actorScore: string | null;
  actorLifecycleState: string | null;
  actorLifecycleUpdatedAt: Date | null;
  lastMessageText: string | null;
  lastDirection: string;
  lastMessageAt: Date;
} & QueueTimingFields;

export type ThreadIdentity = {
  sessionId: string;
  actorExternalId: string;
  objectType: string;
  sourceChannel: string | null;
  fcaSessionId?: string | null;
};

export type ThreadControlSnapshot = ThreadIdentity & {
  threadId: string;
  threadStatus: string;
  attentionMode: string;
  threadStage: string;
  threadFlow?: string | null;
  assignedUserId: number | null;
  assignedUsername: string | null;
  assignedDisplayName: string | null;
  assignedAt: Date | null;
  assignmentSource: string | null;
  lastAssignedUserId: number | null;
  queueEnteredAt: Date | null;
  stageControl: Record<string, unknown> | null;
  lastMessageText: string | null;
  lastDirection: string | null;
  lastMessageAt: Date | null;
} & QueueTimingFields;

export type ThreadActorUser = Pick<
  UsuarioJWT,
  'id' | 'username' | 'rol' | 'permisos'
>;

export type ThreadAssignmentCandidate = {
  id: number;
  username: string;
  displayName: string | null;
};

export type ThreadSelectorInput = {
  sessionId?: string;
  actorExternalId?: string;
  objectType?: string;
};

export type StageTemplateRow = {
  stageActual: string;
  posicion: number | null;
  posiblesMatch: string;
  esFallback: boolean;
  procesaDatos: boolean;
  datoEsperado: string | null;
  modoDefault: string | null;
  factible: boolean | null;
  decision: string | null;
  accion: string | null;
  nuevoStage: string;
  tipoRespuesta: string;
  stageRoute: string | null;
};
