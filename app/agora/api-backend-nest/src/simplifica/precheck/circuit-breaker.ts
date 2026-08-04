/**
 * Circuit breaker autocontenido (sin dependencia nueva) para el cliente
 * HTTP de precheck-service (TASK-020).
 *
 * closed → (N fallas consecutivas) → open → (cooldown) → half_open
 *   half_open + éxito → closed
 *   half_open + falla → open (reinicia cooldown)
 *
 * El reloj es inyectable (`now`) para que los tests sean deterministas sin
 * depender de temporizadores reales.
 */

export type CircuitState = 'closed' | 'open' | 'half_open';

export interface CircuitBreakerOptions {
  /** Fallas consecutivas necesarias para abrir el circuito. */
  readonly failureThreshold: number;
  /** Tiempo en ms que el circuito permanece abierto antes de permitir una prueba (half-open). */
  readonly cooldownMs: number;
  /** Reloj inyectable; por defecto `Date.now`. */
  readonly now?: () => number;
}

/** Señal interna: el circuito está abierto, no se intentó red. */
export class CircuitOpenError extends Error {
  constructor() {
    super('circuit_open');
    this.name = 'CircuitOpenError';
    Object.setPrototypeOf(this, CircuitOpenError.prototype);
  }
}

export class CircuitBreaker {
  private state: CircuitState = 'closed';
  private consecutiveFailures = 0;
  private openedAtMs = 0;
  private readonly now: () => number;

  constructor(private readonly options: CircuitBreakerOptions) {
    this.now = options.now ?? Date.now;
  }

  getState(): CircuitState {
    this.maybeTransitionToHalfOpen();
    return this.state;
  }

  /**
   * Ejecuta `fn` respetando el estado del circuito. Si está abierto (y el
   * cooldown no venció) rechaza con `CircuitOpenError` sin invocar `fn`
   * (es decir, sin tocar la red).
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.maybeTransitionToHalfOpen();

    if (this.state === 'open') {
      throw new CircuitOpenError();
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private maybeTransitionToHalfOpen(): void {
    if (
      this.state === 'open' &&
      this.now() - this.openedAtMs >= this.options.cooldownMs
    ) {
      this.state = 'half_open';
    }
  }

  private onSuccess(): void {
    this.consecutiveFailures = 0;
    this.state = 'closed';
  }

  private onFailure(): void {
    this.consecutiveFailures += 1;

    if (this.state === 'half_open') {
      // La prueba en half-open falló: vuelve a abrir de inmediato.
      this.state = 'open';
      this.openedAtMs = this.now();
      return;
    }

    if (this.consecutiveFailures >= this.options.failureThreshold) {
      this.state = 'open';
      this.openedAtMs = this.now();
    }
  }
}
