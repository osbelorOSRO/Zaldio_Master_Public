import { ThreadProjectionMapper } from './thread-projection.mapper';

describe('ThreadProjectionMapper', () => {
  const mapper = new ThreadProjectionMapper();

  it('nodeId siempre se refleja 1:1 en threadStage', () => {
    const result = mapper.map({
      nextNode: 'rut.capture',
      resolvedCheckpointStatus: 'active',
      actionTypes: [],
    });
    expect(result.threadStage).toBe('rut.capture');
  });

  it('sin flowId en la decisión no propone candidato de thread_flow', () => {
    const result = mapper.map({
      nextNode: 'inicio',
      resolvedCheckpointStatus: 'active',
      actionTypes: [],
    });
    expect(result.threadFlowCandidate).toBeNull();
  });

  it('flowId presente se propone como candidato (first-write-wins se aplica en el repositorio, no acá)', () => {
    const result = mapper.map({
      nextNode: 'clasificacion.confirmar',
      flowId: 'portabilidad_postpago',
      resolvedCheckpointStatus: 'active',
      actionTypes: [],
    });
    expect(result.threadFlowCandidate).toBe('portabilidad_postpago');
  });

  it.each([
    'completed',
    'not_eligible',
    'handed_off',
    'abandoned',
    'cancelled',
    'out_of_scope',
    'technical_failure',
  ])('checkpoint terminal (%s) proyecta threadStatus = CLOSED', (status) => {
    const result = mapper.map({
      nextNode: 'fin',
      resolvedCheckpointStatus: status,
      actionTypes: [],
    });
    expect(result.threadStatus).toBe('CLOSED');
  });

  it('checkpoint activo no toca threadStatus', () => {
    const result = mapper.map({
      nextNode: 'rut.capture',
      resolvedCheckpointStatus: 'active',
      actionTypes: [],
    });
    expect(result.threadStatus).toBeNull();
  });

  it('CREATE_HANDOFF entre las acciones proyecta attentionMode = HUMAN', () => {
    const result = mapper.map({
      nextNode: 'handoff.derivado',
      resolvedCheckpointStatus: 'handed_off',
      actionTypes: ['SEND_TEXT', 'CREATE_HANDOFF'],
    });
    expect(result.attentionMode).toBe('HUMAN');
  });

  it('sin CREATE_HANDOFF no toca attentionMode', () => {
    const result = mapper.map({
      nextNode: 'rut.capture',
      resolvedCheckpointStatus: 'active',
      actionTypes: ['SEND_TEXT', 'PERSIST_SLOT'],
    });
    expect(result.attentionMode).toBeNull();
  });

  it('la proyección nunca decide el flujo — es una función pura del input ya decidido', () => {
    const a = mapper.map({
      nextNode: 'x',
      resolvedCheckpointStatus: 'active',
      actionTypes: [],
    });
    const b = mapper.map({
      nextNode: 'x',
      resolvedCheckpointStatus: 'active',
      actionTypes: [],
    });
    expect(a).toEqual(b);
  });
});
