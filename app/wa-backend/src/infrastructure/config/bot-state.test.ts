import { beforeEach, describe, expect, it } from 'vitest';
import { botState } from './bot-state.js';

describe('botState', () => {
  beforeEach(async () => {
    delete process.env.REDIS_INTERNAL_URL;
    await botState.init({ defaultSessionId: 'default' });
    botState.setPaused('default', false);
    botState.setPaused('tenant-a', false);
    botState.setPaused('tenant-b', false);
  });

  it('mantiene pausa por sesión', () => {
    botState.setPaused('tenant-a', true);

    expect(botState.isPaused('tenant-a')).toBe(true);
    expect(botState.isPaused('tenant-b')).toBe(false);
    expect(botState.isPaused('default')).toBe(false);
  });

  it('snapshot incluye sessionId y estado', () => {
    botState.setPaused('tenant-b', true);

    expect(botState.snapshot('tenant-b')).toEqual({
      sessionId: 'tenant-b',
      automationPaused: true,
    });
  });
});
