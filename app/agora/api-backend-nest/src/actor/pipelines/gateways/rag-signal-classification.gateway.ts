import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  ISignalClassificationGateway,
  SignalClassificationRequest,
  SignalClassificationResult,
} from '../interfaces/signal-classification-gateway.interface';

/**
 * `POST /signals/classify` en el repo RAG (`app/signals_main.py`) no valida
 * ningún header de autenticación — es un endpoint abierto, sin `Depends()`
 * de auth. No mandar ningún token acá a propósito: la versión anterior
 * intentaba resolver `RAG_SIGNAL_CLASSIFY_TOKEN` (env, luego Vault) en cada
 * mensaje, sin que el otro repo lo pidiera nunca — un lookup a Vault
 * garantizado a fallar (logueado como ERROR) por mensaje, sin ningún efecto
 * real. Si RAG alguna vez agrega auth real a ese endpoint, hay que
 * coordinar los dos repos y recién ahí volver a agregar el header acá.
 */
@Injectable()
export class RagSignalClassificationGateway implements ISignalClassificationGateway {
  constructor(private readonly config: ConfigService) {}

  async classify(
    input: SignalClassificationRequest,
  ): Promise<SignalClassificationResult> {
    const url = this.config.get<string>('RAG_SIGNAL_CLASSIFY_URL');
    if (!url) {
      throw new Error('Missing RAG_SIGNAL_CLASSIFY_URL');
    }

    const timeoutMs = parseInt(
      this.config.get<string>('RAG_SIGNAL_CLASSIFY_TIMEOUT_MS') || '8000',
      10,
    );

    const response = await axios.post<SignalClassificationResult>(url, input, {
      timeout: timeoutMs,
      headers: { 'Content-Type': 'application/json' },
    });

    const result = response.data ?? { hasSignal: false };
    return {
      hasSignal: result.hasSignal === true,
      signalType: result.signalType ?? null,
      polarity: result.polarity ?? null,
      delta: result.delta ?? null,
      reason: result.reason ?? null,
      confidence: result.confidence ?? null,
      userText: result.userText ?? null,
    };
  }
}
