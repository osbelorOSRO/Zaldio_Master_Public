# Arquitectura del frontend (panel Agora)

Fecha de la primera version: 2026-07-08.

Este documento es la referencia oficial y viva de arquitectura del frontend.
Reemplaza al criterio implicito disperso en el codigo: cuando una regla de
aqui y el codigo existente no coincidan, el codigo esta desviado, no la
regla. Las desviaciones se corrigen de forma incremental (ver "Matriz de
cumplimiento") o se registran como excepcion explicita.

Origen y alcance completo del programa: `docs-internal/activos/PLAN_GOBIERNO_ARQUITECTURA_FRONTEND.md`.
Ese documento explica el porque y el orden de trabajo; este documento es el
que se consulta dia a dia para saber que regla aplica.

## Como usar este documento

Antes de implementar una feature nueva, o de tocar una responsabilidad ya
cubierta aqui:

1. Busca el area correspondiente (rutas, HTTP, server state, permisos, etc.).
2. Usa la interfaz oficial que ahi se indica.
3. Si el codigo existente que vas a tocar todavia no cumple la regla, no la
   repliques: migra ese punto de contacto o, si el costo excede el alcance de
   tu tarea, dejalo igual y no agregues un nuevo caso de la misma desviacion.
4. Si tu caso no encaja con la interfaz oficial, revisa "Registro de
   excepciones" antes de crear una variante nueva.

Un agente que va a escribir codigo en el frontend debe leer este archivo
antes de decidir donde vive un dato, como se llama al backend, o como se
protege una ruta.

---

## Area 1 — Rutas

**Regla:** `ROUTES` (`src/routing/registry.ts`) es la fuente unica de verdad.
Toda la metadata de una ruta (path, scope, permisos, navegacion, layout) se
declara ahi como dato tipado; router, sidebars, bottom nav y redirects se
derivan de `ROUTES`, nunca la duplican.

**Interfaz:**
- `src/routing/registry.ts` — array `ROUTES: RouteDefinition[]`.
- `src/routing/route-components.ts` — unica tabla `routeComponents` que
  acopla `path` con el componente React lazy-loaded (datos puros).
- `src/routing/render-route-page.tsx` — `renderRoutePage`, la logica de
  render (JSX) separada de la tabla de datos anterior.
- `src/routing/derived.ts` — getters derivados (nav de sidebar, redirects) a
  partir de `ROUTES`. Nada fuera de este archivo debe recorrer `ROUTES` a
  mano para producir navegacion.
- `src/routing/paths.ts` — constantes de path para no hardcodear strings en
  componentes.

**Split ya hecho (2026-07-08):** `registry.ts` es agregador puro. Las rutas
viven en:

```txt
src/routing/
  registry.ts             — agregador: ROUTES = [...PUBLIC, ...TENANT_MAIN, ...TENANT_SETTINGS, ...MASTER, ...LEGACY]
  routes.public.ts         — rutas sin sesion
  routes.tenant-main.ts    — sidebar/bottom nav principal tenant
  routes.tenant-settings.ts — submenu de configuracion tenant + su chrome hidden + SETTINGS_GROUP_ICONS
  routes.master.ts         — panel master
  routes.legacy.ts         — stubs de redireccion de paths viejos (todas las areas)
```

`routes.legacy.ts` no estaba en la propuesta original del plan, se agrego
porque mejora la localidad (un cambio en Sales & Marketing ya no obliga a
leer 26 stubs de redireccion sin relacion) — justificado por el criterio de
"localidad del cambio" de las restricciones del plan. El orden de
`LEGACY_ROUTES` dentro del agregador no es load-bearing: los getters
derivados siempre filtran `!r.legacy` antes de usar el orden (ver
`derived.ts`), y `getLegacyRedirects()` no depende de la posicion.

**Checks automatizados** (`architecture:check`):
- path duplicado en `ROUTES` → fail
- ruta activa (`legacy: false`) sin entrada en `routeComponents` → fail
- ruta con `nav.slot !== "hidden"` sin `label` o `icon` → fail
- `registry.ts` por encima del umbral de lineas → fail
- ruta tenant/master sin `feature` ni `permission` → info (requiere criterio
  humano: puede ser apertura intencional, como `/tenant/home`)

**Estado actual:** area cumplida. `registry.ts` es agregador (31 lineas, bajo
el umbral). 0 paths duplicados, 41/41 rutas activas con componente, sin
rutas visibles sin label/icon, sobre 77 rutas totales (36 legacy).

---

## Area 2 — HTTP y contratos

**Regla:** pages y components no llaman a `fetch`/`axios` directamente.
Consumen un hook o un service; el service usa la interfaz HTTP oficial.

**Interfaz oficial: `apiClient` (`src/lib/apiClient.ts`).**
Es una instancia de axios con `withCredentials: true`, interceptor de CSRF en
mutaciones y unwrap automatico del envelope `{ data, message, statusCode }`
del `TransformInterceptor` de NestJS. Es la opcion con menos boilerplate por
call site (no requiere `res.ok`, `res.json()` ni desempaquetar el envelope a
mano), y ya es el patron mas usado en el codigo (17 archivos).

`fetchJson` (`src/lib/fetchJson.ts`) existe como wrapper de `fetch` nativo con
la misma cookie de sesion y header CSRF, para casos donde se necesita la API
nativa de `Response` (streaming, blobs, headers de respuesta especificos).
**Hoy no hay ningun caso en el codigo que use `fetchJson` por esa razon** — es
una segunda interfaz para la misma responsabilidad sin diferenciador tecnico.
Tratar los usos actuales de `fetchJson` como deuda de migracion hacia
`apiClient`, no como un patron valido para casos nuevos. Un caso nuevo que
necesite genuinamente la Response nativa (descarga de archivo, streaming) es
la unica excepcion aceptable para `fetchJson`; debe documentarse en
"Registro de excepciones".

**Regla:** `fetch()` directo (sin pasar por `apiClient` o `fetchJson`) no se
usa en `src/services`, `src/lib` ni en components/pages. `axios` no se
importa fuera de `apiClient.ts`.

**Auth:** la sesion viaja en una cookie httpOnly (`credentials: "include"`
en `apiClient`/`fetchJson`). `getAuthHeaders` (`src/utils/getAuthHeaders.ts`)
es un mecanismo previo de armar headers a mano; es redundante cuando el
caller ya usa `apiClient`, y es sintoma de migracion incompleta cuando
aparece junto a `fetch()` directo.

**Checks automatizados:**
- `fetch(` fuera de `lib/fetchJson.ts` → fail
- `axios` importado fuera de `apiClient.ts` → fail
- archivo que mezcla `apiClient` + `getAuthHeaders` en el mismo modulo → warn
- inventario de archivos que siguen usando `getAuthHeaders` → info

**Estado actual: area cerrada por completo (2026-07-08).** Los 12 archivos
con `fetch()` directo y los 6 archivos en `fetchJson` se migraron a
`apiClient` (`fcaConfig`, `stageTemplates`, `offers`, `shortcut`,
`integrationConfig`, `metaConfig`, `leads`, `authService`, `metaInbox`,
`socialPostings`, `reportesService`, `sticker`, `profileService`,
`estadisticas`, `CopysPlanesPanel`, `SalesAnalysisPanel`, `LeadCatalogPage`).
Se agregaron `getErrorMessage`, `isNetworkError` y `getErrorStatus` a
`apiClient.ts` para extraer el mensaje/estado del error de forma uniforme
sin que cada caller importe `axios` directo. Se eliminaron los 11 usos
redundantes de `getAuthHeaders` en archivos que ya usaban `apiClient`
(`accesos/services/*`, `remunerations/services/*`, `settingsService`,
`salesRecordService`) — el CSRF y las credenciales ya los pone `apiClient`
solo. Resultado: 0 `fetch()` directo, 0 `fetchJson` sin razon tecnica, 0
`getAuthHeaders` en todo `src/`, 0 fugas de `axios` fuera de `apiClient.ts`.

Descubrimiento del cierre: incluso la descarga de CSV (`reportesService.ts`,
que necesitaba `Response.blob()`) se resuelve con `apiClient` usando
`{ responseType: "blob" }` — no existe ningun caso real en el codigo que
justifique mantener `fetchJson` como excepcion permanente. Si aparece un
caso nuevo que sí lo justifique, documentarlo en "Registro de excepciones".

---

## Area 3 — Server state, React Query y estado local

**Regla:** todo dato remoto cacheable usa TanStack Query. El resto de
responsabilidades de estado se clasifica asi:

| Tipo de estado | Herramienta |
|---|---|
| Dato remoto cacheable (listas, detalle, config) | `useQuery` |
| Mutacion remota (crear/editar/borrar) | `useMutation` |
| Filtro compartible/navegable (deep link) | URL (search params) |
| Estado UI transitorio (modal abierto, tab activa) | `useState` / `useReducer` |
| Estado global real (usuario autenticado, tema) | Context |

**Interfaz:** query keys tipadas por dominio, con la forma:

```ts
export const metaInboxKeys = {
  threads: (filters: ThreadFilters) => ["metaInbox", "threads", filters] as const,
  messages: (sessionId: string | null) => ["metaInbox", "messages", sessionId] as const,
};
```

Los hooks de dominio consumen esas keys y los services del dominio; las
pages consumen los hooks, no `useQuery` directo ni el service.

**Excepcion documentada por defecto:** el patron `useEffect` + `useState` +
`setLoading`/`setIsLoading` para traer datos remotos es la desviacion mas
comun hoy y no debe replicarse en codigo nuevo. Migrar un caso existente a
Query no es obligatorio fuera del alcance de la tarea que lo toca, pero un
fetch remoto **nuevo** siempre entra por Query.

**Checks automatizados:**
- inventario de archivos con `useQuery`/`useMutation` vs. archivos con
  `useEffect` + `setLoading`/`setIsLoading` → info (no hay umbral de fail
  todavia; ver "Roadmap de enforcement")

**Estado actual: area cerrada por completo (2026-07-09).** Los 20
archivos con patron manual detectados el 2026-07-09 (14 en React Query
contra 20 manuales en ese momento) se migraron en un solo bloque, de
menor a mayor tamaño: `StickerPickerView.tsx`, `MasterUsersHubPage.tsx`,
`BotConfigPage.tsx`, `useOffers.ts`, `PreregistrarModal.tsx`,
`useFcaSessions.ts`, `useStageTemplates.ts`, `useRemuneracionesPage.ts`,
`useContactsList.ts`, `useThreadAssignmentSettings.ts`, `ProfilePage.tsx`,
`useTenantUsers.ts`, `LeadsPage.tsx`, `HomeAgente.tsx`,
`useEmployeeRoster.ts`, `MasterHomePage.tsx`,
`ConfiguracionRemuneracionesPage.tsx`, `MetaConfigPage.tsx`,
`Reportes.tsx`, `PipelinePage.tsx`. `npm run architecture:check` confirma
**37 archivos en React Query, 0 con patron manual**.

Patrones aplicados de forma consistente en los 20:

- **Listas cacheables** → `useQuery` con query key tipada por dominio
  (tupla inline `["dominio", "recurso", ...params]` cuando no valía la
  pena crear un archivo `*Keys.ts` para un solo hook; archivo dedicado
  — `remunerationsKeys.ts` — cuando la key se comparte entre varios
  hooks del mismo dominio, ej. `useEmployeeRoster.ts` y
  `useRemuneracionesPage.ts` comparten `remunerationsKeys.profiles()`
  porque son la misma data — mismo `obtenerPerfilesLaborales()` sin
  params).
- **Mutaciones que la UI necesita reflejar de inmediato** (alta/edición/
  borrado en una tabla visible) → `useMutation` + `qc.setQueryData` para
  parchear el cache directo, no `invalidateQueries` + refetch. Se detectó
  en la practica: `invalidateQueries` dispara un refetch real, y si el
  mock de un test no cambia su valor de retorno tras la mutación, la UI
  post-mutación no refleja el cambio esperado (pasó en
  `useOffers.ts`/`useFcaSessions.ts`/`useStageTemplates.ts`, los 3
  corregidos a `setQueryData`).
- **Refrescos disparados por eventos externos** (realtime, "botón
  actualizar" sin cambio de filtros) → `qc.invalidateQueries` con un
  key prefix (ej. `["leads"]`, `["pipeline"]`) en vez del viejo patron
  `refreshKey` (`useState` + bump manual) — invalidar por prefijo cubre
  tanto "los filtros cambiaron" (ya dispara solo) como "nada cambió pero
  quiero forzar" sin re-implementar la lógica dos veces.
- **Draft local que diverge del servidor hasta guardar** (formulario de
  configuración con "Guardar" explícito) → `useQuery` carga el valor
  inicial, un `useEffect` siembra el draft local la primera vez que
  llegan datos, y el draft vive aparte hasta el submit
  (`useThreadAssignmentSettings.ts`). No se fuerza todo a `useQuery`
  cuando hay edición local intencional.
- **Fetch compuesto con `Promise.allSettled`/`Promise.all` de fuentes
  independientes** (ej. `MasterHomePage.tsx`: tenants + 2 pings de
  salud) → una sola `queryFn` que hace el `allSettled` interno y
  devuelve un objeto combinado; no se fuerza una query por fuente
  cuando el consumidor solo necesita el resultado combinado.

Efecto colateral: los tests de `renderHook`/`render` de estos 20 archivos
(y sus pages consumidoras) pasaron a necesitar un wrapper
`QueryClientProvider` que antes no hacía falta — se agregó un
`renderPage()`/`createWrapper()` local por archivo de test (mismo patron
ya usado en `useMasterTenants.test.ts`, no una abstracción nueva). Tests
afectados: `OffersPage.test.tsx`, `FcaConfigPage.test.tsx`,
`BotConfigPage.test.tsx`, `StageTemplatesPage.test.tsx`,
`ProfilePage.test.tsx`, `MasterTenantUsersPage.test.tsx`,
`useEmpleadosPage.test.tsx`, `useRemuneracionesPage.test.ts`. Todos
siguen en verde (409/409 en la suite completa).

---

## Area 4 — Pages y hooks grandes

**Regla:** una page compone la experiencia; no concentra datos, permisos,
sockets, filtros, seleccion y mutations al mismo tiempo. Cuando un archivo
cruza el umbral, el primer paso es identificar responsabilidades mezcladas y
extraerlas — no es una regla de "dividir por dividir".

**Umbrales:** page > 400 lineas, hook > 250 lineas → warning (fail
progresivo segun roadmap de enforcement).

**Patron aplicado (piloto MetaInbox, completado 2026-07-08):**

```txt
modules/metaInbox/hooks/
  metaInboxKeys.ts              — query keys (Area 3)
  selectionReducer.ts           — reducer + tipos de seleccion (statusView, selectedSessionId, etc.)
  useMetaInboxPermissions.ts    — canManageAssignments/hasControlAgentes/currentUserId
  useThreadRealtime.ts          — socket + merge de cache (Area 7)
  useThreadAssignment.ts        — candidatos/settings/permisos de asignacion
  useThreadMessageActions.ts    — enviar texto/media/sticker
  useThreadLifecycleActions.ts  — control/reopen/claim/release/assign/bloqueo
  useThreadActions.ts           — composición de los 3 anteriores (mismo shape que antes del split)
  useMetaInbox.ts                — composition root: filtros, query de threads,
                                    filteredThreads, seleccion + auto-select, compone
                                    useThreadRealtime + useThreadActions
```

La page (`MetaInboxPage.tsx`) sigue consumiendo un unico `useMetaInbox()` —
el split fue puramente interno, sin tocar contratos de componentes. Cada
pieza toma sus dependencias como parametros explicitos en vez de leer
variables compartidas de un closure gigante:

```ts
const permissions = useMetaInboxPermissions(tokenData);
// ...query de threads, filteredThreads, selection reducer...
const { mergeThread } = useThreadRealtime({ qc, qKey, statusView, ...permissions, selectedSessionId });
const actions = useThreadActions({ selectedThread, mergeThread, setError, onSelectionPatch, onSelectThread, ...permissions });
```

**Checks automatizados:**
- page mayor al umbral → warn
- hook mayor al umbral → warn

**Estado actual (actualizado 2026-07-08 tras pasada de react-doctor):** una
pasada de limpieza automatizada ya resolvio 6 de las 13 pages originales
(`MasterTenantsPage`, `WhatsappAdsPage`, `ThreadAssignmentSettingsPage`,
`LeadsPage`, `ConfiguracionRemuneracionesPage`, `RemuneracionesPage`,
`EmpleadosPage`), extrayendo `components/` y `hooks/` junto a cada page.
**0 pages sobre 400 lineas** — cerrado 2026-07-09 (ver piloto de
`BotConfigPage` mas abajo).

`useEmpleadosPage.ts` (piloto completado 2026-07-08, segundo caso tras
MetaInbox) paso de 660 a 122 lineas, separado en 4 hooks por dominio —
mas limpio que el split de react-doctor, que solo lo habia movido tal cual:

```txt
remunerations/hooks/
  useEmployeeRoster.ts        — listado de colaboradores + edicion de contrato (189)
  useSalaryHistory.ts         — historial salarial del colaborador en edicion (143)
  usePrevisionesHistory.ts    — historial de previsiones (140)
  useVacationManagement.ts    — periodos legales + solicitudes de vacaciones (226)
  safeLoad.ts                 — helper compartido (404 tolerante) (16)
  useEmpleadosPage.ts          — composition root: deriva userId del colaborador
                                  en edicion, pasa onProfileChanged/hireDate entre
                                  hooks, orquesta startCreate/startEdit/cancelEdit/
                                  deleteProfile entre los 4 dominios (122)
```

No habia suite dedicada a `useEmpleadosPage` antes del split (hueco de
cobertura preexistente). Se agrego `src/test/useEmpleadosPage.test.ts`
(21 tests) cubriendo los 4 dominios a traves del hook publico: carga
inicial, busqueda, crear/editar/cancelar/guardar/eliminar perfil, alta de
historial salarial y de previsiones, y el ciclo completo de vacaciones
(período, solicitud, anulacion) — incluyendo el guard de `confirm()` en
cada operacion destructiva. Los 21 tests pasaron a la primera corrida,
confirmando que el split no cambio comportamiento. Validado ademas por
`tsc`, `lint`, la suite completa (310/310) y `build`; `EmpleadosPage.tsx`
no se toco (mismo shape de retorno).

`useMetaInbox.ts` (piloto completado 2026-07-08) paso de 933 a 378 lineas,
separado en 8 archivos por responsabilidad (ver patron arriba); 7 de los 8
ya estan bajo el umbral. El composition root bajo despues a 349 lineas
(2026-07-09, bugfix que elimino la auto-seleccion de thread por defecto —
ver mas abajo) y sigue por encima
del umbral de 250 — es el balance aceptado entre separar responsabilidades
y no fragmentar en exceso una cadena de dependencias genuinamente
interconectada (statusView alimenta la query de threads, que alimenta
filteredThreads, que alimenta los efectos de seleccion); dividirlo mas
hubiera significado repartir esa misma cadena entre archivos sin reducir su
complejidad real. Validado con los 22 tests existentes de
`useMetaInbox.test.ts` (incluye casos de timing de seleccion) mas la
suite completa (289/289), sin cambios de comportamiento.

**Bugfix de comportamiento (2026-07-09, post-piloto):** cuatro reportes de
producto sobre MetaInbox, resueltos en el mismo composition root y sus
consumidores directos:

- **Ningun chat se abre por defecto.** El efecto de auto-seleccion elegia
  `threads[0]` apenas cargaba la lista (o al cambiar de filtro/tab/busqueda
  via `selectFirstVisibleThread`) si no habia seleccion — abria un chat que
  el usuario nunca pidio. Se elimino esa rama por completo; el efecto de
  `useMetaInbox.ts` ahora **solo** reacciona a un deep link explicito
  (`?sessionId=`/`?actor=` en la URL, ej. "Ver en inbox" desde
  Leads/Pipeline/Home — es una navegacion explicita, no una apertura por
  defecto). `getFilteredThreads`/`selectFirstVisibleThread` se eliminaron
  enteros por quedar sin uso.
- **Un chat solo se abre por doble click en la tarjeta del sidebar, o por
  el boton de panel lateral de esa tarjeta.** `ThreadItem.tsx` usaba
  `onClick` (un solo click) para seleccionar — se cambio a `onDoubleClick`.
  El boton de panel (`onViewDetail`) ya era single-click y sigue igual,
  es el segundo camino valido para abrir.
- **Auto-scroll al ultimo mensaje al entrar a un chat.** No existia
  ninguna logica de scroll en el modulo. `MetaInboxPage.tsx` ahora tiene
  un `ref` sobre el contenedor de mensajes y un `useEffect` que hace
  `scrollTop = scrollHeight` cuando cambia `selectedSessionId` o termina
  `loadingMessages`.
- **El borrador del composer (texto + adjunto pendiente) se mezclaba
  entre chats** — al cambiar de thread sin enviar, el texto quedaba en el
  input y se podia enviar por error al chat equivocado. `useComposer()`
  paso a `useComposer(sessionId)`: mantiene un mapa `Record<sessionId,
  {text, media}>` en vez de un solo `useState` plano, con el mismo patron
  de aislamiento por sesion que ya usaba `useContactForm.ts`. Los paneles
  de UI (grabadora, respuestas rapidas, stickers) si se cierran al
  cambiar de chat — solo el texto/adjunto persiste por thread.

Un quinto reporte (sobrescritura de datos de contacto en edicion cuando
llega un mensaje nuevo del cliente) se investigo a fondo: `useContactForm.ts`
ya ignora `selectedThread` mientras existe un `contactDraft` para el mismo
`sessionId` (se verifico con un test dirigido que reproduce el escenario
exacto — el draft sobrevive intacto). No se pudo reproducir con el codigo
actual; queda abierto pendiente de mas detalle del reporte original antes
de tocar codigo.

Validado con `useMetaInbox.test.ts` (22 tests, 5 actualizados al nuevo
contrato sin auto-seleccion), `ThreadItem.test.tsx` (9 tests, 1 actualizado
a doble click), `useComposer.test.ts` (12 tests, 3 nuevos para aislamiento
por thread), `tsc`, `lint`, la suite completa (423/423) y `build`.

`ProfilePage.tsx` (piloto completado 2026-07-08, tercer caso) paso de 697 a
140 lineas. A diferencia de MetaInbox/EmpleadosPage (hooks grandes), aca la
mezcla era de UI: 5 tabs (Datos, Permisos, Seguridad, Apariencia, mas el
avatar) vivian como funciones dentro del mismo archivo. Se extrajeron a
componentes propios, cada uno dueño de su propio estado local:

```txt
modules/profile/
  shared.ts                    — constantes de estilo, tipos Tab, PROFILE_TABS (28)
  components/
    ProfileAvatar.tsx           — upload/quitar foto + validacion 1:1 (78)
    DatosTab.tsx                — edicion de datos personales (98)
    PermisosTab.tsx             — solo lectura de features del rol (32)
    SeguridadTab.tsx            — cambio de password + wizard 2FA (298, ver nota)
    AparienciaTab.tsx           — selector de tema (35)
  ProfilePage.tsx                — composition root: carga perfil, foto,
                                    logout, compone las 5 tabs (140)
```

`SeguridadTab.tsx` quedo en 298 lineas — no aparece en el check de pages
(su nombre no matchea `*Page.tsx`) ni es un hook, pero igual es grande
porque es un wizard genuino de 2 flujos x 3-4 pasos cada uno (password:
form→exito; 2FA: form→qr→confirmar→exito) con su propio reducer. Partirlo
mas hubiera significado separar un wizard cohesivo en piezas que solo
tienen sentido juntas.

No habia tests de `ProfilePage` antes del split. Se agrego
`src/test/ProfilePage.test.tsx` (15 tests, React Testing Library) cubriendo
navegacion entre tabs, edicion/guardado de datos, permisos por feature,
ambos flujos de seguridad (password y 2FA completos), cambio de tema, quitar
foto y logout. Los 15 pasaron a la primera corrida. Validado ademas por
`tsc`, `lint`, la suite completa (325/325) y `build`.

`MasterTenantUsersPage.tsx` (piloto completado 2026-07-08, cuarto caso) paso
de 636 a 163 lineas. Ya tenia 3 sub-componentes bien delimitados dentro del
mismo archivo (`TokenModal`, `PreregistrarModal`, `UserRow`) mas la logica
de datos/acciones de la page; se extrajeron manteniendo la convencion ya
usada por `useMasterTenants.ts` (mismo modulo):

```txt
master/pages/
  components/
    TokenModal.tsx              — modal de token (invitacion/reset/2FA) (57)
    PreregistrarModal.tsx        — modal de alta de usuario (89)
    TenantUserRow.tsx             — fila de tabla, modo lectura/edicion (228)
  hooks/
    useTenantUsers.ts             — listado + acciones admin + edicion inline (150)
  MasterTenantUsersPage.tsx        — composition root (163)
```

La fila (`TenantUserRow`) recibe callbacks angostos por accion
(`onResetPassword`, `onReset2FA`, `onUnblock`, `onRegenerateInvitation`) en
vez del `onAction(key, fn)` generico original — ya no necesita conocer
`tenantId` ni los nombres de las funciones del service, solo el `userId`.

No habia tests de esta page. Se agrego `src/test/MasterTenantUsersPage.test.tsx`
(13 tests) cubriendo carga/error/vacio, las 4 acciones administrativas
(reset password, reset 2FA, desbloqueo, regenerar invitacion) condicionadas
por estado del usuario, edicion inline (guardar y cancelar), y el modal de
preregistro completo. Los 13 pasaron a la primera corrida (tras un ajuste
de mi propio test: el boton de reset de password se identifica por su texto
visible "Reset PW", no por el `title="Reset contraseña"`). Validado ademas
por `tsc`, `lint`, la suite completa (338/338) y `build`.

`FcaConfigPage.tsx` (piloto completado 2026-07-09, quinto caso) paso de 596
a 207 lineas. Ya tenia 6 sub-componentes bien delimitados en el mismo
archivo (`ConfigField`, `EnabledToggle`, `Section`, `MqttStatusBadge`,
`EnabledBadge`, `CreateSessionModal`) mas dos responsabilidades de datos
mezcladas en la page: el CRUD de sesiones y el listener realtime de estado
MQTT.

```txt
integrations/
  fcaShared.ts                   — tipos Tab/SessionField, ENCRYPTED_FIELDS, TABS (13)
  components/
    ConfigField.tsx               — campo editable/revelable generico (140)
    CreateSessionModal.tsx         — modal de alta de sesion (86)
    EnabledToggle.tsx, MqttStatusBadge.tsx, EnabledBadge.tsx, Section.tsx
  hooks/
    useFcaSessions.ts              — listado + CRUD de sesiones (90)
    useFcaMqttStatus.ts            — adapter realtime del evento fcaMqttStatus (30)
  FcaConfigPage.tsx                 — composition root (207)
```

`useFcaMqttStatus.ts` es un adapter real (encapsula el `socket.on`/`off` y
expone solo el estado). Queda cubierto por la excepcion de Area 7 para
listeners realtime de un solo archivo co-ubicados con el hook consumidor.

`integrations/` alberga 3 pages (`Bot`/`Fca`/`Meta`Config), por eso el
archivo de constantes se llamo `fcaShared.ts` (no `shared.ts` a secas) para
no ser ambiguo con las otras dos.

No habia tests de esta page. Se agrego `src/test/FcaConfigPage.test.tsx`
(13 tests) cubriendo carga/vacio/error, seleccion automatica de la primera
sesion, cambio de tab, toggle de habilitado, edicion y revelado de campos,
eliminar sesion (con guard de `confirm()`), alta de sesion con validacion
de formato de `session_key`, y una simulacion del evento realtime
`fcaMqttStatus` (capturando el callback pasado a `socket.on` e
invocandolo manualmente). Los 13 pasaron a la primera corrida (tras un
ajuste de mi propio test por un texto duplicado en pantalla). Validado
ademas por `tsc`, `lint`, la suite completa (351/351) y `build`.

`OffersPage.tsx` (piloto completado 2026-07-09, sexto caso) paso de 457 a
106 lineas. Ya tenia el modal de edicion (`OfferModal`) separado dentro del
mismo archivo; se completo el split con la tabla y el lightbox de imagen:

```txt
offers/
  shared.tsx                    — constantes (EMPTY_FORM, COLUMNS, DEFAULT_COLS), helpers de formato/busqueda (81)
  components/
    OfferModal.tsx                — formulario crear/editar (130)
    OffersTable.tsx                — tabla con columnas configurables (101)
    ImageLightbox.tsx              — vista previa de imagen (49)
  hooks/
    useOffers.ts                   — listado + busqueda + CRUD (86)
  OffersPage.tsx                    — composition root (106)
```

`shared.ts` se renombro a `.tsx` porque dos de sus helpers (`tipoBadge`,
`bool`) devuelven JSX.

Durante los tests de este piloto aparecio un bug real y preexistente (no
introducido por este cambio): `useColumnVisibility.ts` protegia con
try/catch la lectura de `localStorage` pero no la escritura (el `useEffect`
de guardado), asi que un entorno donde `localStorage` no esta disponible
(navegacion privada, cuota excedida, o el entorno de este test — Node 26
con su `localStorage` experimental interfiriendo con el de jsdom) rompia
toda la pagina. Se corrigio agregando el mismo try/catch al lado de
escritura, simetrico con el de lectura.

No habia tests de esta page. Se agrego `src/test/OffersPage.test.tsx`
(9 tests) cubriendo carga/vacio/error, busqueda, crear oferta, editar oferta
(confirmando que el `codigo` no se reenvia en el update), eliminar con
guard de `confirm()`, y el lightbox de imagen. Los 9 pasaron tras el fix
de `useColumnVisibility.ts` (sin el cual ningun test que montara la pagina
completa hubiera podido pasar). Validado ademas por `tsc`, `lint`, la
suite completa (360/360) y `build`.

`StageTemplatesPage.tsx` (piloto completado 2026-07-09, septimo caso) paso
de 494 a 99 lineas — mismo patron que `OffersPage` (catalogo con modal +
tabla de columnas configurables + CRUD), incluyendo un filtro server-side
con debounce de 400ms:

```txt
stages/
  shared.tsx                    — constantes, toEditForm, badge (79)
  components/
    TemplateModal.tsx             — formulario crear/editar (175)
    StageTemplatesTable.tsx        — tabla con columnas configurables (128)
  hooks/
    useStageTemplates.ts           — listado + filtro debounced + CRUD (97)
  StageTemplatesPage.tsx            — composition root (99)
```

No habia tests de esta page. Se agrego `src/test/StageTemplatesPage.test.tsx`
(9 tests) cubriendo carga/vacio/error, el filtro debounced (con
`vi.useFakeTimers` para controlar el `setTimeout` de 400ms sin esperarlo
en tiempo real), validacion de campos requeridos antes de habilitar
"Guardar", crear/editar/eliminar. Los 9 pasaron a la primera corrida.
Validado ademas por `tsc`, `lint`, la suite completa (369/369) y `build`.

`BotConfigPage.tsx` (piloto completado 2026-07-09, octavo caso — **ultima
page sobre el umbral**) paso de 414 a 81 lineas. Tenia 5 sub-componentes en
el mismo archivo (`Toggle`, `UrlField`, `WelcomeTextField`, `Section`,
`ChannelPanel`); el dato/estado restante (cargar configs por canal +
`handleUpdate`) era chico y se quedo en la page en vez de forzar un hook:

```txt
integrations/
  botShared.ts                   — CHANNELS + tipo Channel (10)
  components/
    Toggle.tsx, UrlField.tsx, WelcomeTextField.tsx, ChannelPanel.tsx (96)
    Section.tsx                   — REUTILIZADO de FcaConfigPage, con icon opcional agregado (19)
  BotConfigPage.tsx                — composition root (81)
```

`Section.tsx` (creado en el piloto de FcaConfigPage) tenia el mismo shape
que el `Section` que este archivo necesitaba, salvo por un icono — se le
agrego un prop `icon` opcional en vez de duplicar el componente (Area 8:
nace cuando reduce duplicacion real). Se reverifico que
`FcaConfigPage.test.tsx` (13 tests) siguiera pasando tras el cambio
compartido — paso sin ajustes.

No habia tests de esta page. Se agrego `src/test/BotConfigPage.test.tsx`
(9 tests) cubriendo carga/error, cambio entre los 4 canales (WhatsApp,
Fanpage, Instagram, Marketplace) con configuracion independiente por canal,
toggles de saludo/automatizacion, y edicion de los 3 campos editables
(texto de saludo, webhook de clasificacion, webhook de automatizacion). Los
9 pasaron tras un ajuste (dos botones con el mismo `aria-label` "Editar
configuración" en pantalla a la vez — se distinguio por orden de aparicion).
Validado ademas por `tsc`, `lint`, la suite completa (378/378) y `build`.

**Con este bloque, Area 4 cierra la parte de pages en 0/13** (13 pages
originales sobre 400 lineas, todas resueltas entre react-doctor y los 8
pilotos de esta sesion).

`useMasterTenants.ts` (piloto completado 2026-07-09, noveno caso — primer
hook fuera de MetaInbox) paso de 339 a 94 lineas, separado en 5 hooks por
dominio, mismo patron que MetaInbox (lista + detalle + sub-dominios +
realtime + `error` compartido pasado como parametro):

```txt
master/pages/hooks/
  useMasterTenantList.ts       — listado + formulario de alta (95)
  useMasterTenantDetail.ts      — status del tenant seleccionado + realtime de sesiones WA (116)
  usePhoneDraftsEditor.ts        — edicion local de telefonos + guardado (74)
  useTenantSessionActions.ts      — alta de sesiones WA + comandos (58)
  useClipboardFeedback.ts          — copiar al portapapeles con feedback (20)
  useMasterTenants.ts                — composition root (94)
```

`useMasterTenantDetail.ts` absorbe la suscripcion realtime de sesiones WA
(evento `sessions` del socket de wa-dashboard) — mismo criterio que
`useThreadRealtime`/`useFcaMqttStatus`: se queda co-ubicada con el hook que
consume sus datos en vez de fragmentarse mas.

No habia tests de este hook. Se agrego `src/test/useMasterTenants.test.ts`
(14 tests) cubriendo carga con auto-seleccion del primer tenant, totales,
alta de tenant, acciones de estado (suspender/reactivar/archivar) con
recarga condicional del detalle, carga del detalle y telefonos, edicion
local de telefonos + guardado (solo envia los no vacios), alta y comandos
de sesiones, copiar al portapapeles, y el evento realtime de sesiones
(filtrado por tenant). Dos ajustes durante la escritura: `vi.useFakeTimers()`
llamado antes del render bloqueaba el `waitFor` inicial de otro test que
corria justo despues (el timeout del primer test dejaba timers falsos sin
restaurar) — se movio a despues del load inicial; y el mock de
`socket.on` necesitaba tomar el **ultimo** registro del evento
`sessions`, no el primero, porque el efecto se re-suscribe cuando
`selectedTenantId` cambia (de `null` a un id real) y el mock no elimina
llamadas viejas de su historial aunque `socket.off` se haya llamado.
Los 14 pasaron tras esos ajustes. Validado ademas por `tsc`, `lint`, la
suite completa (392/392) y `build`.

Quedan 3 hooks sin tocar: `useRemuneracionesPage.ts` (266),
`useVentasPage.ts` (265), `useWaDashboard.ts` (270); mas `useMetaInbox.ts`
(349 tras el bugfix de 2026-07-09, aceptado como composition root del piloto).

`useRemuneracionesPage.ts` (decimo caso, 2026-07-09) paso de 266 a 101
lineas, separado en 3 hooks por dominio (paquetes de comision,
liquidaciones mensuales, vacaciones) mas la composicion raiz. `year`/
`month`/`profiles`/`loading` son compartidos por los 3 dominios y se
quedan en la raiz; `generatePayroll` cruza paquetes + liquidaciones
(regenera ambos), por eso tampoco se pudo mover a un solo sub-hook:

```txt
remunerations/hooks/
  useCommissionPackages.ts   — paquetes de comision del mes: generar/aprobar/anular, bono de calidad, preview semana corrida (101)
  usePayrollRuns.ts           — liquidaciones mensuales: aprobar/anular, componentes, bonos (83)
  useVacationRecords.ts        — vacaciones del mes: recarga propia via useEffect([year,month]) (48)
  useRemuneracionesPage.ts      — composition root: year/month/profiles/loading + load() + generatePayroll() (101)
```

No habia tests de este hook. Se agrego
`src/test/useRemuneracionesPage.test.ts` (6 tests) cubriendo la carga
inicial de perfiles/paquetes/liquidaciones, la recarga de vacaciones al
cambiar mes, `generatePayroll` (regenera ambos dominios y selecciona la
liquidacion del mes en vista), y delegacion a los 3 sub-hooks
(`createVacation`, `approvePackage`, `approveRun`). Los 6 pasaron sin
ajustes. Validado ademas por `tsc`, `lint`, la suite completa (398/398)
y `build`.

`useVentasPage.ts` (undecimo caso, 2026-07-09) paso de 265 a 94 lineas,
separado en 3 hooks por dominio (ventas, catalogo de ofertas, matriz de
precios), todos basados en React Query (a diferencia de los pilotos
anteriores, que eran mayormente estado local):

```txt
ventas/hooks/
  useVentasRecords.ts   — ventas del mes: query + puntos + navegacion mensual + CRUD + import CSV (146)
  useOffersCatalog.ts    — catalogo de ofertas: CRUD con fila optimista local para alta (65)
  usePriceMatrix.ts       — matriz de precios: CRUD con fila optimista local para alta (65)
  useVentasPage.ts          — composition root: tab + vendedores (query compartida) + mesNombre (86)
```

`tab` controla que query de catalogo/precios esta `enabled` y por eso se
quedo en la raiz junto con la query de `vendedores` (lookup compartido sin
dominio propio). Ya existia `src/test/useVentasPage.test.ts` (14 tests)
contra el contrato publico del hook — paso sin cambios, confirmando que
el split preservo la forma exacta del retorno original. Validado ademas
por `tsc`, `lint`, la suite completa y `build`.

`useWaDashboard.ts` (duodecimo y ultimo caso de esta tanda, 2026-07-09)
paso de 270 a 232 lineas. A diferencia de los pilotos anteriores, este
hook es un unico listener realtime (un solo `useEffect`, un solo socket,
una sola funcion de limpieza que llama `disconnectWaDashboardSocket()`):
partir el efecto en varios sub-hooks habria significado varios listeners
y cleanups compitiendo por el mismo socket sin necesidad real, violando
el criterio de Area 7 de no fragmentar un adapter realtime de un solo
archivo. El unico bloque separable sin tocar el ciclo de vida del socket
eran los comandos (`acciones`, que solo emiten eventos y no participan
del `useEffect`):

```txt
wa/hooks/
  useWaDashboardActions.ts   — comandos que emiten eventos al socket (generarQr, reiniciar, cerrarSesion, setAutomationPaused, refrescarStats, seleccionarSesion) (45)
  useWaDashboard.ts            — listener realtime unico (connect/disconnect/estado/stats/config/sessions/QR) + composicion (232)
```

No habia tests de este hook. Se agrego `src/test/useWaDashboard.test.ts`
(11 tests) cubriendo `available` segun endpoint configurado, suscripcion
a los 11 eventos del socket + al manager de reconexion al montar,
`onConnect` (marca conectado, pide sesiones/stats/estado, selecciona
sesion si `sessionId` viene dado), `onDisconnect`, actualizacion de
`estado`/`sessions`/QR, los comandos delegados (`generarQr`,
`seleccionarSesion`, `setAutomationPaused`), y la desuscripcion +
desconexion al desmontar. Los 11 pasaron sin ajustes. Validado ademas
por `tsc`, `lint`, la suite completa (409/409) y `build`.

**Con este bloque, Area 4 cierra tambien la parte de hooks**: de los 4
hooks sobre el umbral solo queda `useMetaInbox.ts` (349 lineas tras el
bugfix de 2026-07-09), aceptado como excepcion permanente de composition
root (ver piloto MetaInbox mas
arriba). `check-architecture.mjs` confirma 0 FAIL en el area.

---

## Area 5 — Formularios, submits, loading y errores

**Regla:** un formulario nuevo usa el patron de submit/error/saving vigente
o registra una excepcion documentada. No se introduce una libreria de forms
grande sin evaluar antes patrones pequenos.

**Interfaz oficial (2026-07-09, extraida de duplicacion real, no inventada):**

- **`src/components/ErrorBanner.tsx`** — `<ErrorBanner message={error} />`.
  Reemplaza el banner de error de accion/formulario (no confundir con el
  banner sticky de MetaInbox en `modules/metaInbox/styles.ts`, que es un
  caso de pagina completa, no de formulario). Devuelve `null` si `message`
  es falsy, asi que se puede renderizar incondicional sin `{error && (...)}`.
  Acepta un `className` opcional que **reemplaza** el default entero (no
  lo mezcla) para los layouts que necesitan padding/rounded distinto —
  evita el problema de que Tailwind no garantiza cual clase gana si se
  concatenan dos con la misma propiedad.
- **`src/components/SaveBar.tsx`** — `<SaveBar error saving disabled onSave
  label? savingLabel? />`. Combina `ErrorBanner` + boton primario con
  estado saving. `label`/`savingLabel` son opcionales (default "Guardar"/
  "Guardando...") para que cada formulario pueda darle un texto especifico
  (ej. "Guardar política").
- **Confirmacion antes de accion destructiva:** `confirm()` nativo del
  navegador (`if (!confirm("...")) return;`) es el patron vigente en 14+
  archivos — no se crea `ConfirmDialog` sin evidencia de que el nativo
  quede corto (bloqueo de accesibilidad, necesidad de contenido rico,
  etc.). Si aparece esa necesidad, ahi se evalua el componente.
- **Loading/Empty:** `src/components/LoadingState.tsx` y
  `src/components/EmptyState.tsx` (oficializados 2026-07-09 en Area 8, no
  aqui — son piezas genericas de estado de pantalla/panel/tabla, no
  especificas de formulario). Un caso de loading/empty dentro de un
  formulario usa esas mismas piezas; ver Area 8 para el detalle y el
  inventario de duplicacion que las justifico.
- **`useAsyncSubmit`/`useAdminMutation`/`FormSection`:** no se crean sin
  evidencia. Desde Area 3, la mayoria de submits ya pasan por
  `useMutation` (que da `isPending` gratis); no hay hoy un segundo patron
  de submit compitiendo que justifique una interfaz nueva.

**Estado actual: interfaz fijada y aplicada (2026-07-09).** El banner de
error estaba duplicado literal en 15 archivos — se extrajo `ErrorBanner` y
se migraron los 13 que correspondian a esta area (2 quedaron fuera:
`metaInbox/styles.ts` por ser un banner de pagina completa, no de
formulario, y el propio `SaveBar` que ahora lo usa internamente).
`SaveBar` existia ya en `assignment/components/` con el label
"Guardar política" hardcodeado y un solo consumidor — se generalizo
(label parametrizable) y se movio a `src/components/` como pieza
compartida oficial, reemplazando el archivo local.

Archivos migrados a `ErrorBanner`: `MasterTenantsPage.tsx`,
`MasterTenantUsersPage.tsx`, `MasterUsersHubPage.tsx`, `Agenda.tsx`,
`EditContactModal.tsx`, `HomeAgente.tsx`, `WhatsappAdsPage.tsx`,
`PipelinePage.tsx`, `LeadsPage.tsx`, `OffersPage.tsx`, `Reportes.tsx`
(2 usos: catalogo + preview), `StageTemplatesPage.tsx`,
`RespuestasRapidasView.tsx`. Validado con `tsc`, `lint`, la suite
completa (409/409) y `build`.

---

## Area 6 — Permisos y feature flags

**Regla:** el acceso se decide de forma consistente en rutas, navegacion,
botones, actions y hooks mediante la capa compartida de acceso. La lectura
directa de `user.permisos`/`user.features` queda concentrada en
`src/auth/access.ts` o en componentes que solo muestran el inventario de
features/permisos al usuario (ej. tab de perfil "Permisos").

**Interfaz oficial:** `src/auth/access.ts`

```ts
hasFeature(user, feature)
hasPermission(user, permission)
canAccessRoute(user, route)
canPerform(user, action)
```

`hasPermission` normaliza whitespace/case y soporta semantica `OR`/`AND`.
`canAccessRoute` evalua `RouteAccess` completo (feature + permission +
permissionLogic). `canPerform` concentra acciones de dominio que mezclan rol,
feature y permiso; hoy cubre `controlAgents` y `manageThreadAssignments`
con la misma semantica que ya usaba MetaInbox.

**Checks automatizados:**
- archivo (fuera de `ProtectedRoute`) que lee `user.permisos` directamente →
  warn

**Estado actual: area cerrada (2026-07-09).** Se creo
`src/auth/access.ts` y se migraron los consumidores operativos principales:
`ProtectedRoute.tsx`, `routing/derived.ts`, `HomePage.tsx`, `Ajustes.tsx`,
`WaControlPage.tsx`, `ProfilePage.tsx` y
`useMetaInboxPermissions.ts`. El caso marcado como pendiente en MetaInbox ya
usa `canPerform("manageThreadAssignments")` y `canPerform("controlAgents")`.
Se agrego `src/test/access.test.ts` cubriendo normalizacion de rol/permiso,
logica `OR`/`AND`, `canAccessRoute` y las dos acciones de MetaInbox.
`architecture:check` ya no reporta advertencias de Area 6.

---

## Area 7 — Realtime y sockets

**Regla:** cada dominio traduce sus eventos de socket mediante un adapter
tipado, no mediante `socket.on(...)` disperso en pages/hooks. Las pages
consumen hooks/adapters de realtime expuestos por el modulo.

**Interfaz por dominio:**

```txt
modules/<dominio>/realtime/
  subscriptions.ts
  handlers.ts
```

Cuando el adapter es un solo hook y la localidad mejora co-ubicandolo con el
hook consumidor, se permite `hooks/useXRealtime.ts` como forma compacta
(ver Registro de excepciones).

**Checks automatizados:**
- listener de socket fuera de una carpeta `realtime/` → info

**Estado actual: area cerrada (2026-07-09).** Los dos casos pendientes que
tenian `socket.on(...)` directo en Context/page se migraron a adapters:

- `context/realtime/useNotificationRealtime.ts` — suscribe
  `nuevoMensajeGlobito`, emite `conectar_usuario` y delega el alta de la
  notificacion al provider.
- `modules/tenant/settings/supervision/realtime/useQueueSupervisionRealtime.ts`
  — suscribe `metaInboxThreadUpsert` y delega el refetch del snapshot de
  supervision.

Se agrego `src/test/realtimeAdapters.test.ts` (3 tests) cubriendo
suscripcion, payload, audio, cleanup y delegacion de refresh.

Quedan 4 hooks con listener unico co-ubicado (ver excepcion en "Registro de
excepciones"), aceptados como adapters compactos porque cada uno es un solo
archivo, no un grupo de subscriptions/handlers:

- `modules/metaInbox/hooks/useThreadRealtime.ts` (piloto Area 4,
  2026-07-08) — primer caso: encapsula connectSocket + los listeners de
  thread-upsert/mensaje-nuevo + el merge de cache, expone `mergeThread`
  para que las mutations lo reusen.
- `modules/tenant/settings/integrations/hooks/useFcaMqttStatus.ts` —
  escucha `fcaMqttStatus` y mantiene el ultimo status por `session_key`.
- `modules/master/pages/hooks/useMasterTenantDetail.ts` — escucha
  `sessions` del socket de wa-dashboard (piloto `useMasterTenants.ts`,
  2026-07-09).
- `modules/wa/hooks/useWaDashboard.ts` — escucha 11 eventos del socket de
  wa-dashboard (piloto Area 4, 2026-07-09; ver ese piloto para el
  criterio completo de por que no se fragmento mas).

`src/services/socket.ts` es el singleton del socket compartido (lifecycle
`connect`/`disconnect`/`error` + helpers de suscripcion), infraestructura
base y no un adapter de dominio — queda fuera del alcance de esta regla, no
es una desviacion.

---

## Area 8 — UI compartida y diseno operativo

**Regla:** un componente compartido nace cuando reduce duplicacion real o
estabiliza una interaccion repetida. Criterio de aceptacion: consistencia,
accesibilidad, estados y mantenimiento.

**Interfaz inicial fijada 2026-07-09:** `LoadingState` y `EmptyState` viven en
`src/components/` como piezas compartidas para estados simples de pantalla,
panel, tabla o bloque. Nacen de duplicacion literal en Master Users Hub,
BotConfig, FcaConfig y Profile. Cada nueva pantalla que necesite el mismo
estado textual usa estas piezas y ajusta el `className` al contenedor.

**Inventario de decision cerrado 2026-07-09:**

| Patron | Evidencia encontrada | Decision de arquitectura | Regla para futuros cambios |
|---|---|---|---|
| `LoadingState` | Loading textual repetido en pages/paneles | Componente oficial en `src/components/LoadingState.tsx` | Todo loading simple usa `LoadingState`; textos especificos entran por `label`; layout entra por `className` |
| `EmptyState` | Empty textual repetido en pages/tablas/paneles | Componente oficial en `src/components/EmptyState.tsx` | Todo empty simple usa `EmptyState`; mensajes especificos entran como children; layout entra por `className` |
| `ErrorState` | Errores inline ya usan `ErrorBanner`; errores de pagina usan `ErrorPage`/`ChunkErrorPage` | Interfaz oficial vigente: `ErrorBanner` para errores inline | Cada error inline nuevo usa `ErrorBanner`; un estado de pagina completa usa `ErrorPage` o `ChunkErrorPage` segun contexto |
| `DataTable` | Muchas tablas, pero con celdas, acciones, permisos y anchos propios por dominio | Promocion por pasos: primero `TableShell`/`TableEmptyRow`; despues `DataTable` si dos tablas comparten definicion de columnas y render de filas | Una tabla nueva empieza local; si repite wrapper, empty row o paginacion existente, reutiliza esa pieza; si repite columnas declarativas en 2-3 tablas, se promueve `DataTable` con test |
| `PageHeader` | Headers existen en Agenda, Ads, WA, settings y pages master con acciones propias | Candidato valido para promocion | Cada nuevo header con titulo, descripcion y acciones mantiene shape `{ title, description, actions }`; al tercer uso equivalente se crea `PageHeader` |
| `Toolbar` | Toolbar real en Agenda/Usuarios y filtros de tablas | Candidato valido por familia de uso | Toolbars de busqueda/filtros/columnas usan naming consistente y separan estado en hook; una toolbar compartida nace por familia de dominio |
| `ActionButton` | Botones comparten estilo visual, pero el significado depende de accion, permisos y estado | Mantener botones locales con Lucide y estados explicitos | Acciones destructivas, primarias y secundarias usan estilos consistentes; se extrae `ActionButton` cuando las props sean menores que repetir el markup |
| `StatusBadge` | Badges existen para MQTT, enabled, permisos, stages y threads con semantica distinta | Mantener badges por dominio | Cada badge vive junto al lenguaje del dominio; se comparte solo la primitive visual cuando varios badges usen los mismos tonos, tamanos y estados |
| `SectionPanel` | Cards/paneles aparecen en dashboard, settings, remuneraciones y master | Candidato de layout, promocion gradual | Un panel compartido acepta `title`, `description`, `action`, `children`; se crea cuando reduzca duplicacion estructural |
| `ConfirmDialog` | `confirm()` aparece en 20+ acciones destructivas y ya tiene tests en varios hooks/pages | Prioridad alta para siguiente promocion | Nuevas acciones destructivas pasan por una interfaz confirmable; la promocion recomendada es `useConfirmAction` o `ConfirmDialog` con test de cancelar/confirmar |

Reglas de diseno visual ya vigentes (ver `CLAUDE.md` del repo): tokens CSS en
`src/styles/globals.css`, prohibido hex hardcodeado en JSX/Tailwind,
prohibido `/NN` de opacidad sobre tokens hex, iconos siempre Lucide React.

---

## Area 9 — Testing

**Regla:** los tests protegen interfaces oficiales y comportamiento critico.
La unidad bajo prueba es la interfaz que otro modulo consume: rutas derivadas,
helpers de acceso, services HTTP, adapters realtime, hooks de dominio y estados
reusables.

**Ubicacion canonica:** cada test vive en `src/test/` y usa sufijo
`*.test.ts` o `*.test.tsx`. El nombre refleja la interfaz protegida:
`useX.test.ts`, `XPage.test.tsx`, `dominio.service.test.ts`,
`routing.contract.test.ts`.

**Contratos obligatorios fijados 2026-07-09:**

- `src/test/routing.contract.test.ts` protege Area 1: paths unicos,
  componentes asociados, redirects legacy y navegacion derivada.
- `src/test/access.test.ts` protege Area 6: roles, permisos, features,
  `canAccessRoute` y acciones MetaInbox.
- `src/test/realtimeAdapters.test.ts` protege Area 7: suscripcion,
  emision y cleanup de adapters realtime.
- `src/test/uiStates.test.tsx` protege Area 8: `LoadingState` y `EmptyState`.

**Prioridad de cobertura siguiente:** HTTP services, query keys e
invalidaciones, hooks que componen server state, handlers de formularios y
componentes compartidos promovidos desde duplicacion real.

---

## Tooling

```bash
cd app/agora/frontend
npm run architecture:check
```

Script: `scripts/check-architecture.mjs`. Sin dependencias nuevas, solo
lectura del arbol `src/`. Corre los checks mecanicos de cada area arriba y
imprime `[FAIL]`/`[WARN]`/`[INFO]` ordenados por severidad.

**Fase actual: diagnostico, no enforcement.** El script siempre termina con
`exit 0`. Sirve para medir el estado real y alimentar la matriz de
cumplimiento de abajo, no para bloquear CI todavia.

**Roadmap de enforcement:** cuando una regla de un area este resuelta o en
migracion activa, subir su check de `WARN`/`INFO` a `FAIL` y agregar
`architecture:check` a `quality`:

```json
{
  "scripts": {
    "quality": "npm run type-check && npm run lint && npm run architecture:check"
  }
}
```

No activar `process.exit(1)` en un check mientras existan violaciones
conocidas sin plan de migracion: eso bloquea a cualquiera que toque un
archivo cercano por una razon no relacionada.

---

## Matriz de cumplimiento

Actualizada corriendo `npm run architecture:check` el 2026-07-09 (tras el
cierre de Area 7). Es una foto: vuelve a correr el comando para ver el
estado vigente.

| Area | Regla | Definida | Automatizada | Estado |
|---|---|---|---|---|
| 1. Rutas | `ROUTES` fuente unica, sin duplicados/huerfanos | Si | Si (fail) | Cumple. Split hecho 2026-07-08 (`registry.ts` 31 lineas, agregador puro) |
| 2. HTTP | `apiClient` como interfaz oficial | Si | Si (fail + warn) | Cumple por completo. Cerrado 2026-07-08: 0 `fetch()`, 0 `fetchJson` sin razon, 0 `getAuthHeaders`, 0 fugas de `axios` |
| 3. Server state | Query para datos remotos cacheables | Si | Si (info) | Cumple por completo. Cerrado 2026-07-09: 37 archivos en React Query, 0 con patron manual |
| 4. Pages/hooks | Umbrales 400/250 lineas | Si | Si (warn) | 0 pages, 1 hook sobre el umbral (13/13 pages resueltas; 12 pilotos completados 2026-07-08/09: MetaInbox, EmpleadosPage, ProfilePage, MasterTenantUsersPage, FcaConfigPage, OffersPage, StageTemplatesPage, BotConfigPage, useMasterTenants, useRemuneracionesPage, useVentasPage, useWaDashboard; unico pendiente: useMetaInbox.ts, 349 lineas, excepcion aceptada de composition root) |
| 5. Formularios | Patron de submit/error/saving comun | Si | No | Cumple. Cerrado 2026-07-09: `ErrorBanner`/`SaveBar` extraidos de 15 duplicados reales, 13 archivos migrados; loading/empty resueltos via `LoadingState`/`EmptyState` (Area 8); `confirm()` nativo documentado como convencion vigente sin extraer componente |
| 6. Permisos | Capa `hasPermission`/`hasFeature` compartida | Si | Si (warn) | Cumple. Cerrado 2026-07-09: `src/auth/access.ts` creado, `ProtectedRoute`, navegación derivada, Home, Ajustes, WA, Profile y MetaInbox migrados; `access.test.ts` cubre normalización, OR/AND, `canAccessRoute` y acciones MetaInbox |
| 7. Realtime | Adapters tipados por dominio | Si | Si (info) | Cumple. Cerrado 2026-07-09: `NotificacionContext` y `SupervisionPage` migrados a adapters en carpetas `realtime/`; 4 hooks con listener unico co-ubicado quedan como excepcion aceptada; `services/socket.ts` es infra base |
| 8. UI compartida | Componentes nacen por duplicacion real | Si | No | Cumple como mapa de decisiones. Cerrado 2026-07-09: `LoadingState`/`EmptyState` oficiales; `ErrorBanner` confirmado para errores inline; `DataTable`, `PageHeader`, `Toolbar`, `ActionButton`, `StatusBadge`, `SectionPanel` y `ConfirmDialog` clasificados con regla de promocion |
| 9. Testing | Tests de contrato para interfaces oficiales | Si | Si (fail + info) | Cumple. Cerrado 2026-07-09: 42 archivos `*.test.ts(x)` en `src/test/`; contratos obligatorios presentes para rutas, permisos, realtime y estados UI |

---

## Registro de excepciones

Formato para cada excepcion aceptada:

```md
### <area> — <archivo o patron>
- **Decision:** que se permite.
- **Razon:** por que la regla oficial no aplica aqui.
- **Alcance:** que archivos/casos cubre, y cuales NO.
- **Fecha:** cuando se acepto.
- **Revision:** cuando/con que condicion se revisa o retira la excepcion.
```

### Area 4 — `src/modules/metaInbox/hooks/useMetaInbox.ts`
- **Decision:** se permite superar el umbral de 250 lineas (349 lineas).
- **Razon:** es el composition root del piloto MetaInbox, ya reducido de
  933 a 378 lineas extrayendo todo lo separable (permisos, realtime,
  acciones de mensajeria/asignacion/ciclo de vida). Lo que queda es una
  sola pieza de estado acoplada: dos queries de threads/mensajes,
  filtrado, y dos `useEffect` de auto-seleccion que necesitan leer al
  mismo tiempo `threads`, `filteredThreads`, `selectedSessionId`,
  `chatManuallyClosed` y los `searchParams` de la URL. Partirlo mas
  significaria pasar 6-7 parametros de ida y vuelta entre dos archivos
  sin reducir complejidad real — fragmentacion cosmetica, no estructural.
- **Alcance:** cubre unicamente este archivo. No es precedente para dejar
  crecer otro hook sin intentar el split primero (los otros 12 pilotos de
  Area 4 si se partieron).
- **Fecha:** 2026-07-09.
- **Revision:** si el dominio MetaInbox suma una responsabilidad nueva
  (no solo mas lineas del mismo estado), se reevalua el split.

### Area 7 — listeners realtime de un solo archivo sin carpeta `realtime/`
- **Decision:** se permite mantener el listener de socket co-ubicado en
  el hook que lo consume (`hooks/useX.ts`) como adapter compacto.
- **Razon:** cuando el dominio tiene un unico archivo de listeners (no un
  grupo de subscriptions/handlers), una carpeta `realtime/` propia no
  agrega localidad real.
- **Alcance:** cubre `useThreadRealtime.ts` (MetaInbox),
  `useFcaMqttStatus.ts` (FCA), `useMasterTenantDetail.ts` (Master
  tenants, sesiones WA), `useWaDashboard.ts` (WA dashboard).
  `NotificacionContext.tsx` y `SupervisionPage.tsx` ya no usan listeners
  directos: delegan en `context/realtime/useNotificationRealtime.ts` y
  `supervision/realtime/useQueueSupervisionRealtime.ts`. `src/services/socket.ts`
  no es un caso de esta regla (es el singleton de infraestructura, no un
  adapter de dominio).
- **Fecha:** 2026-07-09.
- **Revision:** si alguno de los 4 dominios cubiertos suma un segundo
  archivo de realtime, se reevalua mover ambos a `realtime/`.

---

## Plantilla de feature nueva — checklist minima

Antes de crear una page/modulo nuevo:

- [ ] Ruta declarada en `routes.*.ts` (o `registry.ts` si el split no se hizo
      aun), con `access`, `nav` y componente en `routeComponents` completos.
- [ ] Todo fetch remoto cacheable usa `useQuery`/`useMutation` con query keys
      tipadas del dominio — no `useEffect` + `setLoading`.
- [ ] Todo call HTTP pasa por `apiClient` (o un service que lo use) — no
      `fetch()`/`axios` directo.
- [ ] Checks de acceso usan `hasFeature`/`hasPermission`/`canAccessRoute`/
      `canPerform` de `src/auth/access.ts`.
- [ ] Suscripciones realtime viven en un adapter `realtime/` del dominio/global
      o en un hook compacto aceptado como excepcion, con cleanup de listeners.
- [ ] Loading/error/empty usan los componentes compartidos vigentes si
      existen para el caso.
- [ ] Page se mantiene bajo 400 lineas y cada hook bajo 250; si no,
      identificar responsabilidades mezcladas antes de seguir agregando
      codigo al mismo archivo.
- [ ] Tests nuevos viven en `src/test/` (`useX.test.ts`, `XPage.test.tsx`).
- [ ] Si algun punto de esta lista no aplica, se documenta como excepcion en
      "Registro de excepciones", no se omite en silencio.
