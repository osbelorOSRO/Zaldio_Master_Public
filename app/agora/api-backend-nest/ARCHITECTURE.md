# Arquitectura del backend NestJS

**Ultima actualizacion:** 2026-07-13
**Version del documento:** 2026-07-13.1

**Changelog de esta normalizacion:**

- sincronizada la matriz de cumplimiento con el estado descrito en las 12
  areas;
- corregidas referencias obsoletas que afirmaban que `architecture:check` no
  existia;
- normalizada el Area 12 distinguiendo tooling implementado, checks bloqueantes
  actuales, checks informativos y checks pendientes;
- depurado roadmap global para dejar solo acciones pendientes;
- actualizadas validaciones base con comandos reales de
  `architecture:check`;
- alineado el documento con el enforcement real de CI, hooks y checker para
  areas `10`, `11`, `12` y `13`;
- registrado `npm run ci:validate:full` como entrada estable desde
  `api-backend-nest` para reproducir localmente el job `ci-nest`;
- incorporada Area 13 sobre consistencia transaccional, concurrencia e
  idempotencia, basada en auditoria tecnica interna.
- registrada adopcion de E2E obligatorio para estadisticas/dashboard con
  filtros dinamicos sobre el rango canonico julio 2026.
- detallada deuda viva de Area 13 para `ThreadControlUseCase`, dedupe temporal
  y efectos post-commit pendientes.

Fecha de primera version: 2026-07-10.

Este documento es la referencia oficial y viva de arquitectura para
`api-backend-nest`. Reemplaza el criterio implicito disperso en codigo,
planes internos y memoria operativa. Si una regla de este documento y el
codigo existente no coinciden, el codigo existente se considera baseline
historico o deuda tolerada; codigo nuevo no debe ampliar esa desviacion.

Origen del programa de gobernanza:
`docs-internal/activos/PLAN_GOBERNANZA_ARQUITECTURA_BACKEND_NEST.md`.
Ese plan vive fuera del repo publico y contiene el porque, fases internas,
ADRs y estandares tecnicos. Este archivo es el artefacto versionado que se
consulta dia a dia antes de tocar backend.

Referencia documental oficial para Area 13:
`docs-internal/activos/AUDITORIA_BACKEND_CONSISTENCIA_TRANSACCIONAL_2026-07-11.md`.

## Como usar este documento

Antes de crear o modificar endpoints, controllers, DTOs, services,
repositories, migrations, processors o integraciones:

1. Identifica el area afectada.
2. Revisa la regla vigente y su alcance.
3. Si el codigo existente no cumple, no repliques la desviacion en codigo
   nuevo.
4. Si el cambio necesita una excepcion, registrala en "Registro de
   excepciones" antes de escalar el patron.
5. Si una regla no existe y el patron se va a repetir, agrega la regla antes
   de multiplicarlo.

Este documento no obliga a refactorizar todo el backend existente de una vez.
Obliga a que todo cambio nuevo respete las reglas vigentes, documente
excepciones y no aumente la deuda arquitectonica ya identificada.

## Estados de adopcion

Cada regla de este documento debe entenderse con uno de estos estados:

| Estado | Significado |
|---|---|
| Vigente | Ya aplica al backend y debe respetarse en codigo nuevo y modificado. |
| Parcial | Existe en parte del backend; codigo nuevo debe seguir la regla, codigo historico se migra por oportunidad. |
| Propuesto | Decision aceptada como direccion, pero todavia no obliga refactor ni tiene implementacion completa. |
| Excepcion | Desviacion permitida por razon concreta, con alcance y riesgo documentados. |
| Deuda tolerada | Codigo historico que no se debe replicar ni ampliar, pero que no bloquea cambios ajenos. |

Una regla propuesta pasa a vigente cuando existe patron implementado, alcance
definido y forma minima de validacion manual o automatica.

Ninguna excepcion o deuda tolerada es permanente por defecto. Todo caso
historico debe quedar identificado, asignado a una etapa de revision del area
correspondiente y con un criterio de salida: elevarlo a cumplimiento, acotarlo
como excepcion permanente mediante ADR, o retirarlo.

## Baseline actual

El backend actual no parte de cero. Estas reglas y piezas ya existen y siguen
vigentes:

- NestJS 11 + TypeScript strict.
- Prisma 7 con `prisma.config.ts`.
- Cambios de schema via Prisma Migrate; `db push` esta prohibido.
- `core/filters/http-exception.filter.ts` mapea errores HTTP y Prisma
  conocidos.
- `core/interceptors/logging.interceptor.ts` propaga `requestId`.
- `core/interceptors/transform.interceptor.ts` aplica envelope para rutas
  del panel cuando corresponde.
- `nestjs-pino` produce logs estructurados.
- `health/` expone `/ping` y `/ping/db`.
- Swagger existe, pero es condicional por `SWAGGER_ENABLED`.
- Guards diferenciados para panel, superadmin, N8N, callback N8N, Baileys,
  FCA y webhook Meta.
- Existen repositories en varios dominios; este es el patron preferido para
  fronteras de persistencia nuevas o ya separadas.
- `remunerations.policies.ts` ya contiene reglas puras de dominio.
- `meta-inbox` y `actor/pipelines` ya tienen cortes hacia services,
  use-cases y repositories.
- El mapa de rutas por consumidor existe en documentacion interna.
- Observabilidad con OpenTelemetry/Jaeger existe y debe mantenerse
  sanitizada.

## Matriz de cumplimiento

| Area | Baseline actual | Regla vigente | Propuesta nueva | Enforcement |
|---|---|---|---|---|
| APIs REST | Rutas sin versionado formal centralizado | No romper consumidores externos | `API-GOV-001` con `X-API-Version` | `architecture:check --area 1 --mode fail` en CI + pre-push (regla de header directo) |
| Rutas por consumidor | Mapa interno existente | Clasificar consumidor antes de cambiar ruta | Metadata/decorator por controller | `architecture:check --area 2 --mode fail` en CI + pre-push (sin baseline) |
| Controllers/DTOs | DTOs y guards en dominios principales | Controller valida y delega | Consumer metadata y checks de DTO/tags por consumidor | `architecture:check --area 3 --mode fail` en CI + pre-push (Prisma/SQL en controller + body inline sin DTO ya en fail); `@ApiTags` sigue pendiente |
| Services/use-cases/policies | Separacion parcial en dominios intervenidos | Nombrar reglas repetidas | Method role map por dominio | `architecture:check --area 4 --mode fail` en CI + pre-push (no mezclar DB+HTTP); tamano en info |
| Repositories/Prisma/SQL | 44 repositories; SQL raw y `pg` directos inventariados | Controllers nunca usan Prisma | Fronteras de persistencia por etapa | `architecture:check --area 5 --mode fail` en CI + pre-push (las 3 reglas en fail) |
| Prisma Migrate | Migrate vigente | No `db push`, no DDL runtime nuevo | Checklist drift/baseline | `architecture:check --area 6 --mode fail` en CI + pre-push |
| Integraciones/gateways | Gateways existentes + HTTP directo remanente | Frontera nombrada por integracion | Catalogo owner/timeout/error | `architecture:check --area 7 --mode fail` en CI + pre-push |
| Colas/processors | 6 queues, 6 processors, OTel parcial | Processor delega y job es contrato | Payloads tipados/versionables | `architecture:check --area 8 --mode fail` en CI + pre-push |
| Errores/observabilidad | Filtro, pino, OTel, envelope selectivo | Shape por consumidor y logs sanitizados | Matriz envelope/requestId | `architecture:check --area 9 --mode fail` en CI + pre-push |
| Auth/permisos | Guards por consumidor; permisos/roles en JWT | Endpoint declara consumidor/auth | Matriz consumer/guard/permiso; modelo de permisos jerarquico 3 niveles (propuesto, ver Area 10) | `architecture:check --area 10 --mode fail` en CI + pre-commit + pre-push; findings `info` siguen informativos |
| Testing | 145 unit specs, 5 e2e, coverage global | Test segun riesgo/capa | Contratos por consumidor/job; estadisticas/dashboard ya requiere E2E de filtros dinamicos | `architecture:check --area 11 --mode report` en CI + pre-push para inventario obligatorio y conteo informativo; escalado selectivo pendiente |
| Tooling | `architecture:check` existe; hooks de lint/seguridad activos | Automatizar solo baseline gobernado | Report/warn/fail gradual | `architecture:check --area 12 --mode fail` en CI + pre-commit + pre-push; `npm run ci:validate:full` replica el job `ci-nest` localmente |
| Consistencia transaccional | Flujos criticos inventariados; protecciones parciales por tx, `jobId`, `ON CONFLICT`, updates condicionales y Redis TTL | Declarar frontera de consistencia, idempotencia y recuperacion | Checks `info/warn` para patrones de riesgo y matriz por flujo | `architecture:check --area 13 --mode fail` en CI + pre-push sobre flujos criticos inventariados |

## Area 1 - Gobierno de APIs REST

**Regla vigente:** ninguna API consumida por mas de un sistema puede cambiar de
contrato de forma incompatible sin compatibilidad, deprecacion y plan de
migracion.

**Propuesta nueva:** `API-GOV-001: Versionado, compatibilidad y deprecacion
controlada de APIs REST`.

**Objetivo de gobierno:** que la evolucion de contratos REST sea explicita,
compatible y medible por consumidor. El backend no debe romper N8N, RAG, Meta,
bridges internos, healthchecks ni bundles de frontend ya servidos por cambiar
un contrato sin etapa de compatibilidad.

**Baseline actual identificado:**

- No hay versionado runtime centralizado de APIs.
- No hay uso de `enableVersioning()` de NestJS.
- No se detecta lectura de `X-API-Version` en controllers/services.
- Swagger usa version documental `1.0`, pero eso no equivale a versionado de
  contrato por consumidor.
- La compatibilidad se gobierna hoy manualmente por consumidor/ruta, apoyada en
  Area 2.
- Hay rutas externas congeladas por consumidor: N8N, RAG, Meta, infra y
  cross-service interno.
- Rutas panel son refactorizables solo con rollout coordinado backend+frontend
  y, cuando aplique, alias temporal para bundles SPA ya servidos.

**Decision propuesta:** el versionado sera por header HTTP, manteniendo estable
la URL:

```http
X-API-Version: 2
```

La resolucion de version debe ocurrir en una capa transversal centralizada:
decorator, guard, interceptor, pipe, resolver o servicio equivalente. Controllers
no leen ni parsean `X-API-Version`.

Una version deprecada debe responder con headers de deprecacion:

```http
Deprecation: true
Sunset: Tue, 30 Jun 2027 23:59:59 GMT
X-API-Version: 1
X-API-Latest-Version: 2
Link: </docs/migrations/v1-to-v2>; rel="deprecation"
```

**Alcance:**

- Aplica a APIs publicas o consumidas por mas de un sistema.
- Aplica a rutas panel cuando el frontend no pueda migrarse atomica y
  confiablemente.
- Aplica a rutas N8N, RAG, Meta, infra y cross-service interno.
- No obliga a versionar endpoints internos nuevos que tengan un unico
  consumidor controlado, salvo que su contrato vaya a persistir entre deploys.
- No aplica automaticamente a toda ruta existente; se activa cuando una ruta
  necesita evolucion incompatible o cuando un consumidor externo queda
  clasificado como contrato versionable.

**Cambios incompatibles:**

- Eliminar o renombrar campos.
- Cambiar tipos de datos.
- Cambiar estructura de respuesta.
- Cambiar semantica de campos existentes.
- Agregar campos obligatorios en request.
- Cambiar codigos HTTP previamente establecidos.
- Cambiar comportamiento funcional esperado por un consumidor.

**Cambios compatibles:**

- Agregar campos opcionales de respuesta.
- Agregar parametros opcionales con defaults compatibles.
- Corregir errores internos sin cambiar contrato observable.
- Ampliar validaciones solo si no rompe payloads validos historicos del
  consumidor.

**Reglas de implementacion futura:**

- La version vigente es la implementacion principal.
- Versiones anteriores se mantienen mediante adapters/transformers de entrada o
  salida, no duplicando toda la logica de negocio.
- La deprecacion debe tener fecha de sunset, version recomendada y documento de
  migracion.
- Antes de retirar una version debe verificarse ausencia de consumidores
  activos o aprobar formalmente su desconexion.
- Si una ruta es externa congelada, Area 2 define consumidor/owner y Area 1
  define como evoluciona el contrato.

**No permitido:**

- Leer `X-API-Version` directamente en controllers.
- Duplicar controllers completos por version como patron default.
- Eliminar version antigua sin `Deprecation`, `Sunset`, doc de migracion y
  verificacion de consumidores.
- Usar versionado por path (`/v1`, `/v2`) como patron nuevo sin ADR que
  justifique romper la decision de headers.
- Aplicar versionado global de NestJS si cambia rutas congeladas o comportamiento
  de consumidores externos.

**Deuda identificada por elevar a cumplimiento:**

- Crear ADR formal de `API-GOV-001` si esta decision se adopta para runtime.
- Definir componente central de resolucion de version.
- Definir metadata por endpoint: version vigente, versiones soportadas,
  versiones deprecadas, sunset y doc de migracion.
- Definir formato de documentacion de migracion por version.
- Definir como OpenAPI/export refleja versiones por header.
- Pilotear en una ruta panel no critica antes de aplicarlo a rutas externas.

**Estado:** propuesto para el runtime de versionado; vigente y automatizado
para la regla no negociable de "controllers no leen `X-API-Version`" (ver
Checks implementados). No hay runtime de versionado activo y su
implementacion no requiere refactor inmediato. La regla manual vigente para el
resto del area es no romper consumidores externos sin compatibilidad.

**Por que el runtime de versionado esta dormido (y no es deuda):**

El versionado por headers solo se justifica cuando existe un consumidor cuyo
ciclo de deploy no se puede coordinar con el del backend. Hoy, verificado
contra el mapa de consumidores de Area 2, ese caso no existe:

- N8N: instancia propia, mismo operador que el backend.
- RAG: repo propio dentro del mismo workspace.
- Meta: llama al backend con un contrato que Meta define (webhook); el
  backend no versiona lo que Meta envia.
- wa-backend/fb-backend/master runtime: internos, mismo stack, mismo deploy.

Todos los consumidores de rutas congeladas estan hoy bajo el mismo operador.
Por eso la estrategia vigente (migracion coordinada: cambiar las dos puntas en
la misma ventana de deploy, sin necesidad de servir dos versiones a la vez)
alcanza. Construir el resolver de versionado antes de tener este trigger seria
infraestructura especulativa.

**Criterio de activacion (releer esta seccion antes de decidir "no aplica"):**

Reevaluar `API-GOV-001` como prioridad real, no solo propuesta, en cuanto
ocurra cualquiera de estos casos:

- Se decide dar acceso a la API (o a un subconjunto de endpoints) a terceros
  externos que integran a su propio ritmo, sin control del operador sobre
  cuando actualizan su integracion.
- Aparece un consumidor cuyo deploy no puede coordinarse con el del backend
  (por contrato, por owner distinto, o por SLA de disponibilidad propio).
- Un cambio incompatible necesita convivir con la version anterior por un
  periodo, para un consumidor que hoy esta en la lista de "mismo operador"
  de arriba.

Si ninguno de estos casos aplica, el runtime de versionado sigue
correctamente en estado `propuesto` y no debe priorizarse.

**Etapas de adopcion:**

1. `API-F1-baseline`: confirmar rutas/consumidores que hoy no tienen versionado
   runtime y marcar contratos externos congelados.
2. `API-F2-ADR`: formalizar ADR de versionado por header y consecuencias.
3. `API-F3-resolver`: disenar resolver central de version y metadata de
   endpoint, sin controllers leyendo headers.
4. `API-F4-piloto`: aplicar a una ruta panel no critica con version actual y
   version anterior simulada/adaptada.
5. `API-F5-deprecacion`: agregar headers `Deprecation`, `Sunset`,
   `X-API-Latest-Version` y `Link` para versiones retirables.
6. `API-F6-checks`: despues del barrido completo y piloto, agregar checks para
   lectura directa del header y versiones deprecadas sin sunset.

**Criterios de salida:**

- Toda ruta versionada resuelve version fuera del controller.
- Version vigente y versiones soportadas estan declaradas.
- Versiones deprecadas emiten headers requeridos.
- Existe doc de migracion antes de sunset.
- Retiro de version requiere evidencia de consumidores o aprobacion formal.

**Checks implementados:**

- CI (`ci-cd-agora.yml`, job backend) ejecuta
  `npm run architecture:check -- --area 1 --mode fail` despues del lint. Falla
  si algun `*.controller.ts` lee `x-api-version`/`X-API-Version` directamente
  (`api-version-header-direct-read`, severidad `fail` en controllers).
- `pre-push` (`scripts/prepush-audit.sh`) corre el mismo comando localmente
  antes de permitir el push; bloquea con el mismo criterio que CI.
- `enableVersioning()` de NestJS sigue en `warn`, no en `fail`: su uso no rompe
  nada por si mismo, pero requiere verificar manualmente rutas externas
  congeladas (N8N, RAG, Meta, infra, cross-service) antes de adoptarlo.

**Checks pendientes:**

- Fallar si una version deprecada no declara `Sunset`.
- Advertir si una version antigua duplica logica de negocio en vez de usar
  adapter/transformer.

## Area 2 - Rutas por consumidor

**Regla vigente:** antes de cambiar una ruta se debe identificar su consumidor.
La compatibilidad se decide por consumidor, no por preferencia estetica del
path.

**Consumidores reconocidos:**

- `Panel`: frontend del mismo monorepo.
- `N8N`: workflows autenticados con `N8nAuthGuard`.
- `RAG`: repo externo que reutiliza token N8N.
- `Meta`: webhook configurado en Meta Platform.
- `Infra`: health checks y monitoreo.
- `Interno cross-service`: wa-backend, fb-backend, master runtime u otro
  servicio del stack.
- `Legacy/deprecada`: superficie sin consumidor vigente o en retiro.

**Alcance:**

- Rutas N8N, RAG, Meta e infra son congeladas salvo migracion coordinada.
- Rutas panel son refactorizables con rollout backend+frontend y alias
  temporal si hay bundles SPA ya servidos.
- Rutas cross-service son refactorizables solo cambiando consumidor y backend
  en el mismo rollout.

**Inventario inicial:**

El backend tiene 39 controllers. La clasificacion actual se infiere por guard,
prefijo y consumidor conocido:

| Consumidor | Baseline actual | Politica |
|---|---|---|
| Panel tenant/master | Controllers con `PanelJwtAuthGuard` o `MasterPanelJwtAuthGuard`: `api/panel/*`, `api/auth/*`, `api/roles`, `api/permisos`, `api/reportes`, `estadisticas`, `social-postings`, `stickers`, `api/master/*` | Refactorizable con rollout coordinado frontend+backend; alias temporal si cambia path usado por SPA |
| N8N | `meta-inbox/n8n/*`, `social-postings/n8n/*`, `media/upload-tts` | Congelada salvo migracion coordinada |
| RAG | subset de `meta-inbox/n8n/offer-events*` | Congelada salvo migracion multi-repo |
| Meta Platform | `webhooks/meta` GET/POST | Congelada salvo cambio en dashboard Meta y validacion coordinada |
| Infra | `ping`, `ping/db`, master `ping` | Congelada de facto para health checks |
| Interno cross-service | `internal/baileys/*`, `internal/fca/*`, `internal/master/usuarios/*`, rutas internas de `media` | Refactorizable solo cambiando productor/consumidor en el mismo rollout |
| Legacy/deprecada | `api/service-auth/service-token` segun mapa interno previo | Mantener solo con deprecacion o retirar tras verificar consumidores |

**Deuda identificada:**

- El mapa interno `docs-internal/activos/MAPA_RUTAS_POR_CONSUMIDOR.md` existe,
  pero esta desactualizado frente a prefijos actuales como `api/panel/offers`,
  `api/panel/remunerations`, `api/panel/integration-config`,
  `api/panel/facebook-settings`, `api/panel/thread-stages` y rutas master.
- La clasificacion vive por inferencia de guards/prefijos; no existe metadata
  versionada junto al controller.
- Algunos controllers tienen multiples consumidores por metodo
  (`media.controller.ts` mezcla Baileys, N8N y panel), por lo que la metadata
  final debe poder vivir a nivel de metodo, no solo de clase.
- `webhooks/meta` GET es publico por handshake de Meta; debe seguir marcado
  como excepcion explicita, no como endpoint publico accidental.

**Etapas de revision:**

1. `RUTAS-F1-inventario`: actualizar mapa por consumidor con los 39
   controllers actuales y prefijos reales.
2. `RUTAS-F2-metadata`: definir decorator/metadata `@ApiConsumer(...)` o
   equivalente para rutas nuevas.
3. `RUTAS-F3-check`: agregar check informativo de controllers sin consumidor
   clasificado.
4. `RUTAS-F4-enforcement`: subir el check a warning/fail solo cuando los
   controllers existentes esten clasificados.

**Criterio de salida:**

- Todo controller/ruta nueva declara consumidor.
- Toda ruta externa congelada tiene consumidor, owner operativo y politica de
  cambio.
