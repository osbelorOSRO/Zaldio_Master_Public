import { SessionManager } from '../session-manager.js';
import { toBaileysOutgoingCommand } from './baileys-outgoing-command.js';

export interface SendMessageInput {
  destino?: string;
  tipo: 'text';
  contenido: unknown;
  tipoId?: 'jid' | 'lid';
  actorExternalId?: string;
  recipientId?: string;
  sessionId?: string;
  payload?: unknown;
  message?: unknown;
}

export class SendMessageUseCase {
  constructor(private readonly sessionManager: SessionManager) {}

  async execute(input: SendMessageInput): Promise<void> {
    const command = toBaileysOutgoingCommand(input);
    const session = this.sessionManager.getSession(input.sessionId);

    await session.gateway.sendMessage(command.to, { text: command.text });
    session.runtimeState.markOutgoing();
  }
}
