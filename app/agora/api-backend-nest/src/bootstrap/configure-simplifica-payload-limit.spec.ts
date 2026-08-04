import {
  configureSimplificaPayloadLimit,
  DEFAULT_SIMPLIFICA_MAX_PAYLOAD_BYTES,
} from './configure-simplifica-payload-limit';

type Handler = (req: any, res: any, next: any) => void;

function setup(configValue?: string) {
  let handler: Handler = () => undefined;
  const app = {
    use: jest.fn((path: string, h: Handler) => {
      if (path === '/simplifica') handler = h;
    }),
  } as any;
  const config = { get: jest.fn().mockReturnValue(configValue) } as any;
  configureSimplificaPayloadLimit(app, config);
  return { app, getHandler: () => handler };
}

function makeRes() {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('configureSimplificaPayloadLimit', () => {
  it('monta el middleware bajo /simplifica', () => {
    const { app } = setup();
    expect(app.use).toHaveBeenCalledWith('/simplifica', expect.any(Function));
  });

  it('rechaza (413) cuando Content-Length supera el límite por defecto', () => {
    const { getHandler } = setup();
    const res = makeRes();
    const next = jest.fn();
    getHandler()(
      {
        headers: {
          'content-length': String(DEFAULT_SIMPLIFICA_MAX_PAYLOAD_BYTES + 1),
        },
      },
      res,
      next,
    );
    expect(res.status).toHaveBeenCalledWith(413);
    expect(next).not.toHaveBeenCalled();
  });

  it('deja pasar cuando Content-Length está dentro del límite', () => {
    const { getHandler } = setup();
    const res = makeRes();
    const next = jest.fn();
    getHandler()({ headers: { 'content-length': '100' } }, res, next);
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('respeta el override SIMPLIFICA_MAX_PAYLOAD_BYTES para apretar el límite', () => {
    const { getHandler } = setup('50');
    const res = makeRes();
    const next = jest.fn();
    getHandler()({ headers: { 'content-length': '51' } }, res, next);
    expect(res.status).toHaveBeenCalledWith(413);
  });

  it('deja pasar cuando no hay Content-Length', () => {
    const { getHandler } = setup();
    const res = makeRes();
    const next = jest.fn();
    getHandler()({ headers: {} }, res, next);
    expect(next).toHaveBeenCalled();
  });
});