- El mapa interno queda actualizado o reemplazado por metadata/check versionado.
- Los cambios de path requieren clasificacion previa y plan segun consumidor.

**No permitido:**

- Renombrar rutas con `N8nAuthGuard` o `MetaWebhookHmacGuard` sin alias y plan
  coordinado.
- Introducir prefijo global que afecte rutas externas congeladas.

**Estado:** parcial. La regla por consumidor esta vigente manualmente y ya
tiene check bloqueante (ver Checks implementados); falta metadata
versionada a nivel de decorator/metodo para reemplazar la inferencia por
guard/prefijo.

**Checks implementados:**

- `architecture-manifests/routes-by-consumer.json` es el contrato versionado
  por operacion HTTP. Declara archivo, controller, metodo, verbo, path, guards,
  consumidor, politica de cambio y owner operativo.
- CI (`ci-cd-agora.yml`, job backend) y `pre-push`
  (`scripts/prepush-audit.sh`) ejecutan
  `npm run architecture:check -- --area 2 --mode fail`, que compara el codigo
  Nest contra ese contrato. Falla ante operaciones nuevas sin clasificar,
  operaciones declaradas que desaparecen, drift de verbo/path/guards y
  excepciones publicas sin documentar.
- Esta area **no admite supresion por baseline**: al ser un contrato de
  compatibilidad, cualquier drift es bloqueante aunque el finding sea
  historico.
- `npm run architecture:routes:generate` solo se usa para reconstruir el
  inventario de trabajo. No reemplaza la revision humana de consumidor,
  politica y owner antes de commitear el manifiesto.

**Checks pendientes:**

- Inventariar controllers por guard/consumer con metadata versionada.
- Advertir controllers nuevos sin clasificacion de consumidor.

## Area 3 - Controllers, DTOs y contratos HTTP

**Regla vigente:** controllers validan, autentican, declaran contrato HTTP y
delegan. No contienen SQL, Prisma, clients externos ni reglas de negocio
reutilizables.

**Interfaz oficial:**

- DTOs para inputs de mutacion y query params no triviales.
- Guards para auth/autorizacion transversal.
- Services/use-cases para orquestacion.
- Swagger cuando el contrato sea publico, panel o integracion estable.

**Alcance:**

- Aplica a controllers panel, N8N, Meta, internal y master.
- Health checks pueden ser simples si no contienen negocio.
- Rutas externas pueden no usar envelope si el consumidor ya depende de otro
  shape.
- `@Req()` esta permitido para extraer `userPayload`, IP, user-agent o datos
  tecnicos de request; no debe convertirse en branching de negocio repetido.

**Inventario inicial:**

- 39 controllers.
- 96 archivos bajo `dto/`.
- No se detecto `PrismaService`, `$queryRaw` ni `$executeRaw` usado desde
  controllers.
- Un controller importa un tipo Prisma (`integration_type`) para tipar parametro
  de ruta; no ejecuta persistencia.
- `TransformInterceptor` esta aplicado en controllers panel/master principales,
  pero no en todos los controllers porque rutas externas/infra pueden tener
  shapes propios.
- `@Req()` se usa para usuario autenticado, IP, user-agent y auditoria de
  cambios administrativos.

**Deuda identificada:**

- Controllers sin `@ApiTags`: `internal-master-users.controller.ts` y
  `master-health.controller.ts`.
- `@Body()` no DTO en casos concretos (excepciones registradas, contrato
  externo definido fuera del repo, no flaggeadas por el check):
  - `webhooks/meta/meta.controller.ts`: `MetaWebhookPayload` interface externa.
  - `fca-config-internal.controller.ts`: `FcaStatusUpdate` type/interface.
- La regla de envelope por consumidor no esta formalizada; hoy depende de
  aplicar o no `TransformInterceptor`.
- La documentacion Swagger existe en muchas rutas, pero no hay check que obligue
  tags/operation/response en endpoints nuevos.

**Etapas de revision:**

1. `HTTP-F1-inventario`: mantener inventario de controllers sin `@ApiTags`,
   bodies no DTO y controllers sin `TransformInterceptor` por consumidor.
2. `HTTP-F2-contratos`: definir que rutas requieren DTO clase, que rutas pueden
   usar interface externa y como registrar excepciones.
3. `HTTP-F3-envelope`: definir matriz de envelope por consumidor.
4. `HTTP-F4-check`: Prisma/SQL en controller y `@Body()` inline/no DTO ya estan
   en `fail`; queda pendiente controller sin tag como info/warn y definir como
   registrar interfaces/types nombrados que el checker actual no detecta.

**Criterio de salida:**

- Todo endpoint nuevo declara contrato HTTP suficiente: DTO o excepcion
  documentada, guard/consumer y respuesta esperada.
- Mutaciones panel nuevas usan DTO clase validable.
- Rutas externas con body no DTO tienen razon y consumidor documentado.
- Controllers no importan Prisma para persistencia ni ejecutan SQL.
- Envelope queda decidido por consumidor, no por costumbre local.

**No permitido:**

- Importar `PrismaService` en controllers.
- Construir SQL en controllers.
- Leer headers de version directamente.
- Resolver permisos de negocio repetidos dentro del controller si deben vivir
  en guard o policy.

**Estado:** parcial/alto avance. La frontera controller-service esta
mayormente cumplida y ya tiene check bloqueante para el caso mas grave (ver
Checks implementados); faltan inventario formal de contratos, matriz de
envelope y check de `@ApiTags`.

**Checks implementados:**

- CI (`ci-cd-agora.yml`, job backend) y `pre-push`
  (`scripts/prepush-audit.sh`) ejecutan
  `npm run architecture:check -- --area 3 --mode fail`.
- Bloquea (`controller-persistence-access`, severidad `fail`) si un
  `*.controller.ts` importa `PrismaService` o usa `$queryRaw`/`$executeRaw`.
  Baseline actual: 0 findings.
- `body-without-dto-class` (`@Body()` con tipo inline, `Record<>` o
  `Partial<>`) **promovido a `fail` el 2026-07-10** (antes `warn`). Los 3
  casos conocidos ya tienen DTO clase real: `UpdateFcaSessionDto`
  (`PartialType(UpsertFcaSessionDto)`) en `fca-config.controller.ts`,
  `SendStickerDto` en `meta-inbox.controller.ts` (sticker), y uso directo de
  `N8nResultadoDto` -ya existia, no se usaba- en
  `social-postings-n8n.controller.ts`. Verificado con el check y con grep
  manual sobre `src/**/*.controller.ts`: 0 coincidencias reales antes de
  promover. Toda Area 3 esta ahora en `fail` sin ninguna regla en `warn`.
- Limite conocido del check: la regex solo detecta tipos inline
  (`Record<...>`, `Partial<...>`, `{ ... }`). No detecta un `@Body()` tipado
  con una `interface`/`type` con nombre propio sin validadores (ver
  `webhooks/meta/meta.controller.ts` y `fca-config-internal.controller.ts` en
  Deuda identificada) — esos son una categoria distinta, no cubierta por esta
  regla ni afectada por promoverla.

**Checks pendientes:**

- Controller nuevo sin `@ApiTags`: info/warn.

## Area 4 - Services, use-cases y policies

**Regla vigente:** un service puede orquestar, pero no debe convertirse en un
objeto que mezcle command, query, policy, mapper, SQL, adapters externos y
response shaping sin frontera.

**Cuándo extraer policy/use-case/helper:**

- La regla protege dinero, permisos, estados o integraciones.
- La condicion aparece en mas de un metodo.
- Se necesita test sin Prisma.
- El metodo mezcla calculo, persistencia, mapeo y side effects.

**Alcance:**

- Aplica a codigo nuevo.
- Codigo existente puede mantenerse si no se toca.
- Cuando se toque un metodo con mezcla de roles, no se debe ampliar la mezcla.

**Inventario inicial:**

- 88 archivos `*.service.ts`.
- 2 use-case services explicitos:
  - `meta-inbox/services/thread-control-usecase.service.ts`
  - `meta-inbox/services/thread-assignment-usecase.service.ts`
- 1 archivo de policies explicito:
  - `remunerations/remunerations.policies.ts`
- Services grandes por linea de codigo:
  - `remunerations.service.ts` (~3422 lineas)
  - `master-tenants.service.ts` (~875)
  - `message-send.service.ts` (~799)
  - `incoming-message-persistence.service.ts` (~641)
  - `thread-assignment-usecase.service.ts` (~462)
  - `thread-query.service.ts` (~453)
  - `thread-control-usecase.service.ts` (~445)
  - `users.service.ts` (~432)
  - `meta-inbox.service.ts` (~407)

El tamano no es por si solo una violacion. Es senal para revisar mezcla de
roles, invariantes y testabilidad.

**Patrones ya validos:**

- `remunerations.policies.ts`: reglas puras para lifecycle, secuencia y
  elegibilidad.
- `ThreadControlUseCase`: comandos de control de thread, eventos y
  notificaciones.
- `ThreadAssignmentUseCase`: claim/release/assign manual y automatico.
- `ThreadQueryService`: lecturas, cache y resolucion de threads.
- `MetaInboxService`: facade/orquestador hacia subservicios de meta-inbox.
- Services de actor pipelines usan repositories/gateways en varios puntos.

**Deuda identificada:**

- `remunerations.service.ts` sigue siendo grande aunque ya delega persistencia
  a repository y reglas importantes a policies. Requiere revision por subdominio
  antes de nuevas extracciones.
- `master-tenants.service.ts` concentra lifecycle de tenant, runtime admin,
  provisioning y audit log. Requiere mapa de comandos y estados antes de
  separarlo.
- `message-send.service.ts` mezcla preparacion/envio de mensajes, integraciones
  Baileys/Meta, persistencia via repository, websocket y decisiones de canal.
- `incoming-message-persistence.service.ts` mezcla persistencia de mensajes,
  notificaciones websocket y coordinacion con meta-inbox/leads.
- `TransitionRulesService` y `DelegationGateService` tienen queries en service;
  ver `EXC-003`.

**Etapas de revision:**

1. `SVC-F1-method-map`: para cada service grande tocado, crear mapa de metodos
   clasificados como command, query, policy/calculation, mapper, adapter o
   state transition.
2. `SVC-F2-invariants`: nombrar invariantes protegidos por el service
   (estado, permisos, dinero, integraciones, idempotencia).
3. `SVC-F3-extraction-plan`: decidir si conviene extraer policy, use-case,
   mapper, repository o gateway. No extraer solo por line count.
4. `SVC-F4-tests`: agregar characterization o unit tests en la frontera correcta
   antes de mover comportamiento.

**Criterio de salida:**

- Codigo nuevo no agrega roles mezclados a un service grande sin etapa.
- Toda regla de negocio repetida o critica queda como policy/use-case/helper
  nombrado.
- Toda extraccion conserva contrato HTTP y comportamiento observable.
- Services nuevos declaran rol principal: command/use-case, query, policy,
  adapter, mapper o facade.

**Estado:** parcial. Hay patrones validos en `remunerations`, `meta-inbox` y
actor pipelines; la deuda queda inventariada para revision por etapas.

**Checks implementados:**

- CI (`ci-cd-agora.yml`, job backend) y `pre-push`
  (`scripts/prepush-audit.sh`) ejecutan
  `npm run architecture:check -- --area 4 --mode fail`.
- Bloquea (`service-mixes-db-and-http`, severidad `fail` desde 2026-07-10,
  antes `warn`) si un `*.service.ts` mezcla persistencia
  (`PrismaService`/`$queryRaw`/`$executeRaw`) y cliente HTTP
  (`axios`/`fetch`/`HttpService`) en el mismo archivo. Verificado con el check
  y con recorrido manual de los 88 `*.service.ts`: 0 casos reales antes de
  promover.
- `large-service-review` se mantiene en `info` a proposito y no se promueve:
  el tamano por si solo no es una violacion, solo senal de revision al tocar
  el archivo (ver Inventario inicial).

**Checks pendientes:**

- Check informativo de services nuevos sin rol declarado cuando exista metadata
  o convencion.

## Area 5 - Repositories, Prisma y SQL raw

**Regla vigente:** Prisma, SQL raw y acceso directo a `pg` pertenecen a
repositories o servicios de infraestructura claramente justificados.
Controllers no acceden a Prisma ni ejecutan SQL.

**Objetivo de gobierno:** toda persistencia debe tener una frontera trazable:
repository de dominio, servicio de infraestructura o excepcion registrada con
etapa de salida.

**Uso permitido de SQL raw:**

- Prisma query builder no expresa bien la consulta.
- Hay razon de performance, agregacion, CTE o window function.
- Los parametros se pasan de forma segura.
- El metodo repository nombra la consulta o decision.
- La consulta queda asociada a una intencion de negocio o infraestructura, no a
  un bloque anonimo dentro de un service.

**Baseline actual identificado:**

- Existen 44 archivos `*.repository.ts`.
- No se detecta `PrismaService`, `$queryRaw` ni `$executeRaw` desde
  controllers.
- `PrismaService` directo en services aparece en 3 casos, los 3 permanentes
  por diseno (ver `EXC-004`; eran 5 hasta 2026-07-10:
  `meta-inbox-schema.service.ts` fue eliminado -ver Area 6- y
  `actor-events.service.ts` se resolvio extrayendo `ActorEventsRepository`):
  - `database/prisma/prisma.service.ts`: infraestructura Prisma tenant y smoke
    check `SELECT 1`.
  - `master/master-prisma.service.ts`: infraestructura Prisma master y smoke
    check `SELECT 1`.
  - `health/health.service.ts`: healthcheck via Terminus
    (`PrismaHealthIndicator.pingCheck` exige la instancia directa).
- SQL raw dentro de repositories es uso esperado cuando cumple la regla de
  parametrizacion e intencion explicita.
- SQL raw fuera de repositories: cerrado 2026-07-10, ver `EXC-003` (resuelta)
  y `EXC-004` (permanente).
- El modulo master usa una frontera especial basada en `pg`:
  `master/master-database.service.ts` encapsula el pool fijo a
  `MASTER_DATABASE_URL`. **Resuelto 2026-07-10** (ver `EXC-001`): las 36
  queries que antes vivian directo en `master-tenants.service.ts`,
  `master-auth-bootstrap.service.ts` y `master-audit-log.service.ts` ahora
  pasan por repository (`MasterTenantsRepository`,
  `MasterAuthBootstrapRepository`, `MasterAuditLogRepository`);
  `master-tenant-provisioning.service.ts` pasa por
  `TenantDatabaseProvisioningGateway` (gateway, no repository — abre
  conexiones `pg.Client` efimeras a DBs que el propio flujo crea, no a la DB
  fija del master). Esta frontera no es patron aceptado para modulos tenant.

**Alcance:**

- Aplica a persistencia nueva y cambios sustantivos en persistencia existente.
- Dominios con repositories existentes deben seguir usando esa frontera.
- Servicios historicos con SQL raw no se cierran como "historicos"; quedan
  identificados con etapa, responsable tecnico futuro y criterio de salida.
- El master puede conservar `pg` directo solo dentro de la frontera master
  registrada; cualquier uso nuevo fuera de master requiere ADR o migracion a
  repository/Prisma.

**Deuda identificada por elevar a cumplimiento:**

- Mantener inventario continuo de nuevos repositories, SQL raw y accesos
  directos a infraestructura.
- Clasificar cualquier nueva excepcion propuesta antes de permitirla.
- Estandarizar uso de `TransactionClient` en repositories que participan en
  transacciones abiertas por services/use-cases.

**Historial de deuda resuelta:**

- `actor-events.service.ts`: **resuelto 2026-07-10** — persistencia de
  `event_history` movida a `ActorEventsRepository`.
- `transition-rules.service.ts`: **resuelto 2026-07-10** — query movida a
  `TransitionRulesRepository`.
- `delegation-gate.service.ts`: **resuelto 2026-07-10** — toda persistencia
  movida a `DelegationGateRepository`.
- `master-*` con `this.db.query(...)` / `pg.Client` directo: **resuelto
  2026-07-10** — separado en repositories (`MasterTenantsRepository`,
  `MasterAuthBootstrapRepository`, `MasterAuditLogRepository`) y gateway
  (`TenantDatabaseProvisioningGateway`). Los 4 items originales de esta
  seccion estan cerrados.

**No permitido:**

- Crear nuevo SQL raw disperso dentro de controllers.
- Usar SQL raw como atajo cuando ya existe repository del dominio.
- Crear repositorios genericos que no nombren una frontera real.
- Importar `pg` en modulos tenant o panel comunes.
- Agregar `PrismaService` directo en un service de dominio sin actualizar esta
  seccion y asignar etapa de salida.

**Estado:** parcial/alto avance. La regla ya se cumple en controllers; SQL raw
fuera de repositories quedo inventariado/resuelto o reclasificado como excepcion
permanente; la frontera `pg` del master ya fue separada en repositories/gateway
y las reglas cerradas estan en `fail`. Lo pendiente es mantenimiento del
inventario, clasificacion de nuevas excepciones y estandarizacion de
`TransactionClient`.

**Checks implementados:**

- CI (`ci-cd-agora.yml`, job backend) y `pre-push`
  (`scripts/prepush-audit.sh`) ejecutan
  `npm run architecture:check -- --area 5 --mode fail`.
- Las 3 reglas del area estan en `fail` (`raw-sql-outside-repository` y
  `pg-outside-master-boundary` promovidas de `warn` el 2026-07-10; ninguna
  reglas queda en `warn`):
  - `prisma-in-controller`: controller que importa `PrismaService`.
  - `raw-sql-outside-repository`: `$queryRawUnsafe`/`$executeRawUnsafe` fuera
    de `*.repository.ts`/`/repositories/` y fuera de
    `REGISTERED_RAW_SQL_EXCEPTIONS` (`config.mjs`, 5 archivos = `EXC-003`).
  - `pg-outside-master-boundary`: `import ... from 'pg'` fuera de
    `src/master/` o `src/database/`.
- Verificado antes de promover, con el check y con grep manual: ~180 usos de
  `$queryRawUnsafe`/`$executeRawUnsafe` en el repo, todos dentro de
  repository o excepcion registrada; los 4 usos de `pg` directo, todos dentro
  de `src/master/`/`src/database/`. 0 violaciones reales.

**Historial de adopcion del area:**

4. `PERSIST-F4-checks`: checks automaticos ya implementados; Prisma en
   controller, SQL raw fuera de repository y `pg` fuera de
   master/provisioning ya no viven como tarea pendiente de adopcion.
5. `PERSIST-F5-enforcement`: la promocion de warnings a `fail` ya fue aplicada
   para las reglas cerradas del area.

**Etapas pendientes:**

1. `PERSIST-F1-inventario`: mantener inventario de repositories, services con
   `PrismaService`, SQL raw fuera de repositories y uso directo de `pg`.
2. `PERSIST-F2-fronteras`: clasificar cada acceso directo como repository,
   infraestructura, master/provisioning o excepcion temporal.
3. `PERSIST-F3-transacciones`: estandarizar cuando un repository recibe
   `TransactionClient` y donde se abre/cierra la transaccion.

**Criterios de salida:**

- Todo nuevo acceso a datos vive en repository o infraestructura registrada.
- Todo SQL raw nuevo tiene metodo nombrado, parametros seguros y razon
  documentable.
- Nuevas excepciones tienen ticket/etapa de revision o ADR antes de aceptarse.
- `pg` permanece limitado a master/provisioning registrado.
- No se agregan excepciones marcadas solo como "historicas" sin plan de
  revision.

**Checks pendientes:**

- Repository nuevo sin nombre de dominio claro: revision obligatoria.

## Area 6 - Prisma Migrate y schema

**Regla vigente:** los cambios de schema se gestionan con Prisma Migrate.
`db push` esta prohibido.

**Objetivo de gobierno:** que el estado de la base sea reproducible desde el
repo, auditable por migraciones versionadas y recuperable ante drift de
produccion sin editar la DB "a mano" como solucion invisible.

**Alcance:**

- Aplica a tenant y master.
- Aplica a schema, migrations y cambios que dependan de columnas/tablas nuevas.
- Prisma 7 debe ejecutarse en contexto con `node_modules` y `prisma.config.ts`
  valido.
- Tenant usa `prisma/schema.prisma` y `prisma/migrations/**`.
- Master usa `prisma/master/schema.prisma`, `prisma.master.config.ts` y
  `prisma/master/migrations/**`.

**Baseline actual identificado:**

- Existen 41 migraciones tenant versionadas.
- Existe 1 migracion master versionada (`prisma/master/migrations/0_init`).
- Prisma 7 esta configurado mediante `prisma.config.ts`; la URL no vive en el
  bloque `datasource` del schema.
- Produccion ejecuta `prisma migrate deploy` como paso separado antes del
  restart del backend.
- Hay migraciones recientes de baseline/normalizacion historica con
  `IF NOT EXISTS`, `DROP CONSTRAINT IF EXISTS` y bloques idempotentes para
  soportar prod con drift.
