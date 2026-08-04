import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

export type SalesAnalysisRow = {
  id: string;
  sessionId: string;
  leadType: string;
  ageRange: string;
  sex: string;
  customerType: string;
  purchaseIntent: string;
  result: string;
  planContracted: string | null;
  saleType: string | null;
  lossReason: string | null;
  lostAtStage: string | null;
  lostAtSubstage: string | null;
  verbalizationTags: string[];
  verbalizationText: string | null;
  createdAt: Date;
  updatedAt: Date | null;
};

export type ContactInfo = { displayName: string | null; rut: string | null };

const RETURNING = `
  id,
  session_id          AS "sessionId",
  lead_type           AS "leadType",
  age_range           AS "ageRange",
  sex,
  customer_type       AS "customerType",
  purchase_intent     AS "purchaseIntent",
  result,
  plan_contracted     AS "planContracted",
  sale_type           AS "saleType",
  loss_reason         AS "lossReason",
  lost_at_stage       AS "lostAtStage",
  lost_at_substage    AS "lostAtSubstage",
  verbalization_tags  AS "verbalizationTags",
  verbalization_text  AS "verbalizationText",
  created_at          AS "createdAt",
  updated_at          AS "updatedAt"
`;

function toPgTextArrayLiteral(
  tags: string[] | undefined | null,
): string | null {
  if (!tags) return null;
  return `{${tags.map((t) => `"${t.replace(/"/g, '\\"')}"`).join(',')}}`;
}

