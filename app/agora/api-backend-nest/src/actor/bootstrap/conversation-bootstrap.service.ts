import { Injectable } from '@nestjs/common';
import { IntegrationConfigService } from '../../integration-config/integration-config.service';
import { resolveIntegrationType } from '../../shared/resolve-integration-type';

export type ConversationBootstrapDecision = {
  shouldWelcome: boolean;
  welcomeText: string | null;
  reason:
    'first_incoming_delegate' | 'provider_not_enabled' | 'disabled_by_config';
};

// Texto de bienvenida hardcodeado — se usa como fallback cuando welcome_text es null en DB.
const DEFAULT_WELCOME_TEXT =
  '¡Hola! 👋 Gracias por escribirnos.\n' +
  'Soy tu ejecutivo de ventas Movistar Chile y voy a ayudarte a encontrar el plan perfecto para ti 📱\n' +
  '¿Por dónde quieres empezar?\n' +
  '1️⃣ Ver ofertas disponibles\n' +
  '2️⃣ Revisar mi RUN\n' +
  '3️⃣ Hablar con un ejecutivo';

@Injectable()
export class ConversationBootstrapService {
  constructor(private readonly integrationConfig: IntegrationConfigService) {}

  async decideForFirstIncoming(input: {
    provider: string;
    objectType: string;
  }): Promise<ConversationBootstrapDecision> {
    const provider = String(input.provider || 'META').toUpperCase();
    const objectType = String(input.objectType || 'PAGE').toUpperCase();

    const channelEnabled =
      provider === 'META' ||
      provider === 'FCA' ||
      (provider === 'BAILEYS' && objectType === 'WHATSAPP');

    if (!channelEnabled) {
      return {
        shouldWelcome: false,
        welcomeText: null,
        reason: 'provider_not_enabled',
      };
    }

    const intType = resolveIntegrationType(provider, objectType);
    const config = await this.integrationConfig.getConfig(intType);

    if (!config.welcome_enabled) {
      return {
        shouldWelcome: false,
        welcomeText: null,
        reason: 'disabled_by_config',
      };
    }

    return {
      shouldWelcome: true,
      welcomeText: config.welcome_text || DEFAULT_WELCOME_TEXT,
      reason: 'first_incoming_delegate',
    };
  }
}
