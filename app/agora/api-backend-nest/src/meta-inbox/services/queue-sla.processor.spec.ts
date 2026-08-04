import { QueueSlaProcessor } from './queue-sla.processor';

const mockThreads = {
  handleQueueSlaCrossing: jest.fn(),
};

function makeProcessor() {
  return new QueueSlaProcessor(mockThreads as any);
}

function makeJob(overrides: Record<string, unknown> = {}) {
  return {
    id: 'job-1',
    name: 'queue.sla.crossing',
    data: {
      sessionId: 'sess-1',
      level: 'warning',
      queueEnteredAtMs: 1234567890,
    },
    ...overrides,
  } as any;
}

describe('QueueSlaProcessor', () => {
  let processor: QueueSlaProcessor;

  beforeEach(() => {
    jest.clearAllMocks();
    processor = makeProcessor();
    mockThreads.handleQueueSlaCrossing.mockResolvedValue('warning_sent');
  });

  it('ignora jobs con name distinto', async () => {
    const result = await processor.process(
      makeJob({ name: 'other.queue.job' }),
    );

    expect(result).toEqual({ status: 'ignored' });
    expect(mockThreads.handleQueueSlaCrossing).not.toHaveBeenCalled();
  });

  it('delega a ThreadService y devuelve el resultado', async () => {
    const result = await processor.process(makeJob());

    expect(mockThreads.handleQueueSlaCrossing).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      level: 'warning',
      queueEnteredAtMs: 1234567890,
    });
    expect(result).toEqual({ status: 'warning_sent' });
  });
});
