-- Alinea lead_catalog_options con los valores reales que ahora escribe
-- decision-commit.repository.ts (Frente 3 de "salida de N8N, datos de
-- contacto y análisis de lead análisis", 2026-08-01). Sin esto, el SELECT
-- de SalesAnalysisPanel.tsx no encuentra <option> para el valor real
-- guardado en BD y se ve en blanco aunque el dato esté correcto.

-- customer_type: reemplaza el vocabulario inventado (AUTONOMO/ASISTIDO/
-- ABANDONO_BOT/DIRECTO, que nunca correspondió a nada real) por la
-- clasificación 3-way de la sección 12.6.0 del diseño, la única que
-- CUSTOMER_TYPE_BY_FLOW puede producir.
UPDATE "lead_catalog_options"
   SET active = false, updated_at = now()
 WHERE category = 'customer_type'
   AND value IN ('AUTONOMO', 'ASISTIDO', 'ABANDONO_BOT', 'DIRECTO');

INSERT INTO "lead_catalog_options" (category, value, label, sort_order) VALUES
    ('customer_type', 'numero_nuevo',  'Número nuevo',      1),
    ('customer_type', 'otra_compania', 'Otra compañía',     2),
    ('customer_type', 'ya_movistar',   'Ya es Movistar',    3)
ON CONFLICT (category, value) DO UPDATE SET active = true, updated_at = now();

-- purchase_intent: pasa a ser el flowId real de SIMPLIFICA verbatim, no
-- una categoría propia (LINEA_NUEVA/PORTABILIDAD quedan obsoletas).
UPDATE "lead_catalog_options"
   SET active = false, updated_at = now()
 WHERE category = 'purchase_intent'
   AND value IN ('LINEA_NUEVA', 'PORTABILIDAD');

INSERT INTO "lead_catalog_options" (category, value, label, sort_order) VALUES
    ('purchase_intent', 'portabilidad_postpago', 'Portabilidad postpago', 1),
    ('purchase_intent', 'portabilidad_prepago',  'Portabilidad prepago',  2),
    ('purchase_intent', 'linea_nueva',           'Línea nueva',           3),
    ('purchase_intent', 'salto_prepago',         'Salto prepago',         4),
    ('purchase_intent', 'cambio_plan',           'Cambio de plan',        5),
    ('purchase_intent', 'chip_activacion',       'Activación de chip',    6),
    ('purchase_intent', 'quejas_reclamos',       'Quejas y reclamos',     7),
    ('purchase_intent', 'reimpresion_chip',      'Reimpresión de chip',   8)
ON CONFLICT (category, value) DO UPDATE SET active = true, updated_at = now();

-- loss_reason: se agregan los reasonCode reales que produce precheck-service
-- (extract de servidor_fastapi.py) más los dos que resuelve el propio
-- backend cuando no hay reasonCode de precheck (CANCELLED para cierre
-- exitoso rechazado por el cliente, NOT_ELIGIBLE como fallback). Las
-- razones narrativas existentes (OTRO, DECIDIO_NO_CONTRATAR, etc.) se
-- mantienen activas: siguen siendo válidas para un cierre manual del
-- humano que no pasó por un checkpoint terminal de SIMPLIFICA.
INSERT INTO "lead_catalog_options" (category, value, label, sort_order) VALUES
    ('loss_reason', 'CANCELLED',                          'Cliente canceló',                       10),
    ('loss_reason', 'NOT_ELIGIBLE',                        'No elegible (sin motivo específico)',   11),
    ('loss_reason', 'ALREADY_MOVISTAR_PENDING_PORT',       'Ya es Movistar (portación pendiente)',  12),
    ('loss_reason', 'ALREADY_MOVISTAR_ACTIVE_PLAN',        'Ya es Movistar (plan activo)',          13),
    ('loss_reason', 'DEFAULT',                             'Rechazo genérico de riesgo',            14),
    ('loss_reason', 'DEBT',                                'Deuda',                                 15),
    ('loss_reason', 'INSUFFICIENT_CREDIT',                 'Crédito insuficiente',                  16),
    ('loss_reason', 'INSUFFICIENT_CREDIT_FOR_QUANTITY',    'Crédito insuficiente para la cantidad',  17),
    ('loss_reason', 'LINE_NOT_ELIGIBLE',                   'Línea no elegible',                     18),
    ('loss_reason', 'LINE_NOT_CONFIRMED',                  'Línea no confirmada',                   19)
ON CONFLICT (category, value) DO UPDATE SET active = true, updated_at = now();