/** Acceso SQL a lead_sales_analysis + lookup de contacto/rut asociado al thread. */
@Injectable()
export class LeadSalesAnalysisRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findContactInfoBySession(sessionId: string): Promise<ContactInfo> {
    const rows = await this.prisma.$queryRawUnsafe<ContactInfo[]>(
      `SELECT c.display_name AS "displayName", c.rut
       FROM threads t
       JOIN meta_inbox_contacts c ON c.actor_external_id = t.actor_external_id
       WHERE t.session_id = $1
       LIMIT 1`,
      sessionId,
    );
    return rows[0] ?? { displayName: null, rut: null };
  }

  async existsThreadSession(sessionId: string): Promise<boolean> {
    const row = await this.prisma.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id FROM threads WHERE session_id = $1 LIMIT 1`,
      sessionId,
    );
    return Boolean(row[0]);
  }

  async upsert(
    sessionId: string,
    row: {
      leadType: string;
      ageRange: string;
      sex: string;
      customerType: string;
      purchaseIntent: string;
      result: string;
      planContracted: string | null;
      saleType: string | null;
      lossReason: string | null;
      verbalizationTags: string[] | undefined;
      verbalizationText: string | null;
    },
  ): Promise<SalesAnalysisRow> {
    const rows = await this.prisma.$queryRawUnsafe<SalesAnalysisRow[]>(
      `INSERT INTO lead_sales_analysis (
        session_id,
        lead_type,
        age_range,
        sex,
        customer_type,
        purchase_intent,
        result,
        plan_contracted,
        sale_type,
        loss_reason,
        verbalization_tags,
        verbalization_text,
        created_at,
        updated_at
      ) VALUES (
        $1,
        $2::lead_type,
        $3::lead_age_range,
        $4::lead_sex,
        $5,
        $6,
        $7::lead_result,
        $8,
        $9,
        $10,
        $11::text[],
        $12,
        now(),
        now()
      )
      ON CONFLICT (session_id) DO UPDATE SET
        lead_type          = EXCLUDED.lead_type,
        age_range          = CASE
                               WHEN lead_sales_analysis.age_range = 'NO_DEFINIDO' THEN EXCLUDED.age_range
                               ELSE EXCLUDED.age_range
                             END,
        sex                = EXCLUDED.sex,
        customer_type      = EXCLUDED.customer_type,
        purchase_intent    = EXCLUDED.purchase_intent,
        result             = EXCLUDED.result,
        plan_contracted    = EXCLUDED.plan_contracted,
        sale_type          = EXCLUDED.sale_type,
        loss_reason        = EXCLUDED.loss_reason,
        verbalization_tags = EXCLUDED.verbalization_tags,
        verbalization_text = EXCLUDED.verbalization_text,
        updated_at         = now()
      RETURNING${RETURNING}`,
      sessionId,
      row.leadType,
      row.ageRange,
      row.sex,
      row.customerType,
      row.purchaseIntent,
      row.result,
      row.planContracted,
      row.saleType,
      row.lossReason,
      toPgTextArrayLiteral(row.verbalizationTags) ?? '{}',
      row.verbalizationText,
    );
    return rows[0];
  }

  async findBySession(sessionId: string): Promise<SalesAnalysisRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<SalesAnalysisRow[]>(
      `SELECT${RETURNING}
      FROM lead_sales_analysis
      WHERE session_id = $1`,
      sessionId,
    );
    return rows[0] ?? null;
  }

  async upsertFromN8n(
    sessionId: string,
    input: {
      leadType?: string;
      ageRange?: string;
      sex?: string;
      customerType?: string;
      purchaseIntent?: string;
      verbalizationTags?: string[];
      verbalizationText?: string;
    },
  ): Promise<SalesAnalysisRow> {
    const tagsLiteral = input.verbalizationTags?.length
      ? toPgTextArrayLiteral(input.verbalizationTags)
      : null;

    const rows = await this.prisma.$queryRawUnsafe<SalesAnalysisRow[]>(
      `INSERT INTO lead_sales_analysis (
        session_id, lead_type, age_range, sex,
        customer_type, purchase_intent, result,
        verbalization_tags, verbalization_text,
        created_at, updated_at
      ) VALUES (
        $1,
        COALESCE($2::lead_type, 'DESCONOCIDO'),
        COALESCE($3::lead_age_range, 'NO_DEFINIDO'),
        COALESCE($4::lead_sex, 'NO_IDENTIFICADO'),
        COALESCE($5, 'NO_DEFINIDO'),
        COALESCE($6, 'NO_DEFINIDO'),
        'EN_PROCESO',
        COALESCE($7::text[], '{}'),
        $8,
        now(), now()
      )
      ON CONFLICT (session_id) DO UPDATE SET
        lead_type = CASE
          WHEN EXCLUDED.lead_type <> 'DESCONOCIDO'
            AND lead_sales_analysis.lead_type = 'DESCONOCIDO'
          THEN EXCLUDED.lead_type
          ELSE lead_sales_analysis.lead_type
        END,
        age_range = CASE
          WHEN EXCLUDED.age_range <> 'NO_DEFINIDO'
            AND lead_sales_analysis.age_range = 'NO_DEFINIDO'
          THEN EXCLUDED.age_range
          ELSE lead_sales_analysis.age_range
        END,
        sex = CASE
          WHEN EXCLUDED.sex <> 'NO_IDENTIFICADO'
            AND lead_sales_analysis.sex = 'NO_IDENTIFICADO'
          THEN EXCLUDED.sex
          ELSE lead_sales_analysis.sex
        END,
        customer_type = CASE
          WHEN EXCLUDED.customer_type <> 'NO_DEFINIDO'
            AND lead_sales_analysis.customer_type = 'NO_DEFINIDO'
          THEN EXCLUDED.customer_type
          ELSE lead_sales_analysis.customer_type
        END,
        purchase_intent = CASE
          WHEN EXCLUDED.purchase_intent <> 'NO_DEFINIDO'
            AND lead_sales_analysis.purchase_intent = 'NO_DEFINIDO'
          THEN EXCLUDED.purchase_intent
          ELSE lead_sales_analysis.purchase_intent
        END,
        verbalization_tags = CASE
          WHEN array_length(EXCLUDED.verbalization_tags, 1) > 0
          THEN EXCLUDED.verbalization_tags
          ELSE lead_sales_analysis.verbalization_tags
        END,
        verbalization_text = COALESCE(
          lead_sales_analysis.verbalization_text,
          EXCLUDED.verbalization_text
        ),
        updated_at = now()
      RETURNING${RETURNING}`,
      sessionId,
      input.leadType ?? null,
      input.ageRange ?? null,
      input.sex ?? null,
      input.customerType ?? null,
      input.purchaseIntent ?? null,
      tagsLiteral,
      input.verbalizationText ?? null,
    );
    return rows[0];
  }

  async patchFromN8n(
    sessionId: string,
    input: {
      leadType?: string;
      ageRange: string | null;
      sex?: string;
      customerType?: string;
      purchaseIntent?: string;
      verbalizationTags?: string[];
      verbalizationText?: string;
    },
  ): Promise<SalesAnalysisRow | null> {
    const tagsLiteral =
      input.verbalizationTags !== undefined
        ? input.verbalizationTags.length > 0
          ? toPgTextArrayLiteral(input.verbalizationTags)
          : '{}'
        : null;

    const rows = await this.prisma.$queryRawUnsafe<SalesAnalysisRow[]>(
      `UPDATE lead_sales_analysis SET
        lead_type         = CASE WHEN $2::text IS NOT NULL THEN $2::lead_type      ELSE lead_type          END,
        age_range         = CASE WHEN $3::text IS NOT NULL THEN $3::lead_age_range  ELSE age_range          END,
        sex               = CASE WHEN $4::text IS NOT NULL THEN $4::lead_sex        ELSE sex                END,
        customer_type     = CASE WHEN $5::text IS NOT NULL THEN $5::text            ELSE customer_type      END,
        purchase_intent   = CASE WHEN $6::text IS NOT NULL THEN $6::text            ELSE purchase_intent    END,
        verbalization_tags= CASE WHEN $7::text IS NOT NULL THEN $7::text[]          ELSE verbalization_tags END,
        verbalization_text= CASE WHEN $8::text IS NOT NULL THEN $8::text            ELSE verbalization_text END,
        updated_at        = now()
       WHERE session_id = $1
       RETURNING${RETURNING}`,
      sessionId,
      input.leadType ?? null,
      input.ageRange,
      input.sex ?? null,
      input.customerType ?? null,
      input.purchaseIntent ?? null,
      tagsLiteral,
      input.verbalizationText ?? null,
    );
    return rows[0] ?? null;
  }

  /**
   * PATCH parcial para SIMPLIFICA. Idéntico a `patchFromN8n` salvo por una
   * capacidad extra: puede fijar `result` (GANADO/PERDIDO). La ruta N8N
   * (`patchFromN8n`) sigue sin poder tocar `result` — este método NO la altera.
   */
  async patchFromSimplifica(
    sessionId: string,
    input: {
      leadType?: string;
      ageRange: string | null;
      sex?: string;
      customerType?: string;
      purchaseIntent?: string;
      verbalizationTags?: string[];
      verbalizationText?: string;
      result?: string;
    },
  ): Promise<SalesAnalysisRow | null> {
    const tagsLiteral =
      input.verbalizationTags !== undefined
        ? input.verbalizationTags.length > 0
          ? toPgTextArrayLiteral(input.verbalizationTags)
          : '{}'
        : null;

    const rows = await this.prisma.$queryRawUnsafe<SalesAnalysisRow[]>(
      `UPDATE lead_sales_analysis SET
        lead_type         = CASE WHEN $2::text IS NOT NULL THEN $2::lead_type      ELSE lead_type          END,
        age_range         = CASE WHEN $3::text IS NOT NULL THEN $3::lead_age_range  ELSE age_range          END,
        sex               = CASE WHEN $4::text IS NOT NULL THEN $4::lead_sex        ELSE sex                END,
        customer_type     = CASE WHEN $5::text IS NOT NULL THEN $5::text            ELSE customer_type      END,
        purchase_intent   = CASE WHEN $6::text IS NOT NULL THEN $6::text            ELSE purchase_intent    END,
        verbalization_tags= CASE WHEN $7::text IS NOT NULL THEN $7::text[]          ELSE verbalization_tags END,
        verbalization_text= CASE WHEN $8::text IS NOT NULL THEN $8::text            ELSE verbalization_text END,
        result            = CASE WHEN $9::text IS NOT NULL THEN $9::lead_result      ELSE result             END,
        updated_at        = now()
       WHERE session_id = $1
       RETURNING${RETURNING}`,
      sessionId,
      input.leadType ?? null,
      input.ageRange,
      input.sex ?? null,
      input.customerType ?? null,
      input.purchaseIntent ?? null,
      tagsLiteral,
      input.verbalizationText ?? null,
      input.result ?? null,
    );
    return rows[0] ?? null;
  }

  async findResultBySession(sessionId: string): Promise<string | null> {
    const rows = await this.prisma.$queryRawUnsafe<{ result: string }[]>(
      `SELECT result FROM lead_sales_analysis WHERE session_id = $1 LIMIT 1`,
      sessionId,
    );
    return rows[0]?.result ?? null;
  }
}
