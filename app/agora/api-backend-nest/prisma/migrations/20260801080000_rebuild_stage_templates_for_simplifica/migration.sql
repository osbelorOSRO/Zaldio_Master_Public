-- Reemplaza por completo el árbol de stage_templates (era N8N: 68 filas,
-- nombres de etapa que ya no existen en ningún flujo real) por uno que
-- refleja los nodos reales de SIMPLIFICA — mismo mecanismo genérico de
-- stage-control.service.ts (WHERE stage_actual = $1 AND nuevo_stage = $2),
-- sin ningún cambio de código: solo datos. Diseñado en vivo con el usuario
-- 2026-08-01 ("gestión de etapas", Frente 1-C del alcance
-- simplifica/alcance_salida_n8n_contacto_lead_v1.md).
--
-- Granularidad: no se replica cada nodo interno de SIMPLIFICA (190+ entre
-- los 8 flujos) — se curan "checkpoints" con la misma granularidad que el
-- árbol anterior. 3 estados terminales se comparten entre todos los
-- flujos (cierre_exitoso/cierre_no_exitoso/derivacion_humana) en vez de
-- uno por flujo.
--
-- Nota operativa: cualquier hilo abierto que hoy esté parado en una etapa
-- N8N-era (ej. 'rut_factible') se queda sin opciones en este panel hasta
-- que avance por otra vía — no hay hilos así en este ambiente local, pero
-- sí podría haberlos en prod al aplicar este mismo cambio ahí.

DELETE FROM "stage_templates";

INSERT INTO "stage_templates"
  (stage_actual, nuevo_stage, posibles_match, tipo_respuesta, stage_route, posicion, activo, thread_flow, flow_order)
