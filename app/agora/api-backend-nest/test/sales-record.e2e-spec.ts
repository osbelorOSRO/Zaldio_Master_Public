import request from 'supertest';
import { createTestApp, TestAppContext } from './helpers/test-app.factory';
import { PrismaService } from '../src/database/prisma/prisma.service';

describe('Sales Record CRUD (e2e)', () => {
  let ctx: TestAppContext;
  let token: string;
  let ofertaId: number;
  let precioId: number;
  let ventaId: number;

  const limpiarE2E = async () => {
    const prisma = ctx.app.get(PrismaService);
    await prisma.$executeRaw`DELETE FROM sales_record WHERE offers_code = 'E2E1'`;
    await prisma.$executeRaw`DELETE FROM price_level WHERE level = 5`;
    await prisma.$executeRaw`DELETE FROM offers WHERE code = 'E2E1' AND modality = 'ALTA'`;
    await prisma.$executeRaw`DELETE FROM points_level WHERE year = 2026 AND month = 5`;
  };

  beforeAll(async () => {
    ctx = await createTestApp();
    token = ctx.signToken({ rol: 'superadmin' });
    await limpiarE2E();
  });

  afterAll(async () => {
    await limpiarE2E();
    await ctx.close();
  });

  const auth = () => ({ Authorization: `Bearer ${token}` });

  // ─── Catálogo ──────────────────────────────────────────────────────────────

  describe('POST /api/panel/sales/catalog', () => {
    it('crea una oferta válida → 201', async () => {
      const res = await request(ctx.app.getHttpServer())
        .post('/api/panel/sales/catalog')
        .set(auth())
        .send({ code: 'E2E1', modality: 'ALTA', level: 5, points: 0.5 })
        .expect(201);

      expect(res.body.data).toMatchObject({
        code: 'E2E1',
        modality: 'ALTA',
        level: 5,
      });
      ofertaId = res.body.data.id;
    });

    it('duplicado code+modality → 409', async () => {
      await request(ctx.app.getHttpServer())
        .post('/api/panel/sales/catalog')
        .set(auth())
        .send({ code: 'E2E1', modality: 'ALTA', level: 5, points: 0.5 })
        .expect(409);
    });
  });

  describe('GET /api/panel/sales/catalog', () => {
    it('devuelve array con la oferta creada → 200', async () => {
      const res = await request(ctx.app.getHttpServer())
        .get('/api/panel/sales/catalog')
        .set(auth())
        .expect(200);

      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.some((o: { id: number }) => o.id === ofertaId)).toBe(
        true,
      );
    });
  });

  // ─── Matriz de precios ─────────────────────────────────────────────────────
  // level debe coincidir con el de la oferta (5) y range=1 (computeRange(0 pts))

  describe('POST /api/panel/sales/price-matrix', () => {
    it('crea precio para level/range → 201', async () => {
      const res = await request(ctx.app.getHttpServer())
        .post('/api/panel/sales/price-matrix')
        .set(auth())
        .send({ level: 5, range: 1, price: 9999 })
        .expect(201);

      expect(res.body.data).toMatchObject({ level: 5, range: 1, price: 9999 });
      precioId = res.body.data.id;
    });

    it('duplicado level+range → 409', async () => {
      await request(ctx.app.getHttpServer())
        .post('/api/panel/sales/price-matrix')
        .set(auth())
        .send({ level: 5, range: 1, price: 9999 })
        .expect(409);
    });
  });

  // ─── Ventas ────────────────────────────────────────────────────────────────

  describe('POST /api/panel/sales', () => {
    it('registra venta válida con precio calculado → 201', async () => {
      const res = await request(ctx.app.getHttpServer())
        .post('/api/panel/sales')
        .set(auth())
        .send({
          fecha: '2026-05-01',
          run: '12345678-9',
          full_name: 'Test E2E User',
          phone: '912345678',
          address: 'Calle Test 123',
          city: 'Santiago',
          province: 'Santiago',
          country: 'Chile',
          contract_number: 'E2E-001',
          modality: 'ALTA',
          offers_code: 'E2E1',
        })
        .expect(201);

      expect(res.body.data).toMatchObject({
        run: '12345678-9',
        modality: 'ALTA',
        offers_code: 'E2E1',
        offers_price: 9999,
      });
      ventaId = res.body.data.id;
    });

    it('oferta inexistente → 404', async () => {
      await request(ctx.app.getHttpServer())
        .post('/api/panel/sales')
        .set(auth())
        .send({
          fecha: '2026-05-01',
          run: '12345678-9',
          full_name: 'Test User',
          phone: '912345678',
          address: 'Calle Test 123',
          city: 'Santiago',
          province: 'Santiago',
          country: 'Chile',
          contract_number: 'E2E-002',
          modality: 'SALTA',
          offers_code: 'NOEXISTE',
        })
        .expect(404);
    });
  });

  describe('GET /api/panel/sales', () => {
    it('devuelve la venta del mes → 200 con al menos 1 registro', async () => {
      const res = await request(ctx.app.getHttpServer())
        .get('/api/panel/sales?year=2026&month=5')
        .set(auth())
        .expect(200);

      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.some((v: { id: number }) => v.id === ventaId)).toBe(
        true,
      );
    });
  });

  describe('DELETE /api/panel/sales/:id', () => {
    it('elimina la venta creada → 200 { ok: true }', async () => {
      const res = await request(ctx.app.getHttpServer())
        .delete(`/api/panel/sales/${ventaId}`)
        .set(auth())
        .expect(200);

      expect(res.body.data).toEqual({ ok: true, id: ventaId });
    });

    it('id inexistente → 404', async () => {
      await request(ctx.app.getHttpServer())
        .delete('/api/panel/sales/999999')
        .set(auth())
        .expect(404);
    });
  });

  // ─── Limpieza ──────────────────────────────────────────────────────────────

  describe('Limpieza de datos de test', () => {
    it('elimina el precio creado → 200', async () => {
      if (!precioId) return;
      await request(ctx.app.getHttpServer())
        .delete(`/api/panel/sales/price-matrix/${precioId}`)
        .set(auth())
        .expect(200);
    });

    it('elimina la oferta creada → 200', async () => {
      if (!ofertaId) return;
      await request(ctx.app.getHttpServer())
        .delete(`/api/panel/sales/catalog/${ofertaId}`)
        .set(auth())
        .expect(200);
    });
  });
});