- **Resuelto 2026-07-10**: `meta-inbox-schema.service.ts` (DDL runtime que
  corria en cada boot vía `MetaInboxService.onModuleInit`) y los 3 metodos
  `ensure*` de `settings.repository.ts` (DDL runtime en cada request de
  settings) fueron eliminados. El DDL (CREATE TABLE/ALTER TABLE/CREATE INDEX)
  ya estaba cubierto por migraciones reales (`0_init`,
  `20260709211856_baseline_meta_inbox_schema`,
  `20260710020819_threads_domain_refactor`), verificado tabla por tabla
  contra `schema.prisma` antes de borrar. El backfill/seed de datos que
  coexistia con el DDL (poblar `thread_events`/`thread_messages`/`threads`
  desde la tabla legacy `n8n_message_sessions`, ya sin escrituras; seed de
  `thread_assignment_settings`) se porto a una migracion de datos real:
  `20260710030000_backfill_meta_inbox_legacy_data`, aplicada con `prisma
  migrate deploy` (no `migrate dev`, que pedia reset por drift de checksum en
  dos migraciones previas modificadas post-aplicacion — ver Area 6, nota
  sobre `migrate dev` vs `migrate deploy`). Verificado antes de aplicar, con
  `BEGIN...ROLLBACK` contra la DB real de dev: 0 filas nuevas en los 4
  backfills (ya estaban aplicados de antes), pero **305 filas afectadas por
  el `UPDATE` final de recalculo de `last_message_*`** — ese UPDATE no era
  inerte, tocaba `updated_at` de threads en cada boot sin condicion (bug
  real, no solo deuda cosmetica); ahora corre una sola vez.

**Regla para drift/baseline:**

- Migraciones forward-only son el default.
- Migraciones de baseline, recuperacion de drift o normalizacion historica
  pueden usar `IF NOT EXISTS` y constraints protegidas cuando produccion ya
  tenga parte del schema.
- Todo PR que toque `prisma/migrations/**` debe explicar si asume DB limpia,
  prod con drift o compatibilidad historica.
- Si una migracion falla en prod, la recuperacion debe quedar en runbook o
  migracion nueva. `migrate resolve` solo registra el estado de Prisma; no
  reemplaza la correccion del SQL.
- Los cambios destructivos (`DROP COLUMN`, `DROP TABLE`, constraints mas
  estrictas, cambios de tipo) requieren plan de compatibilidad/backfill y
  verificacion de consumidores antes de deploy.
- Los backfills deben ser idempotentes cuando puedan ejecutarse contra bases
  con datos historicos.
- **`migrate dev` vs `migrate deploy` cuando hay checksum drift:** si una
  migracion ya aplicada fue editada despues (ej. para agregar idempotencia
  defensiva), `prisma migrate dev` detecta el checksum distinto y solo ofrece
  `migrate reset` (borra la base) como salida. **Nunca usar `migrate reset`
  en una base con datos reales.** `prisma migrate deploy` (el mismo comando
  que corre CI/CD en prod) no hace ese chequeo de drift interactivo: aplica
  las migraciones pendientes sin tocar el historial ya aplicado. Para aplicar
  una migracion nueva localmente cuando ya existe drift de checksum, usar
  `deploy`, no `dev`.

**Regla para DDL runtime:**

- DDL runtime nuevo esta prohibido como camino normal.
- DDL runtime existente debe estar inventariado con razon, alcance y etapa de
  retiro.
- Si se mantiene como herramienta operacional, debe quedar aislado de flujos
  normales de request y documentado como excepcion.
- `meta-inbox-schema.service.ts` y las 3 funciones `ensure*` de
  `settings.repository.ts` **retirados 2026-07-10** (ver Baseline actual
  identificado arriba).
- `master-tenant-provisioning.service.ts` → **resuelto 2026-07-10**: el DDL
  (bootstrap de `_prisma_migrations` en una DB de tenant recien creada) se
  movio a `TenantDatabaseProvisioningGateway` (ver `EXC-001`, Area 5) y
  quedo registrado como excepcion permanente en el baseline, con razon
  documentada. No queda deuda de DDL runtime sin inventariar.

**Regla para schema:**

- `schema.prisma` debe reflejar la realidad de la DB productiva.
- Todo modelo nuevo requiere migracion versionada.
- No se agregan modelos solo para satisfacer TypeScript si la tabla no tiene
  estrategia clara de creacion/migracion.
- Cambios de defaults, indices, uniques y relaciones se consideran contrato de
  datos y deben revisarse igual que columnas nuevas.

**No permitido:**

- `db push`.
- DDL runtime nuevo como sustituto permanente de migration.
- Resolver produccion editando la DB sin dejar migracion o runbook.
- Editar migraciones ya aplicadas en produccion salvo caso excepcional de
  recuperacion documentada antes de que el commit quede como baseline del repo.
- Crear tablas por service en runtime y luego solo reflejarlas en
  `schema.prisma`.
- Mezclar migraciones tenant y master sin declarar el destino.

**Estado:** vigente para Prisma Migrate y para DDL runtime (ambas reglas en
`fail`, ver Checks implementados); parcial en runbooks y nota formal de
drift/baseline en PRs.

**Checks implementados:**

- CI (`ci-cd-agora.yml`, job backend) y `pre-push`
  (`scripts/prepush-audit.sh`) ejecutan
  `npm run architecture:check -- --area 6 --mode fail`.
- Bloquea `db-push-detected` (uso de `prisma db push`/`db push` en cualquier
  archivo versionable) — 0 casos hoy.
- Bloquea `runtime-ddl-detected` (`CREATE|ALTER|DROP TABLE` en `src/`)
  **promovido a `fail` el 2026-07-10** (antes `warn`). Unico caso existente
  (`tenant-database-provisioning.gateway.ts`) esta baselineado con razon
  documentada (bootstrap de tenant nuevo, ver `EXC-001`); cualquier DDL
  runtime nuevo no inventariado bloquea.

**Checks pendientes:**

- Ninguno adicional cerrado como check nuevo por ahora; lo pendiente del area
  sigue en runbooks, clasificacion y documentacion operativa, no en reglas
  nuevas de `architecture:check`.

**Historial de adopcion del area:**

4. `DB-F4-retirar-runtime-ddl`: **hecho 2026-07-10** para
   `meta-inbox-schema.service.ts`, `settings.repository.ts` y
   `master-tenant-provisioning.service.ts` (ver Baseline actual
   identificado). Sin deuda remanente de DDL runtime no inventariado.
5. `DB-F5-checks`: **hecho 2026-07-10** — `db push` y DDL runtime nuevo en
   `fail`, en CI y pre-push.

**Etapas pendientes:**

1. `DB-F1-inventario`: listar migraciones tenant/master, modelos declarados y
   todo DDL runtime existente.
2. `DB-F2-clasificacion`: separar cambios normales, baseline historico,
   backfill, drift recovery, master provisioning y DDL runtime.
3. `DB-F3-runbooks`: documentar recuperacion de fallos de migrate, uso de
   `migrate resolve`, prerequisitos como `uuid-ossp` y comandos Docker/Prisma
   por entorno.

**Criterios de salida:**

- Una DB nueva puede construirse desde migraciones versionadas.
- Una DB productiva con drift conocido puede converger mediante migraciones o
  runbook documentado.
- No hay DDL runtime nuevo fuera de excepciones registradas.
- Todo modelo Prisma tiene estrategia clara de creacion y evolucion.
- Master y tenant mantienen schemas/migraciones separados.

## Area 7 - Integraciones externas y gateways

**Regla vigente:** toda integracion externa debe tener frontera nombrada. La
logica de dominio no debe depender de detalles del cliente externo.

**Objetivo de gobierno:** que cada dependencia externa tenga owner, contrato,
configuracion, timeout, manejo de errores y politica de logging claros. El
dominio consume una interface/gateway; no decide detalles de transporte,
headers, tokens ni shape externo salvo en adapters.

**Integraciones reconocidas:**

- Meta Graph API.
- N8N.
- Baileys / wa-backend.
- Facebook Messenger bridge: `fb-backend` y `fb-go` (FCA/MQTT).
- Vault.
- Redis.
- MinIO.
- WebSocket notifier.
- OpenTelemetry.

**Baseline actual identificado:**

- Gateways/interfaces existentes:
  - `VAULT_GATEWAY` / `IVaultGateway`.
  - `MINIO_GATEWAY` / `IMinioGateway`.
  - `MESSAGE_GATEWAY` / `IMessageGateway` para Baileys/WhatsApp.
  - `META_GRAPH_GATEWAY` / `IMetaGraphApiGateway`.
  - `WEBSOCKET_NOTIFIER_GATEWAY` / `IWebsocketNotifierGateway`.
  - `META_INBOX_GATEWAY` y `THREAD_GATEWAY` como fronteras internas de dominio.
- Clientes externos encapsulados en services nombrados:
  - `auth/vault.service.ts` y `master/master-vault.service.ts`.
  - `minio/minio.service.ts` y `master/master-minio.service.ts`.
  - `baileys/baileys-sender.service.ts`.
  - `fca/fca-sender.service.ts`: cliente Nest hacia `fb-backend`; `fb-backend`
    actua como bridge hacia `fb-go`/MQTT.
  - `meta-inbox/services/meta-graph-api.service.ts`.
  - `websocket-notifier/websocket-notifier.service.ts`.
- Llamadas HTTP directas remanentes:
  - `actor/pipelines/msg-delegation.processor.ts` y
    `thread-msg-delegation.processor.ts` llaman webhooks N8N con `axios`.
  - `actor/pipelines/service-availability.service.ts` hace precheck HTTP.
  - `master/master-runtime-admin.service.ts` y
    `master/master-tenant-users.service.ts` usan `fetch` para operaciones
    runtime/admin cross-service.
- Redis aparece en rate limiter, BullMQ/cache y healthcheck; se gobierna como
  infraestructura compartida, no como gateway de dominio.
- OpenTelemetry esta centralizado en `tracing.ts` y compose/collector; no debe
  contaminar reglas de negocio.

**Alcance:**

- Aplica a integraciones nuevas y a cambios significativos en existentes.
- Si un dominio ya tiene interface/gateway, se debe usar.
- Aplica tambien a servicios internos del stack cuando cruzan proceso o
  contenedor: wa-backend, fb-backend, fb-go, websocket, N8N,
  master/tenant runtime.
- La frontera puede ser gateway, client, notifier, sender o adapter, pero debe
  tener nombre explicito y estar registrada.

**Reglas de integracion:**

- Toda integracion nueva declara: owner, variables de entorno requeridas,
  headers/tokens, timeout, politica de reintento, shape de error y datos
  sensibles que no se loggean.
- Los tokens y secretos se obtienen por `ConfigService`, Vault/runtime secrets o
  frontera equivalente; no se leen de forma dispersa desde services de dominio.
- Los errores externos se traducen en errores de aplicacion o resultado
  controlado en la frontera, no en controllers.
- Los payloads externos se transforman en DTOs/contratos internos antes de
  entrar al dominio cuando el shape externo no sea trivial.
- Si una integracion ya tiene package de contratos (`@agora/contracts/*`), debe
  usarse para payloads cross-service.

**No permitido:**

- Duplicar cliente externo en varios services.
- Mezclar response parsing externo con reglas de negocio sin adapter.
- Loggear secretos, tokens o payloads sensibles.
- Crear `axios`/`fetch` nuevo dentro de controllers o services de dominio sin
  frontera registrada.
- Construir URLs internas o headers de autenticacion en multiples lugares para
  la misma integracion.
- Swallow de errores criticos sin log estructurado y sin decision explicita de
  tolerancia.

**Deuda identificada por elevar a cumplimiento:**

- N8N outbound desde processors debe revisarse como `N8nDelegationGateway` o
  client equivalente, con contrato de payload y error.
- `FcaSenderService` es frontera nombrada hacia `fb-backend`, pero aun no
  expone interface/token de inyeccion equivalente a `MESSAGE_GATEWAY`; revisar
  si conviene formalizar `FCA_GATEWAY`.
- La cadena `Nest -> fb-backend -> fb-go -> MQTT/Meta` debe quedar catalogada
  como bridge interno completo, con ownership y contratos por salto.
- Servicios master con `fetch` deben clasificarse como runtime admin gateway o
  cross-service client, no quedar como HTTP suelto.
- `service-availability.service.ts` debe quedar registrado como health/precheck
  gateway con timeout y tolerancia documentados.
- Falta catalogo unico de integraciones con env vars, secretos, timeouts y
  consumers.

**Estado:** parcial. Hay interfaces en varios puntos criticos, pero falta
catalogo oficial. El enforcement mecánico ya está activo (ver Checks implementados); lo
pendiente es catalogo/contrato formal por integracion, no la deteccion de
clientes HTTP sueltos.

**Checks implementados:**

- CI (`ci-cd-agora.yml`, job backend) y `pre-push`
  (`scripts/prepush-audit.sh`) ejecutan
  `npm run architecture:check -- --area 7 --mode fail`.
- Bloquea (`direct-http-client-outside-gateway`, severidad `fail` desde
  2026-07-10, antes `warn`) cualquier archivo con `axios`/`fetch`/`HttpService`
  que no este dentro de la lista de fronteras permitidas
  (`ALLOWED_CLIENT_BOUNDARIES` en `area-07-integrations.mjs`: los services
  `*sender.service.ts`, `meta-graph-api.service.ts`,
  `websocket-notifier.service.ts`, `master-runtime-admin.service.ts`,
  `master-tenant-users.service.ts`, `service-availability.service.ts`, y
  cualquier `*.processor.ts`). Verificado con el check y con grep manual
  antes de promover: los 9 archivos que usan cliente HTTP directo hoy ya
  estan dentro de esa lista. 0 violaciones reales.
- `integration-auth-header` (headers `Bearer`/`x-internal-token`/`x-api-key`
  detectados) queda en `info` a proposito y no se promueve: no es una
  violacion, es un recordatorio de "aca hay un secreto en transito, revisar
  redaction/owner" — mismo criterio que `large-service-review` en Area 4.

**Checks pendientes:**

- Ninguno bloqueante nuevo definido por ahora; el pendiente del area sigue en
  catalogo/owner/contrato formal por integracion.

**Historial de adopcion del area:**

5. `INT-F5-checks`: **hecho 2026-07-10** — `axios`/`fetch`/`HttpService`
   nuevo fuera de gateway registrado esta en `fail`, en CI y pre-push.
   Secretos leidos fuera de fronteras permitidas queda como `info` (ver
   Checks implementados), no como check bloqueante.

**Etapas pendientes:**

1. `INT-F1-inventario`: catalogar gateways, clients HTTP directos, env vars,
   secretos, timeouts y consumers por integracion.
2. `INT-F2-clasificacion`: marcar cada integracion como externa publica,
   servicio interno cross-container, infraestructura o observabilidad.
3. `INT-F3-contratos`: definir payload/error/timeout por integracion y usar
   `@agora/contracts/*` cuando exista.
4. `INT-F4-extraccion`: mover llamadas HTTP directas remanentes a gateways o
   clients nombrados cuando se toque el dominio.

**Criterios de salida:**

- Toda integracion tiene frontera registrada y owner tecnico.
- No hay nuevos `axios`/`fetch` dispersos en controllers/processors/services de
  dominio.
- Errores externos se normalizan en la frontera.
- Secretos, tokens y headers no se duplican.
- Payloads cross-service importantes viven en DTOs o contratos compartidos.

## Area 8 - Colas, processors y jobs

**Regla vigente:** processors consumen jobs, validan envelope minimo, propagan
contexto/observabilidad y delegan. No son el lugar natural para reglas de
dominio reutilizables.

**Objetivo de gobierno:** tratar cada queue como contrato asincronico. Un job
puede sobrevivir deploys, reintentarse o ejecutarse tarde; por eso su payload,
idempotencia, retries, trazabilidad y compatibilidad deben estar definidos.

**Baseline actual identificado:**

- BullMQ esta centralizado en `QueuesModule`.
- Queues registradas:
  - `q_meta_messages`.
  - `q_meta_changes`.
  - `q_msg_delegation`.
  - `q_thread_msg_delegation`.
  - `q_actor_transitions`.
  - `q_queue_sla`.
- Processors actuales:
  - `actor/pipelines/messages.processor.ts`.
  - `actor/pipelines/changes.processor.ts`.
  - `actor/pipelines/msg-delegation.processor.ts`.
  - `actor/pipelines/thread-msg-delegation.processor.ts`.
  - `actor/transitions/actor-transitions.processor.ts`.
  - `meta-inbox/services/queue-sla.processor.ts`.
- **Eliminados 2026-07-10** (ver Area 5): `ActorEventsProcessor` y
  `ActorChangesProcessor` en `actor-events/actor-events.processor.ts` eran
  processors duplicados, nunca registrados en ningun modulo (codigo muerto,
  no bug de produccion) — los reales `MessagesProcessor`/`ChangesProcessor`
  en `actor/pipelines/` ya llamaban a `ActorEventsService.registerEvent`
  directo.
- Producers actuales incluyen webhooks Meta, ingress Baileys/FCA, pipeline de
  actor, callbacks de delegacion y scheduler SLA.
- `QueuesModule` define defaults globales: attempts 5, backoff exponencial,
  `removeOnComplete`/`removeOnFail`.
- Existe propagacion OTel con `injectOtelToJob` y `withJobSpan`.
- Hay uso extendido de `jobId` para idempotencia/dedupe:
  `externalEventId`, `bootstrap:*`, `thread_*`, `tr_*`, `timeout_*`,
  `queue-sla:*`.
- `queue-sla.processor.ts` ya usa payload tipado (`Job<QueueSlaJobData>`).
- **Resuelto 2026-07-10**: los 5 processors que usaban `Job<any>`
  (`changes.processor.ts`, `messages.processor.ts`,
  `msg-delegation.processor.ts`, `thread-msg-delegation.processor.ts`,
  `actor-transitions.processor.ts`) ahora tienen payload tipado, definido en
  `src/queues/queue-payloads.types.ts`: `MessagePipelineJobPayload`
  (envelope comun de `q_meta_messages`/`q_meta_changes`, compartido por los 3
  producers — baileys-ingress, fca-ingress, webhook Meta),
  `ThreadMsgDelegationJobPayload` y `ActorTransitionJobPayload`.

**Alcance:**

- Aplica a BullMQ y processors nuevos.
- Jobs que puedan sobrevivir a deploys deben tratar su payload como contrato.
- Aplica a producers y consumers: quien encola tambien gobierna nombre,
  payload, `jobId`, retries, delay, compatibilidad y trazabilidad.
- Aplica a jobs internos aunque no salgan del proceso Nest, porque viven en
  Redis y pueden cruzar deploys.

**Reglas de jobs:**

- Todo job nuevo debe declarar queue, job name, payload, version si aplica,
  idempotency key (`jobId`) y politica de retry/delay.
- El processor debe validar `job.name` y delegar reglas reutilizables a service,
  use-case o gateway.
- Los payloads deben evitar secretos y datos sensibles no necesarios.
- Si el payload contiene contexto OTel, se usa `_otel` y `withJobSpan`.
- Si el job llama integracion externa, esa llamada debe cumplir Area 7.
- Si el job escribe DB, debe cumplir Area 5 y declarar frontera transaccional.
- Cambios incompatibles de payload requieren compatibilidad temporal o job name
  nuevo.

**No permitido:**

- Poner SQL complejo nuevo directamente en processors.
- Meter reglas reutilizables solo en processor.
- Cambiar shape de payload asincronico sin compatibilidad cuando haya jobs
  vivos o productores externos.
- Encolar jobs sin `jobId` cuando exista identificador natural de dedupe.
- Agregar `Job<any>` nuevo sin justificar que el payload es temporal o heredado.
- Hacer llamadas HTTP nuevas desde processors sin gateway/client registrado.
- Guardar tokens o secretos en `job.data`.

**Deuda identificada por elevar a cumplimiento:**

- Documentar matriz producer/consumer por queue y job name.
- Extraer N8N outbound de `msg-delegation.processor.ts` y
  `thread-msg-delegation.processor.ts` a gateway/client de Area 7.
- Revisar `MessagesProcessor`: mezcla orquestacion, transacciones, decision de
  delegacion y enqueue. Parte ya delega a services, pero necesita mapa de roles
  para decidir si se divide mas.
- Formalizar convencion de `jobId` por queue.

**Historial de deuda resuelta:**

- Tipar payloads de `q_meta_messages`, `q_meta_changes`, `q_msg_delegation`,
  `q_thread_msg_delegation` y `q_actor_transitions`: **resuelto 2026-07-10**
  (ver Baseline actual identificado).

**Estado:** parcial/alto avance. La infraestructura BullMQ, retries, dedupe,
OTel y el tipado de payloads existen (ver Checks implementados). Falta
contrato formal versionado y matriz producer/consumer documentada.

**Checks implementados:**

- CI (`ci-cd-agora.yml`, job backend) y `pre-push`
  (`scripts/prepush-audit.sh`) ejecutan
  `npm run architecture:check -- --area 8 --mode fail`.
- Bloquea `job-any-payload` (`Job<any>` en un processor) **promovido a
  `fail` el 2026-07-10** (antes `warn`) — 0 casos tras tipar los 5
  processors pendientes.
- Bloquea `queue-add-without-jobid` (`.add()` sin `jobId` cercano)
  **promovido a `fail` el mismo dia** — verificado con el check y con
  recorrido manual de los 12 `.add()` de BullMQ en el repo: todos ya
  declaran `jobId`. 0 violaciones reales.

