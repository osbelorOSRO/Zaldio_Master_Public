import { CircuitBreaker, CircuitOpenError } from './circuit-breaker';

describe('CircuitBreaker', () => {
  function makeClock(startMs = 0) {
    let now = startMs;
    return {
      now: () => now,
      advance: (ms: number) => {
        now += ms;
      },
    };
  }

  it('starts closed and allows calls through', async () => {
    const breaker = new CircuitBreaker({
      failureThreshold: 3,
      cooldownMs: 1000,
    });
    expect(breaker.getState()).toBe('closed');

    const result = await breaker.execute(() => Promise.resolve('ok'));

    expect(result).toBe('ok');
    expect(breaker.getState()).toBe('closed');
  });

  it('opens after N consecutive failures and fails fast without calling fn', async () => {
    const clock = makeClock();
    const breaker = new CircuitBreaker({
      failureThreshold: 3,
      cooldownMs: 10000,
      now: clock.now,
    });
    const fn = jest.fn(() => Promise.reject(new Error('boom')));

    for (let i = 0; i < 3; i++) {
      await expect(breaker.execute(fn)).rejects.toThrow('boom');
    }
    expect(breaker.getState()).toBe('open');
    expect(fn).toHaveBeenCalledTimes(3);

    // Circuito abierto: no debe volver a invocar fn (sin red).
    await expect(breaker.execute(fn)).rejects.toBeInstanceOf(CircuitOpenError);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not open before reaching the failure threshold', async () => {
    const breaker = new CircuitBreaker({
      failureThreshold: 3,
      cooldownMs: 1000,
    });
    const fn = jest.fn(() => Promise.reject(new Error('boom')));

    await expect(breaker.execute(fn)).rejects.toThrow('boom');
    await expect(breaker.execute(fn)).rejects.toThrow('boom');

    expect(breaker.getState()).toBe('closed');
  });

  it('transitions to half-open after cooldown and closes again on success', async () => {
    const clock = makeClock();
    const breaker = new CircuitBreaker({
      failureThreshold: 2,
      cooldownMs: 5000,
      now: clock.now,
    });
    const failing = () => Promise.reject(new Error('boom'));

    await expect(breaker.execute(failing)).rejects.toThrow('boom');
    await expect(breaker.execute(failing)).rejects.toThrow('boom');
    expect(breaker.getState()).toBe('open');

    // Antes del cooldown, sigue abierto y falla rápido.
    clock.advance(1000);
    await expect(breaker.execute(failing)).rejects.toBeInstanceOf(
      CircuitOpenError,
    );

    // Después del cooldown, entra en half-open y permite una prueba.
    clock.advance(4500);
    expect(breaker.getState()).toBe('half_open');

    const result = await breaker.execute(() => Promise.resolve('recovered'));
    expect(result).toBe('recovered');
    expect(breaker.getState()).toBe('closed');
  });

  it('reopens immediately if the half-open probe fails', async () => {
    const clock = makeClock();
    const breaker = new CircuitBreaker({
      failureThreshold: 1,
      cooldownMs: 1000,
      now: clock.now,
    });

    await expect(
      breaker.execute(() => Promise.reject(new Error('boom'))),
    ).rejects.toThrow('boom');
    expect(breaker.getState()).toBe('open');

    clock.advance(1000);
    expect(breaker.getState()).toBe('half_open');

    await expect(
      breaker.execute(() => Promise.reject(new Error('still broken'))),
    ).rejects.toThrow('still broken');
    expect(breaker.getState()).toBe('open');

    // Aún abierto justo después de reabrir, sin nuevo cooldown vencido.
    await expect(
      breaker.execute(() => Promise.resolve('unreachable')),
    ).rejects.toBeInstanceOf(CircuitOpenError);
  });
});