VALUES
  -- ── inicio ──────────────────────────────────────────────────────────
  ('inicio', 'conoce_ofertas',        'Cliente quiere conocer las ofertas disponibles antes de elegir trámite',            'Presenta oferta gancho y deja abierta la elección de trámite',                  'lista_opciones', 1, true, NULL, NULL),
  ('inicio', 'rut_temprano',          'Cliente entrega su RUT sin declarar trámite',                                       'Evalúa el RUT entregado y deja abierta la elección de trámite',                 'lista_opciones', 2, true, NULL, NULL),
  ('inicio', 'portabilidad_postpago', 'Cliente quiere portar número(s) con plan (postpago) desde otra compañía',          'Deriva al flujo de portabilidad postpago',                                      'lista_opciones', 3, true, NULL, NULL),
  ('inicio', 'portabilidad_prepago',  'Cliente quiere portar número(s) prepago desde otra compañía',                      'Deriva al flujo de portabilidad prepago',                                       'lista_opciones', 4, true, NULL, NULL),
  ('inicio', 'linea_nueva',           'Cliente quiere contratar línea(s) nueva(s), sin número propio',                    'Deriva al flujo de línea nueva',                                                'lista_opciones', 5, true, NULL, NULL),
  ('inicio', 'salto_prepago',         'Cliente ya es Movistar prepago y quiere contratar un plan por primera vez',        'Deriva al flujo de salto de prepago a plan',                                    'lista_opciones', 6, true, NULL, NULL),
  ('inicio', 'quejas_reclamos',       'Cliente tiene una consulta o reclamo comercial',                                   'Deriva al flujo de quejas y reclamos',                                          'lista_opciones', 7, true, NULL, NULL),
  ('inicio', 'consultas_tecnicas',    'Cliente tiene una consulta o problema técnico',                                    'Deriva directo a atención humana, fuera del alcance comercial de SIMPLIFICA',   'lista_opciones', 8, true, NULL, NULL),

  -- ── conoce_ofertas: 4 caminos posibles + escapes ───────────────────
  ('conoce_ofertas', 'portabilidad_postpago', 'Cliente acepta la oferta y quiere portar con plan (postpago)',      'Deriva al flujo de portabilidad postpago',        'lista_opciones', 1, true, NULL, NULL),
  ('conoce_ofertas', 'portabilidad_prepago',  'Cliente acepta la oferta y quiere portar prepago',                  'Deriva al flujo de portabilidad prepago',         'lista_opciones', 2, true, NULL, NULL),
  ('conoce_ofertas', 'linea_nueva',           'Cliente acepta la oferta y quiere una línea nueva',                 'Deriva al flujo de línea nueva',                  'lista_opciones', 3, true, NULL, NULL),
  ('conoce_ofertas', 'salto_prepago',         'Cliente acepta la oferta y quiere pasar de prepago a plan',         'Deriva al flujo de salto de prepago a plan',      'lista_opciones', 4, true, NULL, NULL),
  ('conoce_ofertas', 'derivacion_humana',     'Cliente objeta la oferta sin llegar a acuerdo',                     'Deriva a atención humana',                        'lista_opciones', 5, true, NULL, NULL),
  ('conoce_ofertas', 'cierre_no_exitoso',     'Cliente cancela o no le interesa ninguna oferta',                   'Cierra el hilo sin venta',                        'lista_opciones', 6, true, NULL, NULL),

  -- ── rut_temprano: mismo set que conoce_ofertas ─────────────────────
  ('rut_temprano', 'portabilidad_postpago', 'El RUT evaluado corresponde a un caso de portabilidad postpago',  'Deriva al flujo de portabilidad postpago',        'lista_opciones', 1, true, NULL, NULL),
  ('rut_temprano', 'portabilidad_prepago',  'El RUT evaluado corresponde a un caso de portabilidad prepago',   'Deriva al flujo de portabilidad prepago',         'lista_opciones', 2, true, NULL, NULL),
  ('rut_temprano', 'linea_nueva',           'El RUT evaluado corresponde a un caso de línea nueva',            'Deriva al flujo de línea nueva',                  'lista_opciones', 3, true, NULL, NULL),
  ('rut_temprano', 'salto_prepago',         'El RUT evaluado corresponde a un caso de salto de prepago a plan','Deriva al flujo de salto de prepago a plan',      'lista_opciones', 4, true, NULL, NULL),
  ('rut_temprano', 'derivacion_humana',     'El RUT evaluado no calza con ningún trámite automatizable',       'Deriva a atención humana',                        'lista_opciones', 5, true, NULL, NULL),
  ('rut_temprano', 'cierre_no_exitoso',     'El cliente no continúa tras evaluar el RUT',                      'Cierra el hilo sin venta',                        'lista_opciones', 6, true, NULL, NULL),

  -- ── consultas_tecnicas: handoff directo ─────────────────────────────
  ('consultas_tecnicas', 'derivacion_humana', 'Consulta o problema técnico, fuera de alcance comercial', 'Deriva directo a atención humana', 'lista_opciones', 1, true, NULL, NULL),

  -- ── portabilidad_postpago ────────────────────────────────────────────
  ('portabilidad_postpago',                'portabilidad_postpago_captura_datos', 'Cliente confirma trámite de portabilidad postpago',            'Solicita líneas, RUT y teléfono(s) a portar',            'lista_opciones', 1, true, 'portabilidad_postpago', 1),
  ('portabilidad_postpago',                'derivacion_humana',                    'Clasificación ambigua dentro del trámite',                      'Deriva a atención humana',                                'lista_opciones', 2, true, 'portabilidad_postpago', 1),
  ('portabilidad_postpago_captura_datos',  'portabilidad_postpago_evaluacion',     'Datos capturados, en espera de evaluación comercial',          'Solicita evaluación de RUT y línea(s) (Check 1 / Check 2)','lista_opciones', 1, true, 'portabilidad_postpago', 2),
  ('portabilidad_postpago_captura_datos',  'derivacion_humana',                    'No se pueden completar los datos requeridos',                  'Deriva a atención humana',                                'lista_opciones', 2, true, 'portabilidad_postpago', 2),
  ('portabilidad_postpago_evaluacion',     'portabilidad_postpago_oferta',         'Evaluación comercial favorable',                                'Presenta la oferta correspondiente',                      'lista_opciones', 1, true, 'portabilidad_postpago', 3),
  ('portabilidad_postpago_evaluacion',     'cierre_no_exitoso',                    'Evaluación comercial desfavorable (no elegible)',               'Cierra el hilo sin venta',                                'lista_opciones', 2, true, 'portabilidad_postpago', 3),
  ('portabilidad_postpago_evaluacion',     'derivacion_humana',                    'Evaluación con resultado ambiguo o técnico',                    'Deriva a atención humana',                                'lista_opciones', 3, true, 'portabilidad_postpago', 3),
  ('portabilidad_postpago_oferta',         'cierre_exitoso',                       'Cliente acepta la oferta',                                      'Cierra el hilo con venta, deriva a atención humana para formalizar', 'lista_opciones', 1, true, 'portabilidad_postpago', 4),
  ('portabilidad_postpago_oferta',         'cierre_no_exitoso',                    'Cliente cancela o rechaza definitivamente',                     'Cierra el hilo sin venta',                                'lista_opciones', 2, true, 'portabilidad_postpago', 4),
  ('portabilidad_postpago_oferta',         'derivacion_humana',                    'Cliente objeta o pide hablar con un ejecutivo',                 'Deriva a atención humana',                                'lista_opciones', 3, true, 'portabilidad_postpago', 4),

  -- ── portabilidad_prepago (mismo patrón) ──────────────────────────────
  ('portabilidad_prepago',               'portabilidad_prepago_captura_datos', 'Cliente confirma trámite de portabilidad prepago',            'Solicita líneas, RUT y teléfono(s) a portar',             'lista_opciones', 1, true, 'portabilidad_prepago', 1),
  ('portabilidad_prepago',               'derivacion_humana',                   'Clasificación ambigua dentro del trámite',                     'Deriva a atención humana',                                 'lista_opciones', 2, true, 'portabilidad_prepago', 1),
  ('portabilidad_prepago_captura_datos', 'portabilidad_prepago_evaluacion',     'Datos capturados, en espera de evaluación comercial',         'Solicita evaluación de RUT y línea(s) (Check 1 / Check 2)','lista_opciones', 1, true, 'portabilidad_prepago', 2),
  ('portabilidad_prepago_captura_datos', 'derivacion_humana',                   'No se pueden completar los datos requeridos',                 'Deriva a atención humana',                                 'lista_opciones', 2, true, 'portabilidad_prepago', 2),
  ('portabilidad_prepago_evaluacion',    'portabilidad_prepago_oferta',         'Evaluación comercial favorable',                               'Presenta la oferta correspondiente',                       'lista_opciones', 1, true, 'portabilidad_prepago', 3),
  ('portabilidad_prepago_evaluacion',    'cierre_no_exitoso',                   'Evaluación comercial desfavorable (no elegible)',              'Cierra el hilo sin venta',                                 'lista_opciones', 2, true, 'portabilidad_prepago', 3),
  ('portabilidad_prepago_evaluacion',    'derivacion_humana',                   'Evaluación con resultado ambiguo o técnico',                   'Deriva a atención humana',                                 'lista_opciones', 3, true, 'portabilidad_prepago', 3),
  ('portabilidad_prepago_oferta',        'cierre_exitoso',                      'Cliente acepta la oferta',                                     'Cierra el hilo con venta, deriva a atención humana para formalizar', 'lista_opciones', 1, true, 'portabilidad_prepago', 4),
  ('portabilidad_prepago_oferta',        'cierre_no_exitoso',                   'Cliente cancela o rechaza definitivamente',                    'Cierra el hilo sin venta',                                 'lista_opciones', 2, true, 'portabilidad_prepago', 4),
  ('portabilidad_prepago_oferta',        'derivacion_humana',                   'Cliente objeta o pide hablar con un ejecutivo',                'Deriva a atención humana',                                 'lista_opciones', 3, true, 'portabilidad_prepago', 4),

  -- ── linea_nueva (suma condiciones_envio antes del cierre) ────────────
  ('linea_nueva',                       'linea_nueva_captura_datos',      'Cliente confirma trámite de línea nueva',                      'Solicita RUT y cantidad de líneas nuevas',                 'lista_opciones', 1, true, 'linea_nueva', 1),
  ('linea_nueva',                       'derivacion_humana',              'Clasificación ambigua dentro del trámite',                     'Deriva a atención humana',                                 'lista_opciones', 2, true, 'linea_nueva', 1),
  ('linea_nueva_captura_datos',         'linea_nueva_evaluacion',         'Datos capturados, en espera de evaluación comercial',         'Solicita evaluación de habilitación (crédito/cantidad)',   'lista_opciones', 1, true, 'linea_nueva', 2),
  ('linea_nueva_captura_datos',         'derivacion_humana',              'No se pueden completar los datos requeridos',                 'Deriva a atención humana',                                 'lista_opciones', 2, true, 'linea_nueva', 2),
  ('linea_nueva_evaluacion',            'linea_nueva_oferta',             'Evaluación comercial favorable',                               'Presenta la oferta correspondiente',                       'lista_opciones', 1, true, 'linea_nueva', 3),
  ('linea_nueva_evaluacion',            'cierre_no_exitoso',              'Evaluación comercial desfavorable (no elegible)',              'Cierra el hilo sin venta',                                 'lista_opciones', 2, true, 'linea_nueva', 3),
  ('linea_nueva_evaluacion',            'derivacion_humana',              'Evaluación con resultado ambiguo, técnico o cantidad inelegible', 'Deriva a atención humana',                              'lista_opciones', 3, true, 'linea_nueva', 3),
  ('linea_nueva_oferta',                'linea_nueva_condiciones_envio',  'Cliente acepta la oferta',                                     'Solicita condiciones de envío del equipo/chip',            'lista_opciones', 1, true, 'linea_nueva', 4),
  ('linea_nueva_oferta',                'cierre_no_exitoso',              'Cliente cancela o rechaza definitivamente',                    'Cierra el hilo sin venta',                                 'lista_opciones', 2, true, 'linea_nueva', 4),
  ('linea_nueva_oferta',                'derivacion_humana',              'Cliente objeta o pide hablar con un ejecutivo',                'Deriva a atención humana',                                 'lista_opciones', 3, true, 'linea_nueva', 4),
  ('linea_nueva_condiciones_envio',     'cierre_exitoso',                 'Cliente acepta las condiciones de envío',                      'Cierra el hilo con venta, deriva a atención humana para formalizar', 'lista_opciones', 1, true, 'linea_nueva', 5),
  ('linea_nueva_condiciones_envio',     'cierre_no_exitoso',              'Cliente rechaza las condiciones de envío',                     'Cierra el hilo sin venta',                                 'lista_opciones', 2, true, 'linea_nueva', 5),
  ('linea_nueva_condiciones_envio',     'derivacion_humana',              'Cliente objeta las condiciones de envío',                      'Deriva a atención humana',                                 'lista_opciones', 3, true, 'linea_nueva', 5),

  -- ── salto_prepago (suma confirmacion_sim antes de la evaluación) ────
  ('salto_prepago',                    'salto_prepago_captura_datos',      'Cliente confirma trámite de salto de prepago a plan',          'Solicita RUT y número a confirmar',                        'lista_opciones', 1, true, 'salto_prepago', 1),
  ('salto_prepago',                    'derivacion_humana',                 'Clasificación ambigua dentro del trámite',                      'Deriva a atención humana',                                 'lista_opciones', 2, true, 'salto_prepago', 1),
  ('salto_prepago_captura_datos',      'salto_prepago_confirmacion_sim',   'Datos capturados, en espera de confirmación del chip/SIM',     'Solicita confirmación de chip/SIM activo',                 'lista_opciones', 1, true, 'salto_prepago', 2),
  ('salto_prepago_captura_datos',      'derivacion_humana',                 'No se pueden completar los datos requeridos',                  'Deriva a atención humana',                                 'lista_opciones', 2, true, 'salto_prepago', 2),
  ('salto_prepago_confirmacion_sim',   'salto_prepago_evaluacion',         'Chip/SIM confirmado',                                           'Solicita evaluación de RUT y línea (Check 1 / Check 2)',   'lista_opciones', 1, true, 'salto_prepago', 3),
  ('salto_prepago_confirmacion_sim',   'derivacion_humana',                 'Chip/SIM no disponible o no confirmable',                       'Deriva a atención humana',                                 'lista_opciones', 2, true, 'salto_prepago', 3),
  ('salto_prepago_evaluacion',         'salto_prepago_oferta',             'Evaluación comercial favorable',                                'Presenta la oferta correspondiente',                       'lista_opciones', 1, true, 'salto_prepago', 4),
  ('salto_prepago_evaluacion',         'cierre_no_exitoso',                'Evaluación comercial desfavorable (no elegible)',               'Cierra el hilo sin venta',                                 'lista_opciones', 2, true, 'salto_prepago', 4),
  ('salto_prepago_evaluacion',         'derivacion_humana',                'Evaluación con resultado ambiguo o técnico',                    'Deriva a atención humana',                                 'lista_opciones', 3, true, 'salto_prepago', 4),
  ('salto_prepago_oferta',             'cierre_exitoso',                   'Cliente acepta la oferta',                                      'Cierra el hilo con venta, deriva a atención humana para formalizar', 'lista_opciones', 1, true, 'salto_prepago', 5),
  ('salto_prepago_oferta',             'cierre_no_exitoso',                'Cliente cancela o rechaza definitivamente',                     'Cierra el hilo sin venta',                                 'lista_opciones', 2, true, 'salto_prepago', 5),
  ('salto_prepago_oferta',             'derivacion_humana',                'Cliente objeta o pide hablar con un ejecutivo',                 'Deriva a atención humana',                                 'lista_opciones', 3, true, 'salto_prepago', 5),

  -- ── temas recurrentes cortos: sin checkpoint intermedio ──────────────
  ('cambio_plan', 'cierre_exitoso',     'Cliente acepta cambiar de plan',            'Cierra el hilo con venta, deriva a atención humana para formalizar', 'lista_opciones', 1, true, 'cambio_plan', 1),
  ('cambio_plan', 'cierre_no_exitoso',  'Cliente cancela o rechaza el cambio de plan', 'Cierra el hilo sin venta',                                          'lista_opciones', 2, true, 'cambio_plan', 1),
  ('cambio_plan', 'derivacion_humana',  'Cliente objeta o pide hablar con un ejecutivo', 'Deriva a atención humana',                                        'lista_opciones', 3, true, 'cambio_plan', 1),

  ('reimpresion_chip', 'cierre_exitoso',    'Cliente completa la reimpresión del chip',       'Cierra el hilo, deriva a atención humana para formalizar', 'lista_opciones', 1, true, 'reimpresion_chip', 1),
  ('reimpresion_chip', 'cierre_no_exitoso', 'Cliente cancela la reimpresión del chip',        'Cierra el hilo sin gestión',                                'lista_opciones', 2, true, 'reimpresion_chip', 1),
  ('reimpresion_chip', 'derivacion_humana', 'Caso no resoluble por SIMPLIFICA',               'Deriva a atención humana',                                  'lista_opciones', 3, true, 'reimpresion_chip', 1),

  ('chip_activacion', 'cierre_exitoso',    'Cliente completa la activación del chip',   'Cierra el hilo, chip activado',                'lista_opciones', 1, true, 'chip_activacion', 1),
  ('chip_activacion', 'cierre_no_exitoso', 'Cliente cancela el proceso de activación',  'Cierra el hilo sin activar',                   'lista_opciones', 2, true, 'chip_activacion', 1),
  ('chip_activacion', 'derivacion_humana', 'No llega el SMS o el proceso falla',        'Deriva a atención humana',                     'lista_opciones', 3, true, 'chip_activacion', 1),

  -- ── quejas_reclamos: un solo stage, sin sub-categorías ───────────────
  ('quejas_reclamos', 'cierre_exitoso',                 'Reclamo o consulta resuelto',                    'Cierra el hilo, caso resuelto',            'lista_opciones', 1, true, 'quejas_reclamos', 1),
  ('quejas_reclamos', 'derivacion_humana',               'Caso no resoluble por SIMPLIFICA',               'Deriva a atención humana',                 'lista_opciones', 2, true, 'quejas_reclamos', 1),
  ('quejas_reclamos', 'quejas_reclamos_reclasificacion', 'Cliente en realidad quiere otro trámite',        'Vuelve a la clasificación inicial',        'lista_opciones', 3, true, 'quejas_reclamos', 1),
  ('quejas_reclamos_reclasificacion', 'inicio',          'Reclasificación', 'Vuelve al menú inicial de trámites', 'lista_opciones', 1, true, 'quejas_reclamos', 2);