**Checks pendientes:**

- Ninguno adicional cerrado como check nuevo por ahora; lo pendiente del area
  es versionado formal de payloads y documentacion producer/consumer.

**Historial de adopcion del area:**

2. `JOB-F2-tipado-payloads`: **hecho 2026-07-10** para tipado de payload (ver
   `queue-payloads.types.ts`); lo pendiente ya no es tipar, sino versionado
   formal para payloads que puedan cruzar deploys con cambios incompatibles.
5. `JOB-F5-checks`: **hecho 2026-07-10** — `Job<any>` nuevo y `.add()` sin
   `jobId` estan en `fail`, en CI y pre-push. HTTP/SQL nuevo directo en
   processors ya cubierto por Area 5 (SQL) y Area 7 (HTTP).

**Etapas pendientes:**

1. `JOB-F1-inventario`: catalogar queues, job names, producers, consumers,
   payloads, `jobId`, retries/delays y side effects.
2. `JOB-F6-versionado-payloads`: definir versionado formal para payloads que puedan
   cruzar deploys con cambios incompatibles.
3. `JOB-F3-idempotencia`: documentar estrategia por queue: dedupe por
   `externalEventId`, timeout, transition id, SLA key u otro.
4. `JOB-F4-sagas`: clasificar processors/finalizers que coordinan varios pasos
   como sagas/use-cases asincronicos y decidir extraccion.

**Criterios de salida:**

- Cada queue/job name tiene producer, consumer y payload documentado.
- Jobs nuevos tienen payload tipado y `jobId` cuando corresponde.
- Processors delegan reglas reutilizables.
- Integraciones externas llamadas desde jobs pasan por gateways registrados.
- Cambios de payload se hacen con compatibilidad o job name/version nuevo.

## Area 9 - Errores, envelope y observabilidad

**Regla vigente:** errores HTTP y DB conocidos se mapean centralmente. Logs y
traces deben incluir contexto operativo sin filtrar secretos.

**Objetivo de gobierno:** que errores, respuestas, logs, request ids y traces
sean consistentes por consumidor sin romper contratos externos ni exponer datos
sensibles.

**Baseline actual identificado:**

- `CoreModule` registra `HttpExceptionFilter` como `APP_FILTER` en tenant.
- `HttpExceptionFilter` mapea errores Prisma conocidos:
  - `P2025` -> 404.
  - `P2002`, `P2003`, `P2014` -> 409.
- El filtro emite error envelope con `statusCode`, `message`, `error`,
  `timestamp` y `path`.
- `TransformInterceptor` existe y envuelve respuestas como
  `{ data, message, statusCode }`.
