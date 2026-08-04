import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateOfferDto } from '../dto/create-offer.dto';
import { UpdateOfferDto } from '../dto/update-offer.dto';

export type OfferRow = {
  codigo: string;
  nombre: string | null;
  precio_base: string | null;
  tipo: string | null;
  descripcion: string | null;
  lineas: number | null;
  aplica_alta: boolean | null;
  aplica_salta: boolean | null;
  aplica_post_a_post: boolean | null;
  aplica_pre_a_post: boolean | null;
  url_archivo: string | null;
  precio_normal: number | null;
  duracion_precio: string | null;
  gigas: number | null;
  minutos: string | null;
  tiene_redes_libres: boolean | null;
  roaming: string | null;
  precio_unico: boolean;
};

const RETURNING = `codigo, nombre, precio_base::text, tipo, descripcion, lineas,
                 aplica_alta, aplica_salta, aplica_post_a_post, aplica_pre_a_post,
                 url_archivo, precio_normal,
                 duracion_precio, gigas, minutos, tiene_redes_libres, roaming,
                 precio_unico`;

@Injectable()
export class OffersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<OfferRow[]> {
    return this.prisma.$queryRawUnsafe<OfferRow[]>(
      `SELECT ${RETURNING}
       FROM precios_planes
       WHERE activo = true
       ORDER BY codigo ASC`,
    );
  }

  findByCodigo(codigo: string): Promise<OfferRow[]> {
    return this.prisma.$queryRawUnsafe<OfferRow[]>(
      `SELECT ${RETURNING}
       FROM precios_planes WHERE codigo = $1 LIMIT 1`,
      codigo,
    );
  }

  findCodigoExists(codigo: string): Promise<Array<{ codigo: string }>> {
    return this.prisma.$queryRawUnsafe<Array<{ codigo: string }>>(
      `SELECT codigo FROM precios_planes WHERE codigo = $1 LIMIT 1`,
      codigo,
    );
  }

  async insert(dto: CreateOfferDto): Promise<OfferRow> {
    const rows = await this.prisma.$queryRawUnsafe<OfferRow[]>(
      `INSERT INTO precios_planes
         (codigo, nombre, precio_base, tipo, descripcion, lineas,
          aplica_alta, aplica_salta, aplica_post_a_post, aplica_pre_a_post,
          url_archivo, precio_normal,
          duracion_precio, gigas, minutos, tiene_redes_libres, roaming,
          precio_unico)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       RETURNING ${RETURNING}`,
      dto.codigo,
      dto.nombre ?? null,
      dto.precio_base ?? null,
      dto.tipo ?? null,
      dto.descripcion ?? null,
      dto.lineas ?? null,
      dto.aplica_alta ?? false,
      dto.aplica_salta ?? false,
      dto.aplica_post_a_post ?? false,
      dto.aplica_pre_a_post ?? false,
      dto.url_archivo ?? null,
      dto.precio_normal ?? null,
      dto.duracion_precio ?? null,
      dto.gigas ?? null,
      dto.minutos ?? null,
      dto.tiene_redes_libres ?? false,
      dto.roaming ?? null,
      dto.precio_unico ?? false,
    );
    return rows[0];
  }

  async updateFields(
    codigo: string,
    dto: UpdateOfferDto,
  ): Promise<OfferRow | undefined> {
    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;

    const fields: Array<keyof UpdateOfferDto> = [
      'nombre',
      'precio_base',
      'tipo',
      'descripcion',
      'lineas',
      'aplica_alta',
      'aplica_salta',
      'aplica_post_a_post',
      'aplica_pre_a_post',
      'url_archivo',
      'precio_normal',
      'duracion_precio',
      'gigas',
      'minutos',
      'tiene_redes_libres',
      'roaming',
      'precio_unico',
    ];

    for (const field of fields) {
      if (field in dto) {
        sets.push(`${field} = $${idx}`);
        params.push((dto as any)[field] ?? null);
        idx++;
      }
    }

    if (sets.length === 0) return undefined;

    params.push(codigo);
    const rows = await this.prisma.$queryRawUnsafe<OfferRow[]>(
      `UPDATE precios_planes SET ${sets.join(', ')}
       WHERE codigo = $${idx}
       RETURNING ${RETURNING}`,
      ...params,
    );
    return rows[0];
  }

  async delete(codigo: string): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM precios_planes WHERE codigo = $1`,
      codigo,
    );
  }
}
