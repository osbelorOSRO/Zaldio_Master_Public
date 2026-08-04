import { SimplificaDecisionCommitService } from './decision-commit.service';
import { SimplificaDecisionCommitRepository } from '../repositories/decision-commit.repository';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';
import { SimplificaDecisionCommitDto } from '../dto/decision-commit.dto';

function makeService() {
  const repo = {
    commit: jest.fn(),
  } as unknown as jest.Mocked<SimplificaDecisionCommitRepository>;
  return { service: new SimplificaDecisionCommitService(repo), repo };
}

const baseDto: SimplificaDecisionCommitDto = {
  sessionId: 'sess-1',
  expectedRevision: 0,
  decision: {
    decisionId: 'dec-1',
    previousNode: 'inicio',
    nextNode: 'rut.capture',
  },
} as SimplificaDecisionCommitDto;

describe('SimplificaDecisionCommitService', () => {
  it('applied -> revision/updatedAt, idempotent=false', async () => {
    const { service, repo } = makeService();
    (repo.commit as jest.Mock).mockResolvedValue({
      outcome: 'applied',
      revision: 1,
      updatedAt: new Date('2026-07-19T00:00:00.000Z'),
      threadProjection: {
        threadStage: 'rut.capture',
        threadFlowCandidate: null,
        threadStatus: null,
        attentionMode: null,
      },
    });

    const result = await service.commit(baseDto);

    expect(result).toEqual({
      revision: 1,
      updatedAt: '2026-07-19T00:00:00.000Z',
      idempotent: false,
    });
  });

  it('idempotent -> mismo shape, idempotent=true, sin duplicar efectos', async () => {
    const { service, repo } = makeService();
    (repo.commit as jest.Mock).mockResolvedValue({
      outcome: 'idempotent',
      revision: 1,
      updatedAt: new Date('2026-07-19T00:00:00.000Z'),
    });

    const result = await service.commit(baseDto);

    expect(result.idempotent).toBe(true);
    expect(repo.commit).toHaveBeenCalledTimes(1);
  });

  it('conflict -> 409 REVISION_CONFLICT, retryable=true, con currentRevision en details', async () => {
    const { service, repo } = makeService();
    (repo.commit as jest.Mock).mockResolvedValue({
      outcome: 'conflict',
      currentRevision: 7,
    });

    await expect(service.commit(baseDto)).rejects.toMatchObject({
      code: 'REVISION_CONFLICT',
      retryable: true,
      details: { sessionId: 'sess-1', currentRevision: 7 },
    });
  });

  it('terminal -> 409 CHECKPOINT_TERMINAL, retryable=false', async () => {
    const { service, repo } = makeService();
    (repo.commit as jest.Mock).mockResolvedValue({
      outcome: 'terminal',
      currentStatus: 'completed',
      currentRevision: 9,
    });

    await expect(service.commit(baseDto)).rejects.toMatchObject({
      code: 'CHECKPOINT_TERMINAL',
      retryable: false,
    });
  });

  it('not_found -> 404 NOT_FOUND', async () => {
    const { service, repo } = makeService();
    (repo.commit as jest.Mock).mockResolvedValue({ outcome: 'not_found' });

    await expect(service.commit(baseDto)).rejects.toBeInstanceOf(
      SimplificaDomainException,
    );
  });
});