- `TransformInterceptor` no es global; se aplica por controller/metodo. Se
  detecta en 26 controllers/metodos, principalmente panel/master/internal.
  **Resuelto 2026-07-10**: `meta-inbox-panel.controller.ts` (`/api/panel/leads`,
  `/api/panel/pipeline`) era el unico controller panel sin el interceptor;
  se agrego sin requerir cambios en frontend porque `apiClient` ya desenvuelve
  el envelope `{data,message,statusCode}` de forma transparente
  (`unwrapEnvelope`/interceptor de respuesta en
  `app/agora/frontend/src/lib/apiClient.ts`, ya preparado para "backend con o
  sin TransformInterceptor").
- Rutas externas pueden preservar shape por compatibilidad: Meta webhook, N8N,
  callbacks, healthchecks y algunas rutas cross-service.
- `nestjs-pino` esta configurado en `app.module.ts` con redaction de
  `authorization`, `cookie` y `x-internal-token`.
- `main.ts` usa `app.useLogger(app.get(Logger))`.
- `pinoHttp.genReqId` genera `X-Request-Id`.
- Existe `LoggingInterceptor` con requestId propio, pero no aparece registrado
  globalmente; debe revisarse si se conserva, se elimina o se alinea con pino.
- OpenTelemetry esta centralizado en `tracing.ts` con instrumentacion Nest,
  Prisma y Pino.
- BullMQ propaga contexto OTel con `injectOtelToJob` y `withJobSpan`.

**Alcance:**

- Panel/API interna usa envelope cuando el `TransformInterceptor` aplica.
- Rutas externas pueden preservar shape por compatibilidad.
- Toda integracion nueva debe revisar logs, traces y sanitizacion.
- Aplica a tenant y master, pero la aplicacion global actual del `CoreModule`
  esta confirmada en tenant; master debe quedar inventariado explicitamente.
- Aplica a HTTP sync, jobs async y callbacks externos.

**Regla de envelope por consumidor:**

- Panel tenant/master: debe usar envelope estable salvo excepcion documentada.
- N8N/RAG/Meta/infra/cross-service: preservan contrato externo actual hasta que
  Area 2 los clasifique y Area 1 defina version/compatibilidad.
- No se debe aplicar `TransformInterceptor` globalmente sin matriz por
  consumidor, porque puede romper rutas congeladas.
- Error envelope puede ser global si el consumidor lo tolera; si una ruta
  externa requiere shape especial, debe quedar como excepcion por consumidor.

**Regla de logs y traces:**

- Todo log operacional debe poder correlacionarse por request/job/event id.
- No se loggean tokens, secrets, connection strings, cookies, authorization
  headers ni payloads completos de terceros.
- Logs de integraciones deben incluir host/servicio, status/codigo externo,
  evento/idempotency id y resultado; no incluir body sensible.
- Spans OTel no deben incluir datos personales o secretos como atributos.
- Jobs deben propagar `_otel` cuando nacen desde request o webhook trazable.

**No permitido:**

- Reimplementar mapeo de errores localmente salvo excepcion documentada.
- Loggear tokens, connection strings, headers sensibles o payloads completos
  de terceros.
- Crear traces con datos personales o secretos sin sanitizacion.
- Cambiar envelope de una ruta externa sin clasificacion de consumidor y plan
  de compatibilidad.
- Generar multiples request ids divergentes para la misma request sin razon
  documentada.
- Hacer `catch` que silencie errores criticos sin log estructurado ni decision
  explicita de tolerancia.

**Deuda identificada por elevar a cumplimiento:**

- Confirmar si master registra filtro global equivalente o si debe importar
  `CoreModule`.
- Decidir una sola fuente de `requestId`: pino `genReqId`, `LoggingInterceptor`
  o integracion alineada entre ambos.
- Formalizar matriz de envelope por consumidor: panel, N8N, RAG, Meta, infra,
  cross-service.
- Revisar `websocket-notifier.service.ts`: swallow de errores es intencional
  para notificaciones, pero debe quedar como tolerancia de integracion.
- Extender redaction si aparecen headers sensibles nuevos (`x-api-key`,
  callbacks, tokens internos de nuevos bridges).

**Historial de deuda resuelta:**

- Revisar controllers/metodos sin `TransformInterceptor` para clasificar si son
  excepcion externa o brecha panel: **resuelto 2026-07-10**, ver Baseline
  actual identificado (unico caso encontrado ya corregido).

**Estado:** parcial/alto avance. Filtro, pino, redaction basica, OTel,
envelope selectivo y el enforcement mecanico estan vigentes (ver Checks
implementados). Falta matriz por consumidor y normalizar requestId.

**Checks implementados:**

- CI (`ci-cd-agora.yml`, job backend) y `pre-push`
  (`scripts/prepush-audit.sh`) ejecutan
  `npm run architecture:check -- --area 9 --mode fail`.
- Bloquea `panel-controller-without-envelope` **promovido a `fail` el
  2026-07-10** (antes `warn`) — 0 casos tras corregir
  `meta-inbox-panel.controller.ts`.
- Bloquea `console-log-detected` (`console.log`/`console.error` fuera de
  `tracing.ts`) **promovido a `fail` el mismo dia** — 0 casos, verificado con
  grep manual sobre todo `src/`.
- `sensitive-log-risk` queda en `warn`, no se promueve: sigue siendo un
  heuristico basado en texto, no data-flow/taint analysis real (eso
  requeriria rastrear el origen del valor, no es viable con regex). Pero
  **reescrito 2026-07-10** para reducir ruido: la version original matcheaba
  la palabra sensible en **cualquier parte** de la llamada al logger
  (`logger\.(log|warn|...)\([^)]*keyword`), incluida la prosa del mensaje —
  por eso marcaba la palabra española "secreto" (contiene "secret" como
  substring), nombres de env var (`*_INVITATION_TOKEN`) y `err.message` de
  `jsonwebtoken` (que nunca incluye el token real, verificado contra la
  libreria) como si fueran datos sensibles interpolados. La version nueva
  solo mira lo que efectivamente se **interpola** (`${...}`) dentro de la
  llamada, ignorando el texto/prosa del mensaje. Bajo de 14 findings a 2 sin
  perder los casos reales. Nota tecnica: el primer intento de reescritura uso
  `[^)]*` para acotar "dentro de la llamada", pero fallaba si el propio
  mensaje logueado contenia un parentesis literal en prosa (ej.
  "autogenerado, valido 24h)"), que cortaba el alcance antes de llegar a la
  interpolacion real — la version final usa un snippet de longitud fija
  (`text.slice(match.index, match.index + 400)`), mismo patron ya usado en
  el check de Area 8 para `jobId`.
- **Los 2 findings reales se eliminaron de raiz el mismo dia (2026-07-10),
  no solo se documentaron:** el token de invitacion del superadmin (master y
  tenant) ya no se loguea en ningun caso. Antes, cuando se autogeneraba (sin
  `MASTER_SUPERADMIN_INVITATION_TOKEN`/`TENANT_SUPERADMIN_INVITATION_TOKEN`
  configurado), el token en texto plano iba a `logger.warn` — un riesgo real,
  no cosmetico: los logs tipicamente viven mas tiempo (agregadores,
  retention) que la validez del token (24h), y el acceso a logs suele ser
  mas amplio que el circulo de gente que deberia poder crear un superadmin.
  Ahora se escribe en Vault (`IVaultGateway.writeSecret`, metodo nuevo en la
  interfaz — `VaultService` ya lo tenia, se agrego a `MasterVaultService` y a
  `IVaultGateway`) en `secret/data/bootstrap/superadmin-invitation` (tenant)
  y `secret/data/master/bootstrap/superadmin-invitation` (master), con
  `token`, `generatedAt` y `expiresAt`. El log solo menciona el path de
  Vault, nunca el valor. Reutiliza el mismo mecanismo que
  `master-tenant-provisioning.service.ts` ya usaba para las claves JWT de
  tenant (`provisionTenantJwtKeys`), no introduce herramienta nueva.

**Checks pendientes:**

- `sensitive-log-risk` permanece en `warn`; no hay evidencia en el documento
  para promoverlo a `fail` sin salir del heuristico actual.

**Historial de adopcion del area:**

5. `OBS-F5-checks`: **hecho 2026-07-10** — `console.log` nuevo y controller
   panel sin envelope estan en `fail`, en CI y pre-push. Logs con posible
   dato sensible quedan en `warn` (heuristico, no bloqueante).

**Etapas pendientes:**

1. `OBS-F1-inventario`: catalogar filtros/interceptors/loggers/traces y rutas
   con/sin `TransformInterceptor`.
2. `OBS-F2-consumidores`: definir shape de respuesta y error por consumidor,
   conectado con Area 2.
3. `OBS-F3-correlacion`: normalizar requestId/jobId/externalEventId y decidir
   fuente unica de request id.
4. `OBS-F4-sanitizacion`: revisar redaction, logs de integraciones, errores
   swalleados y atributos OTel.

**Criterios de salida:**

- Cada consumidor tiene shape de respuesta/error documentado.
- Request id se propaga de forma unica y consistente.
- Logs/traces no exponen secretos ni payloads sensibles.
- Integraciones tolerantes a fallo documentan swallow/retry/alerta.
- OTel, pino y jobs async comparten contexto de correlacion cuando aplica.

## Area 10 - Auth, permisos y seguridad interna

**Regla vigente:** guards poseen decisiones transversales de autenticacion y
autorizacion. Services no deben duplicar logica de guards salvo decision de
dominio posterior al guard.

**Objetivo de gobierno:** que cada endpoint tenga consumidor, mecanismo de
autenticacion, autorizacion y excepcion publica explicitamente declarados. La
seguridad no se infiere por nombre de ruta ni se reimplementa dentro de
services.

**Baseline actual identificado:**

- Panel usa JWT.
- Permisos de panel viajan embebidos en el JWT.
- Cambios de permisos requieren cerrar sesion y volver a entrar.
- N8N, callback N8N, Baileys, FCA y Meta tienen guards propios.
- Existen 39 controllers; 35 controller files tienen algun `@UseGuards`.
- Panel tenant:
  - `PanelJwtAuthGuard` acepta `Authorization: Bearer` o cookie de panel.
  - Si usa cookie y el metodo es mutable, exige header CSRF.
  - Valida scope tenant con `assertPayloadTenantScope`.
- Panel master:
  - `MasterPanelJwtAuthGuard` replica Bearer/cookie/CSRF.
  - No valida `tenant_id`, porque master no pertenece a un tenant.
- Superadmin:
  - `SuperadminJwtGuard` y `MasterSuperadminJwtGuard` exigen `rol ===
    'superadmin'`.
- Permisos:
  - `RequirePermissionGuard` lee `payload.permisos` del JWT.
  - `@RequirePermission(...)` tiene semantica OR: basta uno de los permisos.
- Roles:
  - `RequireRolesGuard` lee `payload.rol` del JWT.
- N8N:
  - `N8nAuthGuard` valida `Authorization: Bearer` contra
    `N8N_SECRET_TOKEN`.
- Bridges internos:
  - `BaileysInternalTokenGuard` valida `x-internal-token` contra
    `BAILEYS_INTERNAL_TOKEN`.
  - `FcaInternalTokenGuard` valida `x-internal-token` contra
    `FCA_INTERNAL_TOKEN`.
- Meta:
  - `MetaWebhookHmacGuard` valida `x-hub-signature-256` con HMAC sobre
    `rawBody` y `timingSafeEqual`.
- Rutas publicas conocidas por naturaleza: login/reset/setup auth, healthchecks
  y handshake Meta. Deben quedar registradas como publicas, no asumidas.

**Mecanismo real de autorizacion — verificado 2026-07-11, leer antes de
disenar o implementar cualquier catalogo de permisos:**

- `RequirePermissionGuard` (`accesos/guards/require-permission.guard.ts`) NO
  conoce jerarquia ni rol. Lee `payload.permisos` (array plano de strings del
  JWT) y hace membership check simple (`requiredList.some(p =>
  permisos.includes(p))`, semantica OR). Un permiso nuevo solo abre acceso si
  su string literal esta presente en el array `permisos` del JWT del usuario
  logueado.
- `RequireRolesGuard` (`accesos/guards/require-roles.guard.ts`) existe, lee
  `payload.rol` (string unico) y hace membership contra un `Set`. **Esta
  guardia y su decorator `@RequiereRoles(...)` no estan wireados en ningun
  controller hoy** (0 call sites en `src/`) — es codigo muerto. Ningun
  endpoint depende de `payload.rol` para autorizar; solo `payload.permisos`.
- Consecuencia directa: la "jerarquia" agente < supervisor < superadmin **no
  es un mecanismo computado en runtime**. Se logra unicamente porque, al
  sembrar la base (`seedRolesAndPermissions()` en
  `tenant-auth-bootstrap.service.ts`), el array `permissions` de cada rol en
  `AUTH_ROLE_PERMISSION_MATRIX` fue escrito a mano repitiendo los strings del
  rol de abajo. No existe union/merge automatico en ningun punto del codigo
  (seed, migracion o creacion de usuario). Prueba de que es duplicacion
  manual y no herencia real: hoy `supervisor` **no** incluye
  `gestionar_usuarios`, que si tiene `agente` — un rol "superior" puede
  carecer de un permiso que un rol "inferior" si tiene, porque cada array es
  una lista independiente, no un superset calculado.
- Implicacion para cualquier catalogo nuevo (ver Propuesta nueva mas abajo):
  si se quiere que supervisor tenga todo lo de agente, hay que **escribir
  literalmente `operacion_comercial` dentro del array de `supervisor`**, y
  asi sucesivamente hacia `administracion`. No hay atajo de "hereda de".

**Catalogo tenant vs master — son dos catalogos separados, sin relacion en
codigo:**

- Tenant: `src/auth/bootstrap-access.constants.ts` — roles `agente`,
  `supervisor`, `superadmin`; 12 permisos; seed **aditivo** (
  `tenant-auth-bootstrap.service.ts`, nunca borra permisos historicos de un
  rol, solo agrega los que falten).
- Master: `src/master/master-bootstrap-access.constants.ts` — roles
  `operador`, `superadmin` (nombres de rol master, no tenant); 4 permisos
  (`editar_configuracion`, `gestionar_usuarios`, `control_bot`, `vista_bot`,
  subconjunto reusando strings tenant a proposito). Seed **destructivo**:
  `master-auth-bootstrap.service.ts` borra y reconstruye los permisos de cada
  rol en cada boot (`deleteRolePermissionsByRole` antes de reinsertar) y
  purga roles/permisos obsoletos — distinto del seeder tenant. Comentario en
  el propio archivo: hoy `operador` y `superadmin` reciben el mismo set
  completo a proposito, diferenciarlos queda pendiente.
- El rediseno de 3 niveles de la seccion "Propuesta nueva" de abajo es
  **tenant-only**. Master tiene su propio catalogo, su propio seeder, y sus
  propios roles (`operador`/`superadmin`, no `agente`/`supervisor`/`admin`) —
  no se toca en este diseno.

**Alcance:**

- Todo endpoint nuevo debe declarar explicitamente su consumidor y mecanismo
  de auth.
- Endpoints publicos requieren justificacion.
- Aplica a tenant, master, N8N, RAG, Meta, wa-backend, fb-backend/fb-go,
  health/infra y herramientas internas.
- Aplica a authn (quien eres), authz (que puedes hacer), CSRF, tokens internos,
  secretos y permisos de dominio.

**Reglas de auth/autorizacion:**

- Un controller o metodo nuevo debe tener uno de estos estados:
  `panel-jwt`, `master-jwt`, `superadmin`, `permission`, `role`, `n8n`,
  `n8n-callback`, `baileys-internal`, `fca-internal`, `meta-hmac`,
  `public-health`, `public-auth`, `public-webhook-handshake` o excepcion
  registrada.
- Las rutas panel que modifican estado deben estar cubiertas por JWT y, si
  admiten cookie, CSRF.
- Las rutas panel que requieren permiso de negocio deben usar
  `RequirePermissionGuard`; no basta con JWT si la accion es privilegiada.
- Los permisos nuevos deben tener estrategia de asignacion a roles y recordar
  que el JWT activo no cambia hasta nuevo login.
- Los tokens internos pertenecen a guards; services no deben leer headers para
  autenticar.
- HMAC/verificacion de firmas vive en guard/adaptador transversal, no en
  services de dominio.

**No permitido:**

- Endpoint publico por omision.
- Duplicar verificacion de token interno en services si corresponde a guard.
- Asumir que cambios de permisos en DB se reflejan en JWT activo.
- Leer `Authorization`, cookies o `x-internal-token` en services para tomar
  decisiones de autenticacion.
- Crear permiso nuevo sin documentar consumidor, rol inicial o impacto de JWT
  cacheado.
- Reutilizar `BAILEYS_INTERNAL_TOKEN` para consumidores que no sean Baileys o
  rutas internas explicitamente aprobadas.
- Usar `SuperadminJwtGuard` como reemplazo general de permisos cuando la accion
  deberia mapear a permiso auditable.

**Deuda identificada por elevar a cumplimiento:**

- Crear matriz controller/metodo -> consumidor -> guard -> permiso/rol ->
  publico/excepcion.
- Clasificar los controllers/metodos sin `@UseGuards`: separar login/auth,
  health, handshake Meta y brechas reales.
- Revisar rutas internas que reutilizan `BaileysInternalTokenGuard` para
  `internal/master/usuarios`; decidir si corresponde guard/token propio de
  master-internal.
- Formalizar permisos nuevos: nombre, descripcion, rutas cubiertas, rol que lo
  recibe y requerimiento de relogin.
- Revisar permisos historicos (`editar_configuracion`, `ver_reportes`) que
  existen en prod sin migracion de INSERT, para documentar baseline y no
  romper prod.
- Alinear Area 2 con esta matriz: consumidor y auth deben vivir juntos.

**Estado:** parcial. Los guards principales existen y cubren consumidores
criticos. Falta matriz completa consumer/guard/permiso y clasificacion formal
de rutas publicas.

**Etapas de adopcion:**

1. `AUTH-F1-inventario`: listar controllers/metodos, consumidor, guard,
   permiso/rol y si la ruta es publica.
2. `AUTH-F2-clasificacion`: separar public-auth, public-health,
   public-webhook-handshake, panel, master, N8N, Meta e internos.
3. `AUTH-F3-permisos`: documentar catalogo de permisos, roles iniciales,
   migraciones/asignaciones y efecto de JWT cacheado.
4. `AUTH-F4-internal-tokens`: revisar tokens internos por bridge y evitar
   reutilizaciones ambiguas.
5. `AUTH-F5-checks`: despues del barrido completo, agregar warnings para
   controllers panel sin guard, rutas publicas no registradas, permisos nuevos
   sin catalogo y lectura de headers auth en services.

**Criterios de salida:**

- Cada endpoint tiene consumidor y auth declarados.
- Las rutas publicas estan justificadas por categoria.
- Los permisos nuevos tienen asignacion/plan de relogin documentado.
- Tokens internos no se reutilizan fuera de su bridge sin decision explicita.
- Services reciben identidad/autorizacion resuelta, no headers crudos.

### Propuesta nueva: modelo de permisos jerarquico de 3 niveles (agente/supervisor/admin)

**Estado: propuesto, diseno cerrado con Osbelor el 2026-07-11, cero cambios de
codigo aplicados.** Reemplaza, cuando se implemente, el catalogo disperso de
12 permisos (`AUTH_PERMISSIONS` en `bootstrap-access.constants.ts`) por 6
permisos organizados en 3 niveles con herencia.

**Regla de herencia:** "nivel supervisor" en cualquier grupo significa
supervisor y todo lo que este arriba (admin/superadmin lo tienen tambien).
Nunca excluye a los niveles superiores, solo bloquea a los inferiores.

**Los 6 permisos nuevos:**

| Permiso nuevo | Nivel minimo | Exclusivo (no se repite en otro grupo) |
|---|---|---|
| `operacion_comercial` | agente+ | No — es la base que todos heredan |
| `supervision_threads` | supervisor+ | Si |
| `configuracion_comercial` | supervisor+ | Si |
| `metricas_supervision` | supervisor+ | Si |
| `integraciones` | supervisor+ | Si |
| `administracion` | admin+ | Si |

**Importante — nada de esto es automatico.** El "nivel minimo" de la tabla de
arriba es una guia de diseno para que la asignacion manual sea correcta, no
un mecanismo que se calcule solo. Como se confirmo arriba (mecanismo real de
`RequirePermissionGuard`), la asignacion sigue siendo 100% manual: quien
edite `AUTH_ROLE_PERMISSION_MATRIX` o el panel de Roles tiene que escribir
explicitamente que permisos tiene cada rol. La tabla que sigue es el
checklist a copiar tal cual para que esa asignacion manual no se equivoque
(evita el error que ya existe hoy en el catalogo viejo, donde `supervisor` no
tiene `gestionar_usuarios` aunque `agente` si):

| Rol | Permisos que debe tener (lista completa, no incremental) |
|---|---|
| agente | `operacion_comercial` |
| supervisor | `operacion_comercial`, `supervision_threads`, `configuracion_comercial`, `metricas_supervision`, `integraciones` |
| admin / superadmin | `operacion_comercial`, `supervision_threads`, `configuracion_comercial`, `metricas_supervision`, `integraciones`, `administracion` |

**Tabla de reemplazo** — verificada el 2026-07-11 contra `@RequirePermission(...)`
real en `src/**/*.controller.ts` (no contra el diseno original, que asumia
agrupaciones sin confirmar contra el codigo):

| Permiso viejo | Controller / metodo real que lo exige hoy | Permiso nuevo |
|---|---|---|
| `gestion_ventas` | `sales-record.controller.ts` (toda la clase) | `operacion_comercial` |
| `ver_reportes` | `accesos/reports/reports.controller.ts` (toda la clase) | `metricas_supervision` |
| `control_estadistico` | `estadisticas/estadisticas.controller.ts` (toda la clase) | `metricas_supervision` |
| `control_etapas` | `stage-control/stage-control.controller.ts` (toda la clase) | `configuracion_comercial` |
| `control_agentes` | `meta-inbox.controller.ts` metodo `GET supervision/queue`; `settings.controller.ts` metodos `thread-assignment` GET/PATCH (hoy con OR contra `editar_configuracion`) | se separa en dos: `metricas_supervision` (cola de supervision) y `configuracion_comercial` (politica de asignacion) — el permiso viejo cubria ambas cosas a la vez |
| `gestion_conexiones` | `accesos/sessions/sessions.controller.ts` (2 metodos) | `administracion` (Sessions es page de nivel admin) |
| `gestionar_usuarios` (tenant) | no gatea ningun controller tenant hoy; solo aparece en `AUTH_ROLE_PERMISSION_MATRIX` para `agente`. Las apariciones reales de `gestionar_usuarios` son todas en `master/*.controller.ts` (scope master) | si se crea endpoint tenant de Users, `administracion`; si no, se retira del catalogo por no proteger nada |
| `gestion_integraciones` | `stage-templates.controller.ts`, `offers.controller.ts` | `configuracion_comercial` |
| `gestion_integraciones` | `media.controller.ts` (3 metodos), `meta-config.controller.ts`, `fca-config.controller.ts`, `social-postings.controller.ts`, `integration-config.controller.ts` | `integraciones` — el permiso viejo cubria configuracion comercial e integraciones tecnicas a la vez, se separa |
| `editar_configuracion` | `accesos/roles/roles.controller.ts`, `accesos/permissions/permissions.controller.ts`, `accesos/users/users.controller.ts`, `remunerations/remunerations.controller.ts` (payroll) | `administracion` |
| `editar_configuracion` (OR `control_agentes`) | `settings.controller.ts` metodos `thread-assignment` | `configuracion_comercial` (ver fila `control_agentes` arriba) |
| `vista_bot`, `control_bot` | solo aparecen en `master/master-tenants.controller.ts` (scope master: el super-admin de plataforma controlando el bot de un tenant desde afuera) | fuera de alcance — no son permisos tenant, no migran a este modelo |
| `control_agenda` | no gatea ningun controller (ver nota en `bootstrap-access.constants.ts`); solo alimenta `scheduleControl` en `buildUserFeatures` | se retira del catalogo cuando Contacts/Agenda quede cubierto por `operacion_comercial`; el renglon informativo de `PermisosTab.tsx` deja de tener sentido como permiso aparte |

**Gaps reales encontrados al verificar — no son parte del diseno, ya existen hoy:**

En `meta-inbox.controller.ts`, de los metodos `reopen`, `claim`, `release`,
`assign`, `send-text/message/media/sticker`, `contact`, `control`, solo
`supervision/queue` tiene `@RequirePermission`. Los demas —incluidos `reopen`
(reabrir) y `assign` (reasignar), que la operacion define como exclusivos de
supervisor+— **no tienen ningun guard de permiso hoy, solo
`PanelJwtAuthGuard` de clase.** Cualquier usuario logueado del tenant, sin
importar rol, puede llamarlos hoy mismo. No es una regresion de este diseno:
es el estado actual, previo a cualquier cambio de esta sesion. Implementar
`supervision_threads` requiere agregar `@RequirePermission('supervision_threads')`
a `reopen` y `assign`, y decidir si "no ver bandeja CLOSED" es un filtro de
query existente o requiere su propio endpoint a gatear.

**Fuera de alcance de este rediseno:** todo lo que vive en `master/*.controller.ts`
(app distinta, `backend_master`, scope de plataforma, no de tenant) — incluye
`gestionar_usuarios`, `vista_bot`, `control_bot` en su forma master.

### Propuesta nueva: Perfil como zona sin permiso de negocio (self-service)

**Estado: vigente desde 2026-07-11 para perfil propio del panel.**

**Regla vigente:** las acciones sobre la propia cuenta (page Perfil)
requieren unicamente sesion valida (`PanelJwtAuthGuard`), nunca
`RequirePermissionGuard`. El alcance se resuelve por identidad
(`req.userPayload.id`), no por rol ni permiso de negocio. Un agente debe poder
usar el 100% de Perfil sin que se le asigne ningun permiso superior.

**Verificado 2026-07-11 contra el codigo real:**

| Accion en Perfil | Estado hoy | Gap |
|---|---|---|
| Foto propia | `user-profile.controller.ts` (`GET/POST/DELETE photo`), `PanelJwtAuthGuard`, self-scoped por `req.userPayload.id`, sin permiso | Ninguno — ya cumple la regla propuesta; es el patron a copiar |
| Nombre, apellido, email, telefono propios | `PATCH api/panel/profile/me` en `user-profile.controller.ts`, `PanelJwtAuthGuard`, DTO cerrado `UpdateMyProfileDto`, self-scoped por `req.userPayload.id` | Ninguno |
| Cambiar password estando logueado | `POST api/panel/profile/change-password`, `PanelJwtAuthGuard`, self-scoped por `req.userPayload.id`, validando `currentPassword` | Ninguno |
| Tema (dark/light) | Preferencia exclusiva del frontend, persistida en `localStorage`; no existe campo ni endpoint en backend | Ninguno |
| 2FA / autenticador | `POST api/panel/profile/2fa/reconfigure/init` y `POST api/panel/profile/2fa/reconfigure/confirm`, `PanelJwtAuthGuard`, self-scoped por `req.userPayload.id`, validando password actual y luego TOTP del nuevo secreto | Ninguno |

**Reglas aplicadas:**

- `PATCH api/panel/profile/me` es el endpoint oficial para autoedicion.
- `POST api/panel/profile/change-password` es el endpoint oficial para cambio
  de contraseña propia.
- `POST api/panel/profile/2fa/reconfigure/init` y
  `POST api/panel/profile/2fa/reconfigure/confirm` son los endpoints oficiales
  para reconfiguracion 2FA propia.
- El DTO self-service solo admite campos no privilegiados:
  `nombre`, `apellido`, `email`, `telefono`.
- Queda prohibido usar `PATCH usuarios/:id` para editar el propio perfil desde
  la page Perfil.
- Queda prohibido reutilizar `reset-password`, `setup-2fa/init` o
  `setup-2fa/confirmar` como UX de perfil logueado. Esos flujos siguen siendo
  recovery/alta, no self-service autenticado.
- `username`, `rol`, `permisos`, estado del usuario y pertenencia
  organizacional siguen siendo administrados por endpoints de
  `administracion`, nunca por self-service.
- El frontend del panel debe considerar editable el perfil propio aunque el
  usuario no tenga permisos de negocio superiores.
- El tema visual (dark/light) queda fuera del contrato backend de Perfil:
  es una preferencia local del frontend, persistida solo en navegador
  (`localStorage`), sin DB ni endpoint server-side.

**Implementacion futura pendiente:** agregar a `user-profile.controller.ts`
(o modulo equivalente) los metodos self-scoped que faltan, todos bajo
`PanelJwtAuthGuard` unicamente, nunca `RequirePermissionGuard`:

- Ninguna en tema visual; la decision vigente es mantenerlo client-only.

Esto no reemplaza `PATCH usuarios/:id` (queda como herramienta de
`administracion` para editar a otros usuarios); son endpoints nuevos y
distintos, no una relajacion del permiso existente.

## Area 11 - Testing por capa

**Regla vigente:** el tipo de test depende del riesgo y la capa.

**Objetivo de gobierno:** que cada cambio tenga una prueba proporcional al
riesgo real: contrato externo, seguridad, datos, regla de dominio, integracion
asincronica o refactor. No se exige el mismo tipo de test para todo, pero si se
exige trazabilidad de riesgo.

**Baseline actual identificado:**

- Jest unitario configurado en `package.json` con `rootDir: src`.
- Existen 145 specs unitarias bajo `src`.
- Existen 5 specs e2e bajo `test`.
- `test/jest-e2e.json` usa Supertest y `test/helpers/test-app.factory.ts`.
- Coverage global configurado:
  - lines: 70.
  - functions: 60.
- `collectCoverageFrom` excluye modules, DTOs, interfaces, decorators, enums,
  specs, processors, finalizers y types.
- Hay cobertura relevante en:
  - `accesos` auth/roles/users/sessions/reports.
  - guards: panel, superadmin, N8N, N8N callback, Baileys, FCA, Meta HMAC.
  - `meta-inbox` services/controllers principales.
  - `sales-record` service/controller/e2e.
  - `estadisticas` repository y E2E HTTP focalizado para filtros dinamicos del
    dashboard.
  - `actor` pipeline services y scoring/transitions.
  - `media`, `settings`, `offers`, `stage-templates`, `shortcut`,
    `social-postings`, `core`, `health`, `cache`.
- Hay 39 controllers y 26 controller specs.
- Hay 88 services y 50 service specs.
- Hay 6 processor specs directas.
- Hay 29 specs con patron `*.repository.spec.ts`.
- E2E actual cubre app smoke, auth guard, bootstrap auth focalizado, flujo CRUD
  de sales y filtros dinamicos de estadisticas/dashboard.

**Reglas operativas inferidas del repo actual:**

1. **Controller spec obligatoria** cuando un cambio modifica cualquiera de estos
   puntos en una ruta HTTP:
   - DTO/validacion del request.
   - guard/auth/permisos.
   - status code.
   - shape de respuesta/envelope.
   - params/query/body que el controller delega al service.

   El patron vigente ya aplicado en el repo es: `*.controller.spec.ts` con
   `supertest`, app Nest minima, guard mockeado, validaciones 400 y auth 401/403
   cuando el endpoint lo amerita.

2. **Guard spec obligatoria** para todo guard custom nuevo o modificado.
   Debe probar al menos:
   - caso valido;
   - caso invalido;
   - ausencia de header/token requerido;
   - que setea o no setea el payload esperado cuando corresponde.

3. **Service spec obligatoria** cuando el cambio introduce o modifica
   branching, reglas de negocio, orquestacion entre dependencias, manejo de
   errores, side effects o decisiones de seguridad.
   El patron vigente del repo es testear services con repos/gateways falsos y
   afirmar:
   - que se llama la dependencia correcta;
   - que se persiste/encola/notifica en el orden esperado;
   - que los errores se mapean a la excepcion de negocio correcta;
   - que las ramas de idempotencia, no-op o rechazo quedan cubiertas.

4. **Policy/calculo puro -> unit test obligatorio**.
   Si una regla puede evaluarse sin Nest, sin Prisma y sin red, debe probarse
   como funcion o service puro con inputs/salidas deterministas.

5. **Processor/job con logica propia -> test obligatorio**.
   Un processor deja de ser "solo wiring" y exige prueba directa si hace al
   menos una de estas cosas:
   - discrimina por `job.name`;
   - toca Prisma o transacciones;
   - encola otro job;
   - aplica idempotencia, timeout, retry o backoff;
   - llama servicios externos;
   - decide entre ramas de negocio.

   Si el processor solo revalida el nombre del job y delega 1:1 a un service
   sin logica adicional, se acepta cobertura indirecta en el service receptor.

6. **Repository / capa Prisma no obliga spec por existir**.
   Solo exige prueba propia o characterization cuando el cambio toca acceso a
   datos con comportamiento no trivial, por ejemplo:
   - filtros/joins/agregaciones;
   - transformacion relevante del resultado;
   - multi-step persistence;
   - tenant scope;
   - constraints/duplicados/not found;
   - updates cuyo `where`/`data` define comportamiento de negocio.

   Un repository CRUD o passthrough simple puede quedar cubierto por service
   spec o e2e; no se fuerza `*.repository.spec.ts` por simetria.

7. **E2E obligatoria** cuando un cambio modifica un flujo critico con
   persistencia real y varias capas juntas: auth + validacion + service +
   Prisma + respuesta HTTP.
   El baseline del repo hoy lo usa para flujos CRUD de ventas, auth guard y
   bootstrap. La regla no es "todo endpoint tiene e2e"; la regla es "todo flujo
   critico tocado debe tener al menos una validacion integrada equivalente".

   Para dashboards o reportes que construyen SQL dinamico por filtros
   opcionales, la E2E debe cubrir al menos el rango canonico de reproduccion y
   matriz de filtros que disparo el bug real. En estadisticas, el caso
   obligatorio es julio 2026:
   - `from=2026-07-01T00:00:00.000Z`
   - `to=2026-07-31T23:59:59.000Z`
   - combinaciones de `canal`, `sex` y `age_range`.
   El objetivo no es poblar datos productivos, sino probar por HTTP que
   controller, guards/permisos, service y repository generan consultas
   parametrizadas validas y no retornan `500` ni `429` por wiring de
   rate-limit.

8. **Infra service spec obligatoria** cuando la clase encapsula comportamiento
   de infraestructura propio (por ejemplo `PrismaService`, auth service, vault,
   websocket notifier) y no es solo un wrapper sin branches.
   Esto no aplica por el nombre de la clase ni por "usar un adapter externo" en
   abstracto. La criticidad depende del dominio de uso:
   - si participa en auth, sesiones, provisioning, monitoreo, contratos
     externos sensibles o flujos multimedia operativos del tenant, sube de
     prioridad;
   - si solo resuelve un caso accesorio o trivial (por ejemplo avatar/foto de
     perfil), no entra automaticamente al inventario critico.

9. **No obliga test nuevo** si el cambio es solo:
   - texto/copy;
   - comentario;
   - refactor mecanico sin cambio de comportamiento observable;
   - renombre interno sin cambio de contrato;
   - DTO trivial ya cubierto indirectamente por controller spec existente.

**Matriz operativa checkeable (primer corte para enforcement):**

| Cambio detectado | Evidencia minima obligatoria | Primer enforcement automatizable |
|---|---|---|
| Processor inventariado como `spec directa obligatoria` | `*.processor.spec.ts` par directo | verificar existencia del spec par |
| Repository inventariado como `spec directa obligatoria` | `*.repository.spec.ts` par directo | verificar existencia del spec par |
| Service inventariado como `spec directa obligatoria` | `*.service.spec.ts` par directo | verificar existencia del spec par |
| Guard custom | `*.guard.spec.ts` par directo | warn si falta spec par |
| Controller con `@UseGuards`, `@ApiBearerAuth`, `@RequirePermission` o `@RequireRoles` | `*.controller.spec.ts` par directa o validacion manual registrada | warn si falta spec par |
| Dashboard/reporte con filtros opcionales dinamicos y SQL parametrizado | E2E HTTP con matriz canonica de filtros + characterization de SQL/params | report/warn por ahora; candidato a fail cuando el inventario sea estable |
| Controller sin spec par directa | no bloquea por si solo | mantenerlo como conteo/info hasta cerrar matriz por riesgo |
| Service sin spec par directa | no bloquea por si solo | mantenerlo como conteo/info hasta cerrar matriz por riesgo |
| Cambio en area critica sin heuristica robusta aun | spec relacionada o validacion manual documentada | no automatizar en `fail` todavia |

Este primer corte no intenta deducir riesgo solo por grep difuso sobre cualquier
service/controller. La prioridad es automatizar primero lo que ya esta
clasificado, inventariado y cerrado: processors y repositories con spec directa
obligatoria segun esta misma area.

**Criterio por capa:**

- Policies/calculos puros: unit tests sin Prisma.
- Use-cases/services con branching: unit tests con repositories/gateways falsos.
- Controllers: DTOs, guards, status, envelope y contrato HTTP.
- Guards/auth: casos positivos, negativos, headers faltantes, token invalido y
  payload correcto.
- Processors/jobs: prueba directa si tienen logica propia; cobertura indirecta
  aceptable solo para processors thin delegates.
- Repository/Prisma: prueba propia cuando la persistencia define comportamiento;
  si es passthrough simple, basta coverage via service/e2e.
- Migrations: `prisma validate` y validacion operacional cuando hay drift o
  baseline.
- Integraciones/gateways: mock de cliente externo, timeout/error mapping y
  sanitizacion de logs cuando aplique.
- E2E: flujos criticos con persistencia y multiples capas.

**Alcance:**

- Codigo nuevo debe traer tests proporcionales al riesgo.
- Refactors que mueven comportamiento deben tener characterization antes o
  tests equivalentes despues.
- Cambios en rutas externas, auth, permisos, migrations, jobs o integraciones
  requieren tests o validacion manual documentada si no es automatizable.
- Cambios de arquitectura sin refactor pueden quedar como inventario, pero
  cualquier enforcement futuro debe traer pruebas del check.

**No permitido:**

- Refactorizar comportamiento critico sin characterization o prueba equivalente.
- Agregar endpoint panel privilegiado sin test de guard/permiso cuando el riesgo
  sea de seguridad.
- Cambiar contrato externo sin prueba de shape o nota de compatibilidad.
- Agregar processor/job nuevo sin test de payload/job name o decision
  documentada.
- Usar coverage global como unica prueba de calidad; la cobertura no reemplaza
  contratos por consumidor.

**Deuda identificada por elevar a cumplimiento:**

- Traducir estas reglas a una matriz compacta "tipo de cambio -> evidencia
  minima obligatoria".
- Convertir estas reglas en enforcement automatico o semi-automatico del
  `architecture:check`, al menos como warning por area critica tocada sin
  evidencia asociada.
- Cubrir master con e2e equivalentes cuando se toque auth, tenants o
  provisioning.
- Agregar pruebas para versionado/deprecacion de APIs cuando Area 1 se
  implemente.

**Inventario actual de processors segun la regla vigente:**

| Processor | ¿Spec directa obligatoria? | Justificacion |
|---|---|---|
| `actor/pipelines/changes.processor.ts` | Si | discrimina `job.name`, usa transaccion Prisma, aplica gate terminal, calcula delta y encola transicion |
| `actor/pipelines/messages.processor.ts` | Si | discrimina multiples `job.name`, usa transacciones, ramas de delegacion, persistencia inbox, config de integracion y encola jobs con retry/backoff |
| `actor/pipelines/msg-delegation.processor.ts` | Si | resuelve ramas timeout vs normal, llama HTTP externo, persiste estado, agenda deadman timeout y arma payload/callbacks |
| `actor/pipelines/thread-msg-delegation.processor.ts` | Si | discrimina `job.name`, resuelve config, llama HTTP externo y decide `skip` vs `accepted` |
| `actor/transitions/actor-transitions.processor.ts` | Si | usa transaccion Prisma y decide ramas de lifecycle/score/transicion |
| `meta-inbox/services/queue-sla.processor.ts` | Si | aunque es thin delegate, ya tiene spec minima directa de `job.name`/delegate y el criterio queda cerrado |

**Inventario inicial de infra services segun la regla vigente:**

| Service | ¿Spec directa obligatoria? | Justificacion |
|---|---|---|
| `auth/jti-denylist.service.ts` | Si | decide fail-open de seguridad, calcula TTL y encapsula persistencia de revocacion JWT |
| `health/health.service.ts` | Si | orquesta healthchecks de Prisma y Redis; el wiring define el contrato operativo de monitoreo |
| `accesos/tenant-auth-bootstrap.service.ts` | Si | bootstrap de identidad inicial tenant: roles/permisos base, superadmin inicial, invitation token y escritura en Vault |
| `master/master-access-auth.service.ts` | Si | flujo critico de login/registro/reset/2FA con branches de seguridad, auditoria y persistencia de sesion |
| `master/master-auth-bootstrap.service.ts` | Si | bootstrap de identidad inicial master: roles/permisos base, superadmin inicial, invitation token y escritura en Vault |
| `master/master-auth.service.ts` | Si | firma/verifica JWT master, cachea claves, consulta denylist y valida configuracion critica |
| `master/master-database.service.ts` | Si | encapsula pool PG master, healthcheck y cierre ordenado del recurso |
| `master/master-jti-denylist.service.ts` | Si | mismo criterio que tenant: fail-open de seguridad y persistencia de revocacion JWT en namespace master |
| `master/master-sessions.service.ts` | Si | revocacion de sesiones, denylist, mapping de permisos/features y administracion de sesiones activas |
| `master/master-tenant-provisioning.service.ts` | Si | crea BD tenant, aplica migraciones, genera claves JWT, provisiona admin inicial y coordina side effects de infraestructura |

**Aclaracion sobre adapters externos y criticidad por dominio:**

- No se clasifica un adapter como critico solo por existir o por envolver un
  servicio externo.
- La criticidad se asigna por el flujo que soporta.
- Ejemplo: storage usado en stickers, imagenes de ofertas, conversaciones y
  multimedia operativa tenant si es critico; storage usado solo para avatar/foto
  de perfil no sube por si solo a inventario obligatorio.

**Estado:** parcial, con baseline de repositories y processors ya cerrado.
Hay buena base de unit specs, guards, processors, repositories y e2e
focalizados. Lo pendiente ya no es el barrido de deuda confirmada por capa de
persistencia, sino contratos por consumidor/version, e2e equivalentes para
master en cambios criticos y enforcement automatizable de la matriz de riesgo.

**Checks implementados:**

- `area-11-testing` ya puede verificar automaticamente:
  - processors del inventario obligatorio sin `*.processor.spec.ts`;
  - repositories del inventario obligatorio sin `*.repository.spec.ts`;
  - services del inventario obligatorio sin `*.service.spec.ts`;
  - guards custom sin `*.guard.spec.ts`;
  - controllers con auth/guards/permisos explicitos sin `*.controller.spec.ts`;
  - conteo informativo de controllers/services sin spec par directa.

**Checks pendientes:**

- Todavia no debe bloquear por heuristicas debiles sobre cualquier
  service/controller "importante" fuera del inventario exacto y documentado.
- El siguiente salto de enforcement no es sumar mas grep; es conectar esta
  matriz con tipos de cambio concretos por dominio/consumidor.

**Historial de adopcion del area:**

1. `TEST-F1-inventario`: ya existe baseline por capa y matriz operativa
   inicial; permanece abierto solo como mantenimiento continuo, no como fase
   de arranque pendiente.
2. `TEST-E2E-estadisticas-filtros`: implementado E2E HTTP focalizado para
   `/estadisticas/*` con rango julio 2026 y matriz de filtros opcionales
   `canal`, `sex`, `age_range`. Cubre la regresion observada en produccion:
   filtros dinamicos del dashboard no deben producir placeholders SQL huerfanos
   ni quedar afectados por el limitador raiz.

**Etapas pendientes:**

1. `TEST-F6-mantenimiento-inventario`: mantener conteo por capa: controllers, services,
   guards, processors, repositories, e2e y contratos externos.
2. `TEST-F2-matriz-riesgo`: definir test minimo por tipo de cambio: API,
   auth, DB, job, integration, policy, refactor.
3. `TEST-F3-characterization`: antes de mover deuda historica, capturar
   comportamiento actual en tests focalizados.
4. `TEST-F4-contracts`: agregar contratos por consumidor externo/version:
   panel, N8N, Meta, RAG, bridges internos.
5. `TEST-F5-checks`: despues del barrido completo, agregar warnings para
   cambios en areas criticas sin spec relacionada o validacion documentada.

**Criterios de salida:**

- Cada area de gobierno tiene criterio de test asociado.
- Cambios de alto riesgo no dependen solo de pruebas manuales.
- Rutas externas y jobs tienen contrato/payload verificable.
- Repositories/SQL raw complejos tienen characterization cuando se modifican.
- Coverage global se mantiene, pero se complementa con cobertura por riesgo.

## Area 12 - Tooling de arquitectura

**Regla vigente:** el tooling debe impedir desviaciones nuevas solo cuando la
regla este definida, el baseline este inventariado y exista criterio de salida.
Primero se gobierna; despues se automatiza.

**Objetivo de gobierno:** convertir reglas arquitectonicas en checks
incrementales, auditables y de bajo ruido, sin bloquear por deuda historica ya
identificada.

**Baseline actual identificado:**

- Existe `npm run architecture:check` en `api-backend-nest`.
- El backend tiene tooling base:
  - `npm run lint`.
  - `npm test`.
  - `npm run test:e2e`.
  - `npm run test:cov`.
  - `npm run prisma:validate`.
  - `npm run prisma:validate:master`.
  - `npm run openapi:export`.
- Existe `scripts/export-openapi.ts` dentro del backend.
- Existe `npm run ci:validate:full` dentro de `api-backend-nest` como wrapper
  estable del flujo completo `ci-nest`.
- A nivel repo, `pre-commit` ejecuta `lint-staged` y, si hay cambios staged
  relacionados con backend/workflow/contracts, dispara `npm run ci:validate:full`.
- A nivel repo, `pre-push` ejecuta auditoria anti-secretos, Trivy images y los
  checks de arquitectura bloqueantes ya cerrados, pero antes fuerza
  `scripts/ci-nest-local.sh` para no empujar backend sin validar el flujo
  completo del job `ci-nest`.
- Existen scripts operativos globales como `quality-baseline.sh`,
  `security-baseline.sh`, `verify-env.sh`, `verify-compose.sh` y
  `generate-contracts-docs.mjs`.

**Tooling implementado:**

- `npm run architecture:check` ya existe como comando unico de arquitectura.
- `npm run ci:validate:full` ya existe como punto de entrada soportado desde
  `api-backend-nest` para reproducir localmente el job `ci-nest`.
- CI (`ci-cd-agora.yml`, job backend) ya ejecuta checks bloqueantes de
  arquitectura por area cerrada y `area 11` en modo `report`.
- `pre-commit` ya puede ejecutar el flujo completo `ci-nest` cuando el cambio
  staged toca backend, contracts o archivos que alteran ese pipeline local.
- `pre-push` (`scripts/prepush-audit.sh`) ya ejecuta los mismos checks
  bloqueantes locales antes del push y `area 11` en modo `report`, despues de
  pasar por `scripts/ci-nest-local.sh`.
- Los hooks de repo siguen cubriendo lint/format y auditoria anti-secretos.

**Checks bloqueantes actuales:**

- Area 1: `npm run architecture:check -- --area 1 --mode fail`
- Area 2: `npm run architecture:check -- --area 2 --mode fail`
- Area 3: `npm run architecture:check -- --area 3 --mode fail`
- Area 4: `npm run architecture:check -- --area 4 --mode fail`
- Area 5: `npm run architecture:check -- --area 5 --mode fail`
- Area 6: `npm run architecture:check -- --area 6 --mode fail`
- Area 7: `npm run architecture:check -- --area 7 --mode fail`
- Area 8: `npm run architecture:check -- --area 8 --mode fail`
- Area 9: `npm run architecture:check -- --area 9 --mode fail`
- Area 10: `npm run architecture:check -- --area 10 --mode fail`
- Area 12: `npm run architecture:check -- --area 12 --mode fail`
- Area 13: `npm run architecture:check -- --area 13 --mode fail`

**Checks informativos actuales:**

- Area 4: `large-service-review` permanece en `info`.
- Area 7: `integration-auth-header` permanece en `info`.
- Area 9: `sensitive-log-risk` permanece en `warn`.
- Area 11: `area-11-testing` ya verifica inventario obligatorio y conteos, pero
  su uso documentado hoy sigue siendo informativo/report hasta cerrar mas
  matriz por riesgo.

**Checks pendientes:**

- Area 11: seguir conectando la matriz de riesgo con modos `warn`/`fail`
  selectivos por tipo de cambio.
- Areas 1, 2, 3, 4, 5 y 9: sumar checks adicionales ya propuestos pero todavia
  no activados.
- Area 13: ampliar la lista de flujos criticos cubiertos por el checker sin
  introducir heuristicas ruidosas.

**Alcance:**

- Aplica a checks automaticos de arquitectura, lint custom, CI, hooks y scripts
  de validacion local.
- Los checks deben distinguir codigo nuevo de deuda inventariada cuando sea
  posible.
- Un check puede empezar como reporte manual, luego warning, y finalmente fail.
- Los checks deben tener mensaje accionable: area, regla, archivo y criterio de
  salida.

**Politica de adopcion de checks:**

- Ningun check nuevo debe bloquear por deuda historica no inventariada.
- Cada check nace asociado a un area (`API`, `RUTAS`, `HTTP`, `SVC`, `PERSIST`,
  `DB`, `INT`, `JOB`, `OBS`, `AUTH`, `TEST`).
- Un check solo puede pasar a `fail` cuando:
  - el baseline del area esta documentado;
  - las excepciones estan registradas;
  - existe criterio de salida;
  - el equipo sabe como corregirlo.
- Los checks de seguridad obvia pueden ser fail desde el inicio si no dependen
  de deuda historica.

**Checks pendientes despues del barrido actual:**

- Area 1: fallar si una version deprecada no declara `Sunset`.
- Area 1: advertir si una version antigua duplica logica de negocio en vez de
  usar adapter/transformer.
- Area 2: advertir controllers nuevos sin clasificacion de consumidor.
- Area 2: inventariar metadata de consumidor versionada cuando exista el
  mecanismo.
- Area 3: controller nuevo sin `@ApiTags`: info/warn.
- Area 4: check informativo de services nuevos sin rol declarado cuando exista
  metadata o convencion.
- Area 5: repository nuevo sin nombre de dominio claro: revision obligatoria.
- Area 9: logs con posible dato sensible siguen en `warn`; falta decidir si
  alguna subregla puede salir del heuristico.
- Area 10: controller panel sin guard o ruta publica sin categoria.
- Area 11: cambio en area critica sin spec relacionada o validacion
  documentada, una vez cerrada mas matriz por riesgo.

**No permitido:**

- Meter checks bloqueantes antes de terminar el baseline del area.
- Crear checks con falsos positivos conocidos sin mecanismo de excepcion.
- Usar `--no-verify` como flujo normal para convivir con checks ruidosos.
- Duplicar logica de checks en multiples scripts sin owner claro.

**Deuda identificada por elevar a cumplimiento:**

- Definir formato de excepciones consumible por tooling, sin depender de texto
  libre dificil de parsear.
- Definir modo `--report`, `--warn` y `--fail-new` para adopcion gradual.
- Conectar OpenAPI export/contratos con Area 1, Area 2 y Area 11.
- `TOOL-CTX-AREA-VALIDATION`: cerrar tests del runner para asegurar que la
  validacion explicita de areas invalidas no regrese por accidente.

**Estado:** parcial. El tooling ya existe y ya bloquea en CI + pre-push las
areas cerradas (`1-10`, `12`, `13`) y deja `area 11` en modo informativo; lo
pendiente es ampliar cobertura sin meter checks ruidosos ni bloquear por deuda
historica no inventariada.

**Historial de adopcion:**

- `TOOL-F3-report`: implementado; `architecture:check` existe y ya sirve para
  reporte por area.
- `TOOL-F4-warn`: parcialmente implementado; varias areas mantienen findings en
  `info`/`warn` sin promoverlos a `fail`.
- `TOOL-F5-fail`: parcialmente implementado; las areas `1-10`, `12` y `13` ya
  tienen checks bloqueantes documentados cuando el baseline esta cerrado.

**Etapas de adopcion pendientes:**

1. `TOOL-F1-baseline`: cerrar el inventario restante de las 12 areas y
   excepciones donde todavia falte precision.
2. `TOOL-F2-formato`: definir metadata/registro estructurado para rutas,
   consumidores, excepciones y deuda.
3. `TOOL-F6-fail-continuo`: seguir promoviendo a fail solo reglas no
   controversiales y areas ya alineadas.

**Criterios de salida:**

- Existe un comando unico de arquitectura con salida accionable.
- El comando distingue baseline, excepcion y desviacion nueva.
- Cada check apunta a un area y regla documentada.
- Los hooks/CI no bloquean por deuda historica aceptada temporalmente.
- Los warnings se convierten a fail mediante decision explicita, no por
  accidente.

## Area 13 - Consistencia transaccional, concurrencia e idempotencia

**Regla vigente propuesta:** toda operacion que combine multiples escrituras
relacionadas o una escritura persistente seguida de un efecto externo debe
declarar explicitamente su frontera de consistencia: transaccion DB,
idempotencia, deduplicacion, exclusion mutua, consistencia eventual, retry,
reconciliacion o compensacion.

**Referencia de auditoria:** baseline tecnico en
`docs-internal/activos/AUDITORIA_BACKEND_CONSISTENCIA_TRANSACCIONAL_2026-07-11.md`.

**Objetivo de gobierno:** evitar estados parciales invisibles en mensajes,
threads, stages, callbacks, queues y provisioning. Cada cambio nuevo debe dejar
claro que ocurre ante duplicados, retries, concurrencia y fallos entre recursos.

**Baseline real identificado:**

- Existen transacciones Prisma interactivas en actor pipelines, transitions,
  callbacks, sales, remunerations, users y master users.
- Actor pipelines usan `TransactionClient` para bootstrap, scoring y gates.
- Meta/Baileys/FCA ingress deduplican enqueue con `jobId` derivado de
  `externalEventId`.
- `thread_messages`, `event_history`, `actor_history_score` y
  `thread_events` tienen dedupe por unique, `P2002` u `ON CONFLICT`.
- Assignment de threads usa updates condicionales con `RETURNING`.
- Stage control y thread control escriben estado, historial y notificacion en
  pasos separados.
- Callbacks N8N usan estado Redis/cache con TTL para pending/done.
- WebSocket, BullMQ, N8N, Meta Graph, Baileys/FCA, MinIO y Vault no comparten
  atomicidad con PostgreSQL.
- No se detecto patron formal de advisory locks ni versionado optimista en los
  flujos auditados.

**Alcance:**

- Aplica a endpoints HTTP, processors BullMQ, finalizers, callbacks,
  repositories y services que escriban estado.
- Aplica a PostgreSQL, Redis/cache, BullMQ, WebSocket, HTTP externos, MinIO y
  Vault cuando participan en el mismo flujo.
- Aplica especialmente a mensajes entrantes/salientes, threads, assignment,
  stage, lifecycle/scoring, callbacks N8N y tenant provisioning.

### Atomicidad de persistencia

**Reglas:**

- Si todas las escrituras pertenecen a la misma base PostgreSQL y representan
  una sola decision de negocio, deben estar dentro de una frontera
  transaccional o tener una excepcion documentada.
- Una unica sentencia SQL atomica puede ser frontera valida cuando expresa
  completamente la decision.
- `ON CONFLICT DO NOTHING` es deduplicacion, no reparacion automatica del flujo
  completo.
- Un flujo que primero inserta una fila y despues actualiza otras tablas debe
  declarar que ocurre si falla despues del primer commit.
- Cambios de estado con historial/auditoria deben persistirse en la misma
  frontera DB o documentar por que el historial puede ser eventual.

**Deuda priorizada:**

- `CTX-003B`: mitigado para `ThreadControlUseCase`. Los comandos
  `updateThreadControl`, `archiveThread`, `reopenThread` y
  `ensureWhatsappThreadForContact` ya comprometen `threads`, `thread_flow`
  cuando aplica y `thread_events` dentro de una sola frontera transaccional
  cuando existe cambio efectivo. Cache, auto-assign y
  WebSocket/notificacion quedan clasificados como efectos post-commit de
  consistencia eventual.
- `CTX-003C`: mitigado para assignment de threads. `claimThread`,
  `releaseThread`, `assignThread` y `maybeAutoAssignThread` ya comprometen el
  cambio de `threads` y su `thread_event` asociado dentro de la misma
  transaccion local. Cache y notificacion siguen como efectos post-commit.
- `CTX-003D`: mitigado para `MessageSendService` en su frontera local. La alta
  de intento saliente, la dedupe por `idempotencyKey`, la finalizacion
  `pending -> sent` y la proyeccion local en `threads/thread_events` ya no se
  parten en escrituras separadas. El residual abierto ya no es duplicado local,
  sino reconciliacion cuando el proveedor confirma entrega pero el proceso cae
  antes de cerrar el estado local.

**Inventario CTX-003B mitigado (2026-07-13):**

| Flujo | Archivo/metodo | Escrituras DB | Efectos externos | Riesgo actual | Estrategia futura |
|---|---|---|---|---|---|
| Cambio generico de control | `src/meta-inbox/services/thread-control-usecase.service.ts` / `updateThreadControl` | `threads` por `updateThreadControlFields`, `thread_flow` por `setThreadFlowIfNull`, `thread_events` por `recordThreadEvent` | cache invalidation, auto-assign, WebSocket/notificacion | Mitigado: estado, flow y eventos se confirman en la misma tx; retries vacios o sin delta son no-op real sin reescritura ni efectos externos. | Mantener efectos externos post-commit y observabilidad de fallos async. |
| Archivo de thread | `src/meta-inbox/services/thread-control-usecase.service.ts` / `archiveThread` | `threads` por `archiveThreadFields`, `thread_events` por `recordThreadEvent` | cache invalidation, WebSocket/notificacion | Mitigado: archivo y `THREAD_STATUS_CHANGED` viven en una sola tx; retry sobre thread ya archivado devuelve no-op sin duplicar notificacion. | Mantener notify/cache como consistencia eventual. |
| Reapertura de thread | `src/meta-inbox/services/thread-control-usecase.service.ts` / `reopenThread` | `threads` por `reopenThreadFields`, `thread_events` por `recordThreadEvent` | cache invalidation, auto-assign, WebSocket/notificacion | Mitigado: reapertura y `THREAD_REOPENED` se persisten juntos; retry post-exito sobre `OPEN`+`HUMAN` devuelve no-op y no redispacha efectos. | Mantener reglas por proveedor y efectos post-commit explicitados. |
| Preparacion manual WhatsApp | `src/meta-inbox/services/thread-control-usecase.service.ts` / `ensureWhatsappThreadForContact` | `threads` por `upsertWhatsappThread` y `ensureQueueEnteredAt`, `thread_events` por `recordThreadEvent` | auto-assign, WebSocket/notificacion | Mitigado: `OPEN` existente es no-op; resume de `ARCHIVED` registra `THREAD_REOPENED` en la misma tx; alta nueva registra `THREAD_CREATED`; efectos externos solo corren post-commit cuando hubo cambio efectivo. | Mantener `sessionId` estable por actor y consistencia eventual post-commit. |

**Historial de deuda mitigada:**

- `CTX-001`: persistencia parcial de mensajes entrantes fue mitigada en la
  frontera DB. `persistMessageSession` y `handlePageEcho` ahora usan una
  transaccion DB unica para `thread_messages`, `threads`, `thread_events`,
  metadata de contacto/lead y `awaiting_first_incoming_delegate`, propagando
  `Prisma.TransactionClient` hasta repositories y `ThreadEventService`.
  Cuando `inserted=false`, el flujo repara/verifica estado DB en vez de cortar
  inmediatamente por duplicado. La dedupe key estable es
  `MESSAGE_INCOMING:${externalEventId}` para mensajes entrantes y
  `MESSAGE_OUTGOING:${externalEventId}` para ecos/salientes. Los retries
  antiguos no reemplazan estado reciente porque `threads` compara
  `last_message_at` y usa `GREATEST` para timestamps derivados. Estado:
  mitigado en la frontera DB; efectos externos post-commit permanecen como
  consistencia eventual intencional y requieren observabilidad/reconciliacion
  segun criticidad.
- `CTX-003A` mitigado para `StageControlService.advanceStage`: validacion del
  stage esperado, cierre/creacion de historial actual, update de
  `threads.thread_stage`, inicializacion first-write-wins de `thread_flow` y
  creacion de historial pendiente quedan dentro de una unica transaccion
  PostgreSQL. La concurrencia se protege con update condicional
  `WHERE session_id = ? AND thread_stage = expectedStage`; si afecta 0 filas,
  se devuelve conflicto y se revierte la transaccion. El retry idempotente usa
  la clave natural `sessionId + fromStage + selectedOption + toStage`: si la
  transicion ya esta reflejada en DB, no duplica historial. Cache y WebSocket
  quedan post-commit como consistencia eventual; un fallo async de WebSocket se
  registra y no revierte DB.

### Idempotencia y concurrencia

**Reglas:**

- Toda entrada repetible debe declarar su clave natural de idempotencia.
- `jobId` es deduplicacion de queue, no idempotencia del caso de uso completo.
- `concurrency: 1` solo serializa un worker/queue; no reemplaza constraints,
  locks ni updates condicionales si existen otros entrypoints.
- Redis/cache con TTL puede ser idempotencia operacional temporal, pero no debe
  documentarse como fuente de verdad durable.
- `Date.now()` o `Math.random()` no son `dedupeKey` validos para operaciones que
  deban ser idempotentes.
- Updates condicionales son proteccion valida de concurrencia cuando el `WHERE`
  codifica el estado esperado y el caller maneja `0 rows`.

**Deuda priorizada:**

- `CTX-005`: idempotencia temporal de callbacks N8N. `isDone`/`markCompleted`
  viven en Redis/cache con TTL y no son compare-and-set durable.
- `CONSIST-D1-dedupe-temporal-thread-control`: varias operaciones de
  `ThreadControlUseCase` y `WhatsappIdentityService` usan tiempo o random en
  claves que parecen representar eventos de negocio o descansan en idempotencia
  implicita por estado actual, no en clave natural explicita. La evidencia vieja
  basada en `Date.now()` para `WHATSAPP_BLOCK` y en sessionId alternativo con
  `Date.now() + Math.random()` ya fue mitigada; el residual actual queda
  concentrado en transiciones/eventos de thread control que todavia dependen de
  "no-op por estado ya cambiado" o de marcadores derivados del estado
  comprometido, sin una politica uniforme por caso de uso.
- Assignment tiene updates condicionales, pero capacidad por usuario y cursor
  round-robin se leen/actualizan fuera de una frontera unica.

**Decision de tratamiento para `CTX-005` (2026-07-12):**

- El callback `pending/acked/done` de `msg-delegation` no se considera destino
  final de endurecimiento arquitectonico. La deuda queda clasificada como
  `warn` transitorio mientras se ejecuta el refactor
  `backend -> RAG /signals/classify` directo, eliminando el tramo
  `backend -> N8N -> RAG -> callback backend`.
- Plan detallado:
  `docs-internal/activos/PLAN_REFACTOR_SIGNAL_CLASSIFICATION_DIRECT_RAG_2026-07-12.md`.
- Justificacion:
  - el workflow `Meta_Signal_Clasifier` no agrega logica de negocio critica;
  - `n8n_chat_history` y `n8n_message_sessions` no son fuentes canonicas del
    dominio;
  - el clasificador RAG ya consulta al backend para obtener el contexto de
    conversacion cuando lo necesita;
  - seguir invirtiendo en TTL Redis/callback para este caso aumentaria deuda en
    una arquitectura que ya tiene camino de eliminacion claro.
- Hasta completar ese refactor, el riesgo residual de `CTX-005` sigue abierto:
  Redis/cache con TTL continua siendo memoria operacional temporal, no fuente
  durable de cierre del caso.

**Estado de implementacion (2026-07-13):**

- `MsgDelegationProcessor` ya ejecuta el camino directo
  `backend -> RAG /signals/classify -> scoring/transicion inline`.
- El contexto de clasificacion ya se arma desde `thread_messages`
  (persistencia canonica local), no desde tablas auxiliares N8N ni via
  callback.
- El callback controller `actor/msg-delegation/*`, el state service Redis,
  el timeout guard y el finalizer viejo ya fueron eliminados.
- `CTX-005` queda mitigado para este flujo especifico de clasificacion de
  señal comercial. Los riesgos abiertos de Area 13 pasan a ser otros casos
  independientes, no este callback.
- `WhatsappIdentityService.updateBlockStatus` ya no usa `Date.now()` como
  `dedupeKey` ad hoc. Ahora:
  - devuelve `noop` si el contacto ya estaba en el estado `blocked/unblocked`
    pedido;
  - persiste metadata de contacto y `thread_event` dentro de una misma
    transaccion local;
  - deriva la clave del evento desde `updated_at` comprometido en
    `meta_inbox_contacts`, de modo que el retry identico post-commit no genera
    un segundo evento y una secuencia futura `block -> unblock -> block` sigue
    quedando representable.
- `ThreadAssignmentUseCase.maybeAutoAssignThread` ya no resuelve cursor
  round-robin y chequeo de capacidad completamente fuera de la escritura final.
  La seleccion efectiva del candidato se vuelve a validar dentro de una
  transaccion que:
  - relee y bloquea el thread objetivo (`FOR UPDATE`);
  - revalida elegibilidad (`OPEN`, `HUMAN`, sin `assigned_user_id`);
  - recalcula capacidad de candidatos contra el mismo snapshot transaccional;
  - avanza el cursor round-robin solo si la asignacion realmente gana la
    carrera y el `UPDATE ... assigned_user_id IS NULL` confirma la toma.

**Reglas de canal verificadas manualmente (2026-07-12):**

- `FCA/Marketplace` no puede modelarse solo como "mismo actor = misma
  conversacion reutilizable". La identidad estable del hilo proveedor viene de
  `threadID`; la identidad estable del actor viene de `actorExternalId`. Son
  conceptos distintos y no deben mezclarse.
- En `FCA/Marketplace`, existencia del hilo proveedor `!=` entregabilidad
  bilateral. Se verifico manualmente que:
  - el evento textual de sistema `"<nombre> abandonó el grupo"` llega al stack
    y aparece en el panel como entrada del chat;
  - despues de ese evento, el vendedor/panel todavia puede ejecutar envio
    saliente y ver el mensaje reflejado localmente;
  - ese mensaje ya no se entrega al actor remoto que abandono el grupo;
  - por tanto, el hilo puede seguir vivo del lado vendedor mientras la
    alcanzabilidad real del actor ya es falsa.
- En `FCA/Marketplace`, el texto visible del evento de sistema no debe usarse
  como identificador de actor. El nombre embebido en mensajes como
  `"<nombre> abandonó el grupo"` es evidencia textual o enrichment para
  `displayName`, pero la identidad durable sigue siendo `actorExternalId`.
- En `FCA/Marketplace`, la arquitectura debe separar tres ejes:
  - identidad del hilo proveedor (`threadID`);
  - identidad del actor (`actorExternalId`);
  - capacidad operativa del hilo (`bilateral`, `seller_only`, `remote_left` o
    semantica equivalente).
- `WhatsApp` mantiene una semantica distinta: hoy el hilo puede reabrirse sin
  depender de ventana de 24h ni de presencia explicita del actor dentro de un
  "grupo" equivalente. Por eso la preparacion manual/reapertura WhatsApp no
  debe copiar automaticamente las reglas de FCA.
- `Fanpage/Instagram` quedan abiertos como caso separado. Meta impone
  restricciones propias sobre mensajeria saliente y reutilizacion del canal;
  no se deben extrapolar las reglas de `FCA/Marketplace` ni de `WhatsApp`
  hasta auditar explicitamente sus limites operativos.

**Implicacion directa para CTX-003B:**

- El riesgo residual de thread control ya no es solo "sessionId temporal vs
  sessionId real". En `FCA/Marketplace` existe una dimension adicional de
  alcanzabilidad remota: el hilo proveedor puede seguir existiendo aunque el
  actor ya no reciba mensajes.
- El cierre de `CTX-003B` para `ThreadControlUseCase` ya incorpora esa
  distincion por proveedor: reabrir no significa lo mismo en `BAILEYS`,
  `FCA/Marketplace` y `Meta`.
- Mientras ese estado no exista, el sistema puede seguir permitiendo envios
  localmente exitosos pero remotamente no entregables en hilos FCA ya
  degradados.

**Matriz operativa por proveedor para CTX-003B (baseline 2026-07-12):**

| Proveedor/canal | Identidad estable del hilo | Señal de identidad del actor | Condicion de reutilizacion/reapertura | Señal de canal no bilateral | Estado de conocimiento actual | Implicacion de modelado |
|---|---|---|---|---|---|---|
| `BAILEYS / WhatsApp` | `sessionId` derivado del actor/contacto y metadatos WA asociados al thread | `actorExternalId` del contacto WhatsApp | Reapertura/manual resume permitido; no depende de presencia del actor en un grupo equivalente ni de ventana Meta de 24h | No existe hoy un equivalente probado a "actor salio del grupo" que invalide bilateralidad del hilo | Verificado operativamente como canal reabrible; `ensureWhatsappThreadForContact` ya queda mitigado en tx con `THREAD_CREATED`/`THREAD_REOPENED` y no-op explicito | Mantener `sessionId` estable por actor y consistencia eventual post-commit; no importar reglas FCA |
| `FCA / Marketplace` | `threadID` del proveedor Facebook, incorporado al `baseSessionId` | `actorExternalId`; el nombre visible en mensajes de sistema solo es enrichment | Reusar por mismo `threadID` ya no es suficiente por si solo; requiere considerar capacidad real del canal | Probado manualmente: `"<nombre> abandonó el grupo"` llega al panel; despues el vendedor puede enviar localmente pero el actor remoto ya no recibe | Verificado manualmente en produccion: hilo proveedor puede seguir vivo mientras la entrega remota ya no existe | Modelar estado adicional de alcanzabilidad remota (`remote_left`, `seller_only`, equivalente) y hacer que reopen/send dependan de esa capacidad, no solo del `threadID` |
| `META / Fanpage` | Thread Meta/Facebook determinado por webhook/provider thread del canal | `actorExternalId` del sender Meta | Se responde mientras exista incoming habilitante; si el hilo se cierra/archiva, no se reabre | La capacidad de envio depende de ventana/policy Meta, no del estado local `attentionMode` | Regla fijada para Agora: no usar `reopen` como mecanismo de reactivacion para Fanpage | `reopenThread` debe bloquearse para `sourceChannel='meta_page'`; estado local y elegibilidad de envio son conceptos separados |
| `META / Instagram` | Thread Meta/Instagram determinado por webhook/provider thread del canal | `actorExternalId` del sender Meta | Se responde mientras exista incoming habilitante; si el hilo se cierra/archiva, no se reabre | La capacidad de envio depende de ventana/policy Meta, no del estado local `attentionMode` | Regla fijada para Agora: no usar `reopen` como mecanismo de reactivacion para Instagram | `reopenThread` debe bloquearse para `sourceChannel='instagram_dm'` / `objectType='INSTAGRAM'`; estado local y elegibilidad de envio son conceptos separados |

**Decision de alcance consolidada:**

- `CTX-003B` quedo resuelto separando familias de comportamiento por
  proveedor, no con una sola regla generica de `reopen`:
  - `WhatsApp`: foco en consistencia transaccional e idempotencia del thread
    local.
  - `FCA/Marketplace`: consistencia transaccional mas capacidad real del canal
    (`bilateral` vs `seller_only` o semantica equivalente).
  - `Fanpage` e `Instagram`: regla local conservadora de no reabrir una vez
    archivado/cerrado, separada de la policy de entrega saliente del proveedor.
- El riesgo abierto posterior ya no es CTX-003B sino la posible evolucion
  futura de policies externas de Meta/Facebook que cambien elegibilidad de
  envio o reactivacion del canal.

**Implementacion parcial ya aplicada (2026-07-12):**

- `FCA/Marketplace`: los mensajes entrantes ahora pueden degradar el thread a
  un estado operativo persistido en `threads.metadata.fca` cuando entra la
  señal `"<nombre> abandonó el grupo"`. La marca minima aplicada es:
  - `remoteParticipantReachable=false`
  - `channelCapability='SELLER_ONLY'`
  - timestamp/texto del ultimo evento observado
- `FCA/Marketplace`: el envio saliente (`MessageSendService`) ya no trata ese
  hilo como bilateral. Si `threads.metadata.fca` indica `remoteParticipantReachable=false`
  o `channelCapability='SELLER_ONLY'`, el backend rechaza el envio con error de
  dominio y evita persistir un saliente que ya se sabe no entregable.
- `FCA/Marketplace`: `ThreadControlUseCase` ahora usa esa misma capacidad al
  reactivar atencion humana. Si el thread ya quedo degradado a
  `channelCapability='SELLER_ONLY'`, el backend bloquea:
  - `reopenThread`;
  - `transferToHuman`;
  - cualquier `updateThreadControl(... attentionMode='HUMAN')`.
- `reopenThread`, cuando si esta permitido, reabre en semantica de cola humana:
  - `thread_status='OPEN'`
  - `attention_mode='HUMAN'`
  - `assigned_user_id=NULL`
  - `queue_entered_at=<openedAt>`
  Esto evita que una reapertura manual herede por arrastre un modo automatico
  (`BOT`/`N8N`) que reactivaria automatismos en una operacion iniciada desde el
  panel humano.
- `BAILEYS/WhatsApp`: `ensureWhatsappThreadForContact` ya no genera
  `sessionId` con `Date.now()+Math.random()` cuando existe historial cerrado.
  Bajo el `FOR UPDATE` ya existente sobre `meta_inbox_contacts`, el nuevo hilo
  usa una secuencia estable por actor:
  - primer hilo: `BAILEYS:WHATSAPP:<jid>`
  - siguiente hilo nuevo tras historial cerrado: `BAILEYS:WHATSAPP:<jid>:2`
  - siguientes: `...:3`, `...:4`, etc.
  Esto vuelve retry-safe la identidad del nuevo hilo dentro del modelo actual y
  evita que dos reintentos del mismo comando manual diverjan por un sufijo
  aleatorio.
- `META / Fanpage` y `META / Instagram`: Agora fija una regla mas conservadora
  que evita mezclar el estado local del thread con la policy del proveedor. Si
  un hilo de esos canales ya fue archivado/cerrado, `reopenThread` se bloquea.
  El cambio interno `N8N -> HUMAN` o `BOT -> HUMAN` no se interpreta como
  reapertura valida del canal frente a Meta.
- `META / Fanpage` y `META / Instagram`: para envio saliente desde Agora no se
  intenta modelar ni aprovechar excepciones de policy como `human_agent`. La
  regla local es mas simple: si ya pasaron mas de 24 horas desde el ultimo
  mensaje `INCOMING`, el backend bloquea nuevos salientes aunque el thread siga
  `OPEN` o `ARCHIVED`.
- `BAILEYS / WhatsApp`: la elegibilidad de envio no depende de una ventana Meta
  de 24 horas. La restriccion local ya implementada es distinta: si el contacto
  quedo bloqueado desde el flujo de WhatsApp, el backend invalida el envio
  saliente para ese actor hasta que el estado cambie.
- `Actor lifecycle / scoring`: `NEW` no es un estado derivado de score. Solo
  bootstrap indica que el actor aun no tiene señales persistidas. La evaluacion
  por score queda canonizada asi: `QUALIFIED` cuando el score alcanza el umbral
  alto configurable; `BLOCKED` cuando el score es menor que `0`; `CHURNED`
  como fallback para el resto de scores no terminales. El backend normaliza
  reglas legacy que aun representen `NEW` como transicion evaluable.
- `Thread control`: `updateThreadControl`, `archiveThread`, `reopenThread` y
  `ensureWhatsappThreadForContact` ya mantienen escrituras PostgreSQL y
  `thread_events` dentro de una sola transaccion, y distinguen no-op reales de
  cambios efectivos para no redoblar cache/WebSocket/auto-assign en retries.
- Con esto `CTX-003B` queda mitigado para `ThreadControlUseCase`. Lo que
  permanece abierto en Area 13 ya no es thread control, sino otras familias de
  flujos cross-resource: sobre todo envio saliente y consistencia DB->externo.

### Efectos externos y consistencia eventual

**Reglas:**

- Si participan PostgreSQL y otro recurso como Redis, BullMQ, WebSocket, HTTP
  externo, Vault o MinIO, no se debe llamar "atomico" al flujo. Debe declararse
  consistencia eventual, retry, reconciliacion o compensacion.
- No se debe ejecutar `queue.add()`, HTTP externo o WebSocket dentro de una
  transaccion DB sin excepcion documentada.
- Todo efecto externo despues de una escritura persistente debe declarar que
  pasa si el efecto falla.
- Todo efecto externo antes de una escritura persistente debe declarar que pasa
  si la persistencia falla.
- Los comandos salientes deben declarar una idempotency key o aceptar
  explicitamente el riesgo de duplicado.

**Deuda priorizada:**

- `CTX-004`: asimetria de envio saliente Meta/Baileys/FCA. Meta/Baileys envian
  externo antes de persistir; FCA persiste y luego envia fire-and-forget.

**Historial de deuda mitigada:**

- `CTX-002A`: `queue.add()` dentro de callback de transaccion Prisma en
  `messages.processor.ts` fue mitigado. El flujo de delegacion ahora calcula
  intenciones puras dentro de `$transaction` y ejecuta BullMQ despues del
  commit. Se conservan queue names, job names, payloads, `jobId`, attempts,
  backoff, remove policies y contexto OTel. Si la transaccion hace rollback, no
  hay enqueue; si `queue.add()` falla post-commit, el error no se silencia y el
  job padre puede reintentar con el mismo `jobId`.
- `CTX-002B` mitigado para el flujo de delegacion de `MessagesProcessor`
  mediante retry idempotente del job padre. Si `queue.add()` falla despues del
  commit, el error se relanza para que `Q_META_MESSAGES` reintente; la intencion
  se recalcula sin consumir flags internos de delegacion y conserva `jobId`
  estable (`thread_${externalEventId}` para `thread.msg.delegation` y
  `externalEventId` para `msg.delegation`). El caso ambiguo "job creado en
  Redis pero respuesta perdida" queda cubierto operacionalmente por el mismo
  `jobId`, evitando duplicar el job en el retry. El fallo queda registrado con
  queue, job name, `jobId`, `externalEventId`, parent job id, intento del job
  padre y error sanitizado, sin payload sensible.

### Recuperacion, reconciliacion y compensacion

**Regla de recuperacion:** todo flujo critico debe declarar si un estado
parcial:

- puede detectarse;
- puede repararse automaticamente;
- requiere reintento;
- requiere compensacion;
- requiere intervencion manual.

**Reglas:**

- Los retries solo son seguros cuando el flujo es idempotente o cuando existe
  reparacion/reconciliacion explicita.
- Si la fuente de verdad queda fuera de PostgreSQL, debe nombrarse el owner de
  reconciliacion.
- Los flujos de provisioning que cruzan cluster Postgres, tenant DB, Vault y
  seed inicial deben tener runbook o estado operacional verificable antes de
  automatizar mas.
- No se recomienda Transactional Outbox de forma generica. Solo se evalua en
  flujos donde una escritura comprometida seguida de un efecto externo perdido
  produce inconsistencia relevante.

**Flujos criticos iniciales:**

- Persistencia de mensajes entrantes.
- Envio saliente.
- Stage control.

**Flujos de riesgo alto iniciales:**

- Thread control.
- Assignment.
- Scoring seguido de transition enqueue.
- Callbacks N8N.
- Tenant provisioning.

### Niveles de riesgo

| Nivel | Criterio objetivo |
|---|---|
| Critico | Un fallo parcial puede dejar una escritura de negocio comprometida sin su estado derivado indispensable, o puede duplicar/perder mensajes visibles al cliente, y el retry actual no repara automaticamente. |
| Alto | Un fallo parcial puede dejar DB y BullMQ/Redis/WebSocket/HTTP externo desalineados, perder una transicion relevante, duplicar callbacks o producir historial/auditoria incorrecta; existe mitigacion parcial pero no cierre completo. |
| Medio | El estado final suele converger o el impacto es operacional/acotado, pero puede haber duplicados de notificacion, distribucion injusta, alertas perdidas o historial secundario incompleto. |
| Bajo | El fallo parcial no cambia la fuente de verdad principal, o el recurso afectado es recuperable por limpieza/reintento sin impacto funcional relevante. |

### Matriz resumida de flujos

| Flujo | Fuente de verdad | Frontera DB | Efectos externos | Idempotency key | Riesgo | Estrategia futura |
|---|---|---|---|---|---|---|
| Persistencia de mensajes entrantes | PostgreSQL: `event_history`, `thread_messages`, `threads`, `thread_events` | Mitigada: tx unica para message+thread+event+metadata+delegate flag | WebSocket, globito, SLA/notificaciones post-commit fuera de tx | `externalEventId`; `MESSAGE_INCOMING:${externalEventId}` / `MESSAGE_OUTGOING:${externalEventId}` | Critico | Mantener consistencia eventual post-commit; agregar observabilidad/reconciliacion para fallos de WebSocket, SLA y notificaciones. |
| Envio saliente Meta/Baileys | Sistema externo primero; luego PostgreSQL | Sin tx unica despues del envio externo | Meta Graph o Baileys, WebSocket | `messageExternalId` si existe; fallback random | Critico | Definir idempotency key de comando y reconciliacion si externo confirma pero DB falla. |
| Envio saliente FCA | PostgreSQL primero; FCA fire-and-forget despues | Persistencia local sin atomicidad con externo | FCA HTTP fire-and-forget, WebSocket | `externalEventId` random local | Critico | Definir estado `pending/sent/failed` o compensacion/reconciliacion de envio. |
| Stage control | PostgreSQL: `thread_stage_history`, `threads.thread_stage`, `threads.thread_flow` | Mitigada en `StageControlService.advanceStage`: tx unica + update condicional por stage esperado | Cache y WebSocket post-commit | `sessionId + fromStage + selectedOption + toStage` | Critico mitigado parcialmente | Mantener cache/WebSocket como consistencia eventual; revisar otros cambios de stage fuera de `advanceStage`. |
| Thread control | PostgreSQL: `threads`, `thread_flow`, `thread_events` | Mitigada en `ThreadControlUseCase`: tx unica para estado/flow/eventos cuando hay cambio efectivo | Cache, WebSocket/notificacion, auto-assign post-commit | Reintentos por estado final: no-op en vacio/ya archivado/ya reabierto; `THREAD_CREATED` y `THREAD_REOPENED` se registran en la misma tx local | Alto mitigado | Mantener consistencia eventual post-commit y observabilidad de fallos async; el riesgo principal ya no es transaccional sino de efectos externos perdidos. |
| Assignment | PostgreSQL: `threads`, `thread_events`, cursor RR | Update condicional por thread; cursor/capacidad fuera | WebSocket, SLA scheduling | `sessionId + assignee/currentAssignee` | Alto | Mantener updates condicionales; revisar capacidad por usuario y cursor round-robin. |
| Scoring -> transition enqueue | PostgreSQL score/lifecycle + BullMQ | Scoring en tx; enqueue fuera | BullMQ `Q_ACTOR_TRANSITIONS` | `externalEventId` / `triggerExternalEventId` | Alto | Definir retry/reconciliacion cuando score queda aplicado sin transition job. |
| Callbacks N8N | Redis/cache + PostgreSQL scoring | Scoring en tx; Redis done y enqueue fuera | BullMQ transition | `externalEventId` | Alto | Declarar idempotencia temporal vs durable; evaluar CAS o estado durable si se vuelve critico. |
| Tenant provisioning | Postgres cluster, tenant DB, Vault, seed user | No hay tx cross-resource | Vault, filesystem migrations | `tenantId`, `databaseName`, migration name, admin username | Alto | Runbook/estado de provisioning y lock operacional si se automatiza mas. |
| Media upload | MinIO | No aplica DB | MinIO, conversion local | File/session | Bajo/medio | Definir limpieza de huerfanos por edad si el volumen crece. |

### Checks implementados y propuestos

Implementado en `scripts/architecture-checks/checks/area-13-consistency.mjs`:

- `CONSIST-F1-critical-flow-without-runintransaction` (`fail`): detecta
  archivos criticos de Area 13 sin `runInTransaction` explicito.
- `CONSIST-F2-time-or-random-in-critical-consistency-flow` (`fail`): detecta
  `Date.now()` o `Math.random()` en flujos criticos donde no sirven como dedupe
  estable.
- `CONSIST-F3-post-commit-effect-inside-transaction` (`fail`): detecta cache,
  WebSocket, auto-assign, queue o HTTP externo dentro de bloques
  transaccionales criticos.

Pendientes para ampliacion futura:

- `CONSIST-W1-queue-in-transaction` (`warn`): ampliar cobertura repo-wide de
  `queue.add()` dentro de callbacks de `$transaction`.
- `CONSIST-W2-random-dedupe-key` (`warn`): ampliar deteccion de dedupe temporal
  fuera de los archivos criticos actuales.
- `CONSIST-W3-external-effect-in-transaction` (`warn`): ampliar a HTTP, BullMQ
  o WebSocket fuera del baseline inicial.
- `CONSIST-I4-state-change-audit-outside-transaction` (`info`): detectar
  cambios de estado seguidos de auditoria/historial fuera de una transaccion.
- `CONSIST-I5-on-conflict-early-return` (`info`): detectar
  `ON CONFLICT DO NOTHING` con retorno anticipado sin reparacion, lectura del
  existente o reconciliacion.

### Checks manuales

- Evaluar si un efecto externo perdido requiere compensacion, retry,
  reconciliacion o solo observabilidad.
- Decidir si un flujo amerita Transactional Outbox; solo cuando una escritura
  comprometida seguida de efecto externo perdido produzca inconsistencia
  relevante.
- Revisar si una condicion de carrera es aceptable por bajo impacto o requiere
  exclusion mutua.
- Validar claves naturales de idempotencia por proveedor externo.
- Determinar si Redis/cache puede ser fuente suficiente para un caso puntual.
- Revisar provisioning porque cruza DB cluster, tenant DB, Vault y seed inicial.

### Criterios para promover checks a `fail`

- El flujo y su owner estan inventariados.
- La regla tiene correccion mecanica o excepcion documentable.
- Los falsos positivos conocidos estan cubiertos por baseline o excepcion.
- El check no bloquea deuda historica fuera del alcance tocado.
- La severidad `fail` protege codigo nuevo o modificado, no refactors ajenos.

**No permitido:**

- Llamar atomico a un flujo que cruza PostgreSQL y Redis/BullMQ/WebSocket/HTTP
  externo/Vault/MinIO.
- Agregar efectos externos dentro de tx DB sin excepcion.
- Usar `Date.now()` o random como dedupe de una operacion que debe ser
  idempotente.
- Agregar nuevos callbacks/finalizers sin clave natural de idempotencia.
- Agregar escrituras posteriores a `thread_messages`/`threads` sin declarar
  comportamiento ante retry parcial.

**Estado:** activo. El baseline tecnico esta documentado y los flujos
criticos iniciales estan clasificados. `CTX-001` ya tiene mitigacion aplicada
en la frontera DB, pero no se marca como cerrado completo porque los efectos
externos post-commit siguen siendo consistencia eventual intencional. `CTX-002A`
esta mitigado: BullMQ se ejecuta despues del commit. `CTX-002B` esta mitigado
para el flujo de delegacion de `MessagesProcessor` mediante retry idempotente
del job padre; no se declara solucion general para todos los patrones DB
confirmada -> BullMQ. `CTX-003A` esta mitigado para
`StageControlService.advanceStage` y `CTX-003B` queda mitigado para
`ThreadControlUseCase`. `CTX-003C` queda mitigado para assignment de threads y
`CTX-003D` queda mitigado para la consistencia local de `MessageSendService`.
Los riesgos abiertos principales de Area 13 ya no son thread control ni
assignment local, sino reconciliacion de transporte/proveedor, otros flujos
cross-resource y observabilidad/retry de efectos post-commit. Ya existe un
checker de Area 13 para evitar regresiones en dedupe temporal y efectos
post-commit dentro de transacciones criticas.

**Historial de adopcion del area:**

- `CTX-001` mitigado en la frontera DB: transaccion unica para
  `thread_messages`, `threads`, `thread_events`, metadata de contacto/lead y
  `awaiting_first_incoming_delegate`.
- Propagacion de `Prisma.TransactionClient` a repositories y
  `ThreadEventService`.
- Reparacion DB cuando `inserted=false`, sin efectos externos duplicados.
- Dedupe estable: `MESSAGE_INCOMING:${externalEventId}` y
  `MESSAGE_OUTGOING:${externalEventId}`.
- Retry antiguo conservador mediante comparacion de `last_message_at` y
  `GREATEST`.
- Page echo queda dentro de frontera transaccional DB equivalente.
- Validacion ejecutada: `npm run lint` aprobado; 5 suites focalizadas
  aprobadas; 66 tests aprobados; pruebas de rollback, reparacion de duplicados
  y retry antiguo conservador.
- La suite completa no se registra como aprobada: en el sandbox falla por
  restricciones `listen EPERM 0.0.0.0` en specs HTTP.
- `CTX-002A` mitigado en `messages.processor.ts`: la transaccion retorna
  acciones post-commit de delegacion y los `queue.add()` se ejecutan fuera del
  callback transaccional. Validacion focalizada cubre no enqueue durante tx,
  rollback sin enqueue, thread delegation, message delegation, sin delegacion,
  opciones/jobId estables, error post-commit no silenciado y retry con mismo
  `jobId`.
- `CTX-002B` mitigado en `messages.processor.ts` para `thread.msg.delegation` y
  `msg.delegation`: el fallo post-commit se loguea y relanza, el retry del job
  padre reconstruye la misma intencion cuando el estado sigue elegible, se
  conserva el mismo `jobId`, y los tests cubren el caso ambiguo de enqueue
  creado con respuesta fallida.
- `CTX-003A` mitigado en `stage-control.service.ts`: `advanceStage` usa
  `runInTransaction`, propaga el mismo `Prisma.TransactionClient` a repository,
  actualiza `threads.thread_stage` con stage esperado, no crea historial
  pendiente cuando el update condicional falla, preserva `thread_flow` con
  first-write-wins, trata retries identicos como idempotentes sin duplicar
  historial, y ejecuta cache/WebSocket solo despues del commit.

**Etapas de adopcion pendientes:**

1. `CONSIST-F1-post-commit`: definir observabilidad de fallos post-commit y
   politica de retry/reconciliacion para WebSocket, SLA y notificaciones de
   mensajes entrantes.
2. `CONSIST-F2-db-bullmq`: auditar otros flujos DB confirmada seguida de
   enqueue BullMQ fallido; no asumir que la mitigacion puntual de
   `MessagesProcessor` aplica a otros processors.
3. `CONSIST-F3-envio-saliente`: cerrar reconciliacion por transporte/proveedor
   cuando el envio externo se confirma pero el proceso cae antes del cierre
   local definitivo.
4. `CONSIST-F4-callbacks-n8n`: decidir si idempotencia Redis TTL basta o si se
   requiere estado durable.
5. `CONSIST-F5-provisioning`: documentar runbook/estado de recuperacion para
   tenant provisioning.
6. `CONSIST-F6-checks-info-warn`: implementar checks en modo informativo cuando
   el baseline quede aprobado.
7. `CONSIST-F7-validacion-fuera-sandbox`: ejecutar suite completa en entorno
   sin restricciones `listen EPERM 0.0.0.0`.

**Baseline de severidad para futuros checks de Area 13:**

- `fail` inicial:
  - `src/meta-inbox/services/message-send.service.ts`
  - `src/actor/pipelines/msg-delegation-completion.service.ts`
  - `src/actor/pipelines/services/incoming-message-persistence.service.ts`
    solo en ramas donde una operacion de negocio critica puede confirmar DB y
    dejar inconsistente el estado derivado indispensable o duplicar/perder
    mensajes visibles sin retry reparador.
- `warn` inicial adicional:
  - callbacks N8N con dedupe temporal en Redis TTL.
  - dedupe temporal secundario basado en tiempo cuando no representa por si
    solo la fuente de verdad de una transicion critica.

**Regla de promotion para no meter ruido:**

- Si el hallazgo mezcla mas de una familia de decisiones todavia abiertas
  (frontera DB, policy del proveedor, retry, efectos post-commit), nace como
  `warn`.
- Solo pasa a `fail` cuando el metodo y su contrato de consistencia ya estan
  cerrados, la clave natural de idempotencia esta definida y el falso positivo
  esperado es bajo.

**Clasificacion actual acordada:**

- `ThreadControlUseCase` queda formalmente en `warn`, no en `fail`.
- El motivo no es bajar la exigencia, sino evitar un checker bloqueante sobre
  una zona donde todavia conviven:
  - transacciones parciales;
  - reglas distintas por proveedor/canal;
  - efectos post-commit;
  - semanticas de reapertura/manual/humano aun no cerradas por metodo.
- La promocion futura debe hacerse por subflujo cerrado, no por el archivo
  completo en bloque.

**Criterios de salida:**

- Cada flujo critico tiene fuente de verdad, frontera transaccional y clave de
  idempotencia documentadas.
- No existen nuevos efectos BullMQ/HTTP/WebSocket dentro de tx DB sin excepcion.
- Los cambios de estado nuevos declaran como se registra historial/auditoria.
- Los comandos salientes nuevos tienen idempotency key o aceptacion explicita
  de duplicado.
- Los retries de jobs/callbacks tienen comportamiento definido.

## Registro de excepciones

### EXC-001 - Master usa driver `pg` directo (cerrada 2026-07-10)

**Motivo:** aprovisionamiento cross-db y runtime master tienen necesidades que
no encajan completamente con el Prisma tenant.

**Alcance:** services master relacionados con provisioning/base master.

**Resolucion:** `pg` directo encapsulado detras de fronteras nombradas. Las
36 queries dispersas en 4 services se movieron a repository/gateway:

- `master-audit-log.service.ts` → `MasterAuditLogRepository` (sobre
  `MasterDatabaseService`, 1 query).
- `master-auth-bootstrap.service.ts` → `MasterAuthBootstrapRepository`
  (sobre `MasterDatabaseService`, 15 queries: seed de roles/permisos y
  bootstrap del superadmin).
- `master-tenants.service.ts` → `MasterTenantsRepository` (sobre
  `MasterDatabaseService`, 13 queries: lifecycle de tenant, telefonos,
  sesiones WA).
- `master-tenant-provisioning.service.ts` → `TenantDatabaseProvisioningGateway`
  (**gateway, no repository** — cada metodo abre su propia conexion
  `pg.Client` efimera hacia una DB que el propio flujo esta creando en ese
  momento: la DB de mantenimiento, o la DB de un tenant recien provisionado.
  No hay una DB propia conocida de antemano como en `MasterDatabaseService`,
  por eso la frontera correcta es un gateway de infraestructura, no un
  repository de dominio. 7 queries: crear DB, aplicar migraciones,
  sembrar superadmin).

`MasterDatabaseService` sigue siendo el unico punto que abre el pool fijo a
`MASTER_DATABASE_URL`; los 3 primeros repositories lo consumen. El gateway de
provisioning es la unica pieza master que sigue abriendo conexiones `pg`
propias, y esta documentado aca como diseño intencional, no como deuda.

**Riesgo aceptado:** mapeo de errores DB y transacciones del gateway de
provisioning quedan fuera de las convenciones Prisma (usa `pg.Client` crudo).
Aceptado porque Prisma no tiene forma limpia de conectarse a una DB cuya
connection string no existe hasta que el propio flujo la crea.

**Etapa asignada:** Area 5 - Repositories, Prisma y SQL raw. Cerrada.

**Criterio de salida:** cumplido para los 3 repositories. El gateway de
provisioning queda como excepcion permanente por diseño (no requiere ADR
adicional: la razon estructural ya esta documentada arriba); no se replica el
patron `pg.Client` efimero a dominios tenant sin justificacion equivalente.

### EXC-002 - Rutas externas sin envelope

**Motivo:** N8N, Meta, RAG o servicios internos pueden depender de shapes
historicos.

**Alcance:** solo rutas clasificadas como consumidor externo o cross-service.

**Etapa asignada:** Area 9 - Errores, envelope y observabilidad; Area 2 - Rutas
por consumidor.

**Criterio de salida:** clasificar ruta por consumidor y decidir contrato
explicito: envelope del panel, shape externo congelado, o adapter de
compatibilidad. No usar esta excepcion para rutas panel nuevas.

### EXC-003 - SQL raw remanente en services (cerrada 2026-07-10)

**Motivo:** parte del backend nacio antes de la frontera repository actual o
usaba SQL/DDL que todavia no habia sido movido a una frontera mas precisa.

**Inventario original y resolucion:**

- `src/actor/transitions/transition-rules.service.ts` - **resuelto**: query
  extraida a `transitions/repositories/transition-rules.repository.ts`
  (`TransitionRulesRepository.findActiveOrderedByPriority(tx)`); el service
  solo conserva la logica de matching/policy.
- `src/actor/pipelines/services/delegation-gate.service.ts` - **resuelto**:
  toda persistencia (incluida la LATERAL JOIN raw) extraida a
  `pipelines/repositories/delegation-gate.repository.ts`
  (`DelegationGateRepository`); el service conserva solo las reglas de
  bloqueo/elegibilidad y el armado del payload. Firmas publicas sin cambios;
  `MessagesProcessor` no requirio modificaciones.
- ~~`src/meta-inbox/services/meta-inbox-schema.service.ts`~~ - **retirado
  2026-07-10**, ver Area 6.
- `src/database/prisma/prisma.service.ts` y
  `src/master/master-prisma.service.ts` - **no resueltos, reclasificados
  como excepcion permanente**: ver `EXC-004`. No son deuda, son
  infraestructura (el smoke check vive en la clase que define la conexion
  misma; no hay repository al que moverlo).

**Regla que queda vigente:** codigo nuevo debe ir a repository/infraestructura
adecuada o justificar excepcion explicita. Al tocar un dominio con repository
existente, no agregar SQL raw disperso en service.

### EXC-004 - `PrismaService` directo fuera de repository, permanente por diseño

**Motivo:** hay 3 casos donde `PrismaService`/`PrismaClient` se usa
directamente en un service, y no es deuda migrable a repository porque la
clase misma es la frontera de infraestructura, o porque la API de un paquete
de terceros (`@nestjs/terminus`) exige recibir la instancia directa.

**Inventario:**

- `src/database/prisma/prisma.service.ts` - el `$queryRawUnsafe('SELECT 1')`
  vive dentro de la clase que extiende `PrismaClient` y gestiona su propio
  ciclo de vida (`onModuleInit`/`onModuleDestroy`). No existe "afuera" al que
  moverlo: es la conexion misma, no un consumidor de ella.
- `src/master/master-prisma.service.ts` - mismo caso, para la conexion
  master.
- `src/health/health.service.ts` - `PrismaHealthIndicator.pingCheck('database',
  this.prisma)` es la API oficial de `@nestjs/terminus`: el indicador exige
  recibir la instancia de `PrismaService`/`PrismaClient` directamente, no una
  abstraccion de repository.

**Alcance:** solo estos 3 archivos. Cualquier otro service que quiera
inyectar `PrismaService` directamente (fuera de estos 3 o de un
`*.repository.ts`) no aplica esta excepcion y debe ir a repository o
justificar un EXC-005 nuevo.

**Etapa asignada:** Area 5 - Repositories, Prisma y SQL raw.

**Criterio de salida:** ninguno pendiente — son permanentes por diseño, no
por deuda. Se revisan solo si cambia la libreria (`@nestjs/terminus`) o el
patron de conexion Prisma (`@prisma/adapter-pg`).

## Revision de deuda historica por area

Cada area debe mantener su deuda historica identificada y con etapa. El formato
minimo es:

```text
ID:
Area:
Archivo(s):
Motivo historico:
Riesgo:
Etapa:
Criterio de salida:
Estado:
```

Estados permitidos:

- `inventariado`
- `en revision`
- `elevado a cumplimiento`
- `excepcion con ADR`
- `retirado`

## Roadmap de adopcion

**Historial de adopcion:**

- `ARCHITECTURE.md` ya existe como baseline normativo versionado.
- El plan privado de gobernanza ya vive en `docs-internal`.
- `architecture:check` ya existe y ya se usa para enforcement por area.
- Prisma/SQL raw ya tiene inventario y enforcement documentado en Areas 5 y 6.

**Pendientes:**

1. Seguir inventariando deuda historica por area con criterio de salida donde
   aun falte precision.
2. Agregar metadata de consumidor para endpoints nuevos cuando el mecanismo se
   cierre.
3. Pilotear `API-GOV-001` en una ruta panel no critica.
4. Subir checks de `warn` a `fail` solo cuando el codigo y el baseline del area
   esten alineados.

**Fase 13 - Consistencia transaccional e idempotencia:**

1. Persistencia entrante.
2. Stage/thread control.
3. Enqueue DB -> BullMQ.
4. Envio saliente.
5. Callbacks N8N.
6. Provisioning.

## Validaciones base

Para cambios backend relevantes:

```bash
cd app/agora/api-backend-nest
npm run lint
npm test -- --runInBand
npm run prisma:validate
npm run prisma:validate:master
npm run architecture:check -- --area 1 --mode fail
npm run architecture:check -- --area 2 --mode fail
npm run architecture:check -- --area 3 --mode fail
npm run architecture:check -- --area 4 --mode fail
npm run architecture:check -- --area 5 --mode fail
npm run architecture:check -- --area 6 --mode fail
npm run architecture:check -- --area 7 --mode fail
npm run architecture:check -- --area 8 --mode fail
npm run architecture:check -- --area 9 --mode fail
npm run architecture:check -- --area 10 --mode fail
npm run architecture:check -- --area 11 --mode report
npm run architecture:check -- --area 12 --mode fail
npm run architecture:check -- --area 13 --mode fail
npm run ci:validate:full
```

`npm run ci:validate:full` es la validacion canonica para backend antes de
commit/push cuando el cambio puede afectar el workflow `ci-nest`.
