# Changelog

## 4.12.0

### Changed
- Sistema de tokens de color: los tokens base (`background`, `foreground`, `card`, `primary`, `secondary`, `muted`, `muted-foreground`, `destructive`, `success`, `warning`, `border`, `input`) pasan de hex a canales RGB en `globals.css`, envueltos en `rgb(var(--x) / <alpha-value>)` en `tailwind.config.ts` — permite que las clases con opacidad (`bg-primary/10`, etc.) generen CSS real; antes Tailwind las descartaba en silencio
- Tema claro rediseñado: fondo `#E6E7F5` (no blanco), superficies elevadas (cards/popover/inputs/secundario/muted) en `#F0F0FA`, texto y bordes de íconos en negro para contraste; botones mantienen el hover naranja original; opacidad de las SVG de topografía unificada a 3% en ambos temas
- Eliminados todos los colores de paleta Tailwind hardcodeados (`emerald`, `rose`, `amber`, `sky`, `red`, `blue`, `purple`, etc.) en ~60 archivos del panel tenant/master — reemplazados por tokens del sistema; badges de estado multi-color colapsados a un único tratamiento neutro (el texto ya distingue el estado), `destructive` reservado para errores reales y acciones de borrado, íconos de canal (WhatsApp/Instagram/Facebook) diferenciados por forma en vez de color
- Botón de enviar mensaje del composer (Meta Inbox): reemplazado `hover:opacity-90` (casi imperceptible) por `hover:bg-primary-hover`, mismo patrón que el resto de los botones primarios
- Badge de estado MQTT conectado (integración FCA/Facebook): usa fondo/texto `primary` en vez de neutro, para destacar el estado positivo
- Dependencias del frontend: quitadas `@mui/material`, `class-variance-authority`, `clsx`, `framer-motion`, `jwt-decode`, `tailwind-merge` (sin uso real); `axios` actualizado a `^1.18.1` (vulnerabilidades conocidas en `^1.9.0`)
- Accesibilidad: agregado `type="button"`/`type="submit"` a botones sin tipo explícito, `aria-label`/`htmlFor` a controles sin nombre accesible, en todo el panel
- Correcciones de React: hooks condicionales, queries de TanStack Query mal destructuradas, y un componente recreado en cada render, corregidos en varios archivos de settings/master/metaInbox
- Código muerto eliminado: kit de UI sin uso (`components/ui/{button,input,label,select,switch}.tsx`, `lib/utils.ts`) y varios componentes/servicios huérfanos (`NotificacionesGlobito`, `SidePanel`, `commercialPreviewService`, utilidades de formato/dashboard sin imports reales)
- Agregado workflow de CI `react-doctor` (advisory, no bloqueante) para trackear salud del código React en cada PR/push a `main`

## 4.11.0

### Changed
- Submenú de Settings del sidebar tenant reestructurado: de lista plana de ~19 ítems a árbol de acordeones colapsables — "Sales & Marketing" (subgrupos Analytics, Sales Ops, Sales Settings), "Integrations" y "Admin", más "Supervision" como ítem de raíz. Renombrados a nombres en inglés más descriptivos (p.ej. "Ads WA" → "Ads Metrics", "Stages" → "Conversation Status", "Signals" → "Lead Scoring", "Lists" → "Lifecycle Thresholds") e íconos más específicos por ítem

## 4.10.1

### Fixed
- Las fechas de ventas se mostraban con un día de desfase en browsers con timezone distinta a UTC. Las fechas almacenadas como `@db.Date` (UTC midnight) ahora se renderizan siempre en UTC, y el backend extrae año/mes con métodos UTC para garantizar consistencia independientemente del timezone del proceso.

## 4.10.0

### Added
- Configuración de comportamiento del bot por canal de integración (WHATSAPP, META_PAGE, META_INSTAGRAM, FCA): saludo de bienvenida activable/desactivable con texto personalizable, URL de webhook de clasificación N8N configurable por canal, y webhook de automatización con interruptor independiente por canal
- Cuando la automatización está desactivada para un canal, los hilos entrantes nuevos se crean con `attention_mode = HUMAN` en lugar de `N8N`, enrutándolos directamente a la cola de agentes humanos
- Página de administración "Bot Config" en el panel tenant (`/tenant/settings/integrations/bot-config`) con controles por pestaña de canal

## 4.9.0

### Changed
- Tema oscuro migrado de paleta gris/carbón a azul marino: todos los tokens de superficie (`--background`, `--card`, `--muted`, `--accent`, `--border`, `--input`, `--glass-bg-*`, `--bubble-outgoing`) actualizados a variantes derivadas de `#080D1A`
- Header del panel tenant y master: eliminado efecto glass translúcido, ahora usa fondo sólido (`bg-background`)
- Sidebar tenant: Leads y Pipeline movidos del nav principal al submenú de Settings; sidebar principal queda con los 5 ítems fijos (Home, Contacts, Threads, Settings, Perfil)
- Sidebar master: círculo "M" reemplazado por el logo SVG; Perfil integrado al flujo del nav junto a los otros 4 ítems (mismo orden y resaltado que tenant)
- Ítem activo en sidebar: eliminado fondo translúcido (`bg-accent`), barra indicadora engrosada a 3 px, ícono activo con trazo más grueso

### Fixed
- lead-sales-analysis PATCH: infiere automáticamente `age_range` del RUT del contacto cuando el campo no se provee o llega como `NO_DEFINIDO`

## 4.8.1

### Fixed
- Pipeline y Leads: el flujo de un hilo se deriva dinámicamente de `stage_templates.thread_flow` cuando el campo `thread_flow` del hilo está vacío — los hilos históricos quedan clasificados automáticamente sin necesidad de backfill manual ni SQL en el VPS

## 4.8.0

### Added
- Sistema de seguimiento de leads: tabla `lead_sales_analysis` con resultado EN_PROCESO/GANADO/PERDIDO; N8N puede crear y actualizar vía `POST /api/meta-inbox/n8n/lead-analysis` y `PATCH /api/meta-inbox/n8n/lead-analysis/:sessionId`; N8N nunca sobreescribe datos ya ingresados por el operador
- Campo `thread_flow` en `threads`: se asigna automáticamente (primera escritura gana) cuando el hilo pasa por las stages trigger `intencion_ofertas` (offers_first), `intencion_requisitos` (precheck_first) o `intencion_humano` (handoff_human)
- Campos `thread_flow` y `flow_order` en `stage_templates`: permiten definir el orden de las stages por flujo desde la base de datos, sin harcodear orden en el código
- Bloqueo de cierre de hilo si resultado del lead es nulo o EN_PROCESO: el frontend muestra icono Ban en lugar de error toast; la API responde 422 `lead_result_required`
- Página `/leads`: tabla configurable con 12 columnas (visibilidad persiste en localStorage), panel de filtros colapsable (estado, modo, etapa, flujo, edad, sexo, resultado lead, rango de fechas), paginación de 50 por página, navegación directa al hilo desde la tabla
- Página `/pipeline`: board por flujo (Sin clasificar, Offers First, Precheck First, Delegación Humana), tarjetas de stage con conteo de leads y detalle expandible, orden de stages derivado de `stage_templates` en BD
- Tiempo real en `/leads` y `/pipeline`: ambas páginas suscriben al evento WebSocket `metaInboxThreadUpsert` y refrescan automáticamente los datos sin polling y sin botón manual

### Changed
- Endpoints `GET /api/panel/leads` y `GET /api/panel/pipeline` disponibles para el panel con guard `PanelJwtAuthGuard`
- Sidebar agrega entradas Leads y Pipeline bajo el feature flag `conversations`

## 4.7.0

### Added
- Fondo topográfico en tema claro: nuevo SVG naranja (`topografy_background_orange.svg`) que se aplica a opacidad completa en modo light
- Variables CSS `--topography-background` y `--topography-opacity` para controlar el fondo por tema en lugar de valores hardcodeados

### Changed
- Header del panel rediseñado: ahora ocupa el ancho completo (`left-0`) con `z-40`, el logo se movió al extremo izquierdo del header y actúa como toggle del sidebar
- Sidebar compacto ya no solapa al header: arranca en `top-16` y tiene altura `calc(100svh - 4rem)`, quedando cubierto por el header
- El fondo topográfico del panel de chat usa las variables CSS del tema en lugar del SVG oscuro hardcodeado

## 4.6.0

### Added
- Paquete `@agora/contracts`: contratos TypeScript compartidos entre servicios (tipos de mensajes WA, Meta, websocket, N8N, master)
- Sistema de auditoría: tabla `AuditLog` en Prisma + servicio de escritura en accesos y master
- JTI denylist: tabla `RevokedJti` en Prisma + servicio Redis para invalidar tokens en caliente (websocket y backend)
- Structured JSON logging en websocket y fb-backend: logger propio sin dependencias, emite a stdout en formato JSON con nivel, timestamp y requestId
- Correlación de requests: middleware `X-Request-Id` en websocket y fb-backend; ID propagado a logs y a llamadas upstream (Go transport)
- Endpoint `/health` en websocket con verificación de dependencias
- Dependabot configurado para npm y Docker en `.github/dependabot.yml`
- Plan maestro interno del proyecto actualizado fuera del repo publico

### Changed
- `apiKeyAuthMiddleware` (websocket): comparación de tokens migrada a `crypto.timingSafeEqual` vía `safeCompare`; caching de Vault con patrón stale-while-revalidate (TTL 5 min)
- `fb-backend/app.ts`: comparación de `FCA_INTERNAL_TOKEN` migrada a `safeCompare` con `timingSafeEqual`
- Autenticación JWT en websocket movida a `io.use()` (handshake), antes de upgrade; `socketManager` lee `socket.data.decoded` en lugar de reverificar
- CORS de websocket: eliminado bypass `origin.includes('100.')` — origen controlado por `PANEL_WEBSOCKET_CORS_ORIGINS` o fallback a las tres URLs de frontend
- `message-send.service.ts`: persistencia de mensajes salientes unificada en un solo servicio para todos los canales (WA, Meta, FB)
- `thread.service.ts`: split en servicios especializados — `thread-assignment`, `thread-sla-scheduler`, `thread-schedule-sla.utils`
- `actor/pipelines`: separación de `incoming-lead.service.ts` del pipeline principal
- Dockerfiles (api-backend-nest, websocket, fb-backend, wa-backend): actualizados a Alpine más reciente y dependencias parcheadas
- Procedimiento interno de rotación de credenciales N8N actualizado fuera del repo publico

### Fixed
- Variables runtime de media del frontend corregidas para que el panel reciba la URL publica esperada

## 4.5.1

### Fixed
- CVE-2026-12143 `form-data` y CVE-2026-48779 `ws` en `websocket`: actualizados a versiones parcheadas (0 vulnerabilidades)
- Job `security-semgrep` en CI: migrado de `pipx run` (no disponible en runner) a Docker con imagen pineada por SHA; `--config auto` reemplazado por `--config p/default` (compatible con `--metrics=off`)

## 4.5.0

### Added
- Jobs de seguridad en CI: `security-gitleaks` (detección de secretos), `security-semgrep` (SAST) y `security-trivy` (escaneo de vulnerabilidades en dependencias), todos en modo solo-reporte con artefactos JSON descargables
- `.gitleaks.toml`: allowlist para claves simuladas en archivos de test (`*.spec.ts`, `*.test.ts`)
- `.semgrepignore`: exclusión de `node_modules/`, builds, coverage y migraciones Prisma
- Gate `npm audit --audit-level=high` en CI y `quality-gates.yml` para `fb-backend`

### Fixed
- Vulnerabilidad alta `form-data` (GHSA-hmw2-7cc7-3qxx) en `fb-backend`: actualizado a `4.0.6`
- Vulnerabilidad en `multer` en `api-backend-nest`: actualizado a `2.2.0`

## 4.4.0

### Added
- Formulario de "Registrar venta" ahora permite buscar y vincular un lead ganado (`lead_sales_analysis`) por RUT, nombre o teléfono. Al seleccionarlo, la venta queda ligada a su thread de origen (`session_id`) y precarga RUT/nombre/teléfono
- Endpoint `GET /sales-record/leads-search` para buscar leads con resultado GANADO disponibles para vincular
- Validación al crear una venta vinculada: el `session_id` debe corresponder a un lead existente con resultado GANADO

### Fixed
- Dashboard: dona de ventas por modalidad mostraba "Portabilidad" en vez de "SALTA"
- Dashboard: pirámide etaria y filtro de sexo no reconocían los valores reales MASCULINO/FEMENINO (usaban M/F), dejando las barras de Hombres/Mujeres siempre en cero
- Con la vinculación de ventas a leads ganados, los KPIs "ventas vía thread" y "clientes convertidos" del dashboard —antes siempre en cero por falta de datos— comienzan a reflejar información real

## 4.3.0

### Added
- Dashboard operativo con permiso `control_estadistico`: funnel de ventas, actividad semanal, distribución por canal, ventas por modalidad (dona), pirámide etaria y KPIs de disponibilidad N8N/Precheck
- Endpoints REST bajo `/estadisticas/` (funnel, leads, ventas, semanal, canales, disponibilidad) con guard de permiso
- Soft delete en `sales_record` (`deleted_at`); todas las queries de negocio filtran registros eliminados
- Campo `session_id` en `sales_record` para ligar ventas a threads de origen; permite distinguir ventas vía thread de ventas externas
- Campos `lost_at_stage` / `lost_at_substage` en `lead_sales_analysis` para clasificar leads perdidos por etapa del funnel
- Permiso `control_estadistico` creado y asignado a roles `superadmin` y `supervisor`
- Auto-clasificación rango etario desde rango de RUT al registrar un lead
- Ping precheck fire-and-forget en delegación a N8N; resultado registrado en `thread_events` como `PRECHECK_PING`
- Registro de resultado de delegación N8N en `thread_events` como `N8N_DELEGATION`
- `PRECHECK_URL` incorporado a las plantillas de entorno

### Changed
- Sidebar: Dashboard y Supervision movidos al menú desplegable de Settings (acceso por permiso, no ítems fijos)
- Nginx frontend: `estadisticas` agregado al regex de proxy al backend
- Prepush audit: excluye `\${VAR}` (referencias de variable shell) del patrón de detección de contraseñas

## 4.2.0

### Added
- Panel "Copys planes" en el sidebar de Meta Inbox: lista desplegable de planes obtenida de la BD, al seleccionar uno muestra una tarjeta con el copy de oferta generado dinámicamente (nombre, beneficios, precio promocional y precio normal). Botón copiar al portapapeles y botón cerrar tarjeta.

## 4.1.0

### Added
- `frontend-master` — nuevo servicio en `docker-compose.yml` (`panel_frontend_master`, puerto 5174) que sirve el panel master con `FRONTEND_APP_SCOPE=master` y `FRONTEND_API_UPSTREAM=http://backend_master:4002`; antes no existía un container dedicado para el ámbito master

### Changed
- **Arquitectura de frontend: de un container a dos (uno por dominio)** — `panel_frontend` (tenant, puerto 5173) y `panel_frontend_master` (master, puerto 5174). El edge nginx simplifica a una sola `location /` por dominio; el routing de API queda íntegramente en el nginx interno del container
- `nginx.conf`: `proxy_pass` de API, WS y stickers cambiados de valor literal a variable (`set $api_up`/`set $ws_up`) para forzar resolución DNS diferida vía `127.0.0.11` en cada request — evita que IPs cacheadas al arrancar rompan el proxy cuando un container backend se reinicia con nueva IP
- Templates de entorno: añadido bloque `FRONTEND_MASTER_*` con variables del nuevo container (runtime URLs, upstreams internos, CSP por directiva)
- `ops/config/nginx/local-edge-origin.conf.example`: reescrito para la arquitectura de dos containers — vhosts tenant y master con `location = /runtime-config.js` (inyecta `appScope`) + `location /` con WebSocket passthrough; eliminado el routing de rutas API desde el edge
- Documentacion operativa interna actualizada con la decision de arquitectura frontend y edge nginx

### Fixed
- `MasterTenantsPage` devolvía cards vacías: `GET /tenants` (sin barra final) no hacía match en el regex `^/(tenants)/` del nginx — corregido a `(/|$)`
- 502 en master frontend al arrancar: nginx resolvía `backend_master` al iniciar y cacheaba la IP; si el container se reiniciaba con IP nueva, todas las peticiones fallaban con `Connection refused (111)` — resuelto con DNS diferido

## 4.0.0

### Changed
- Frontend: auditoría completa de estilos en 27 componentes y páginas — hex hardcodeados eliminados, tokens CSS con modificador `/n` corregidos (los tokens `--foreground`, `--border`, `--primary`, `--destructive` están definidos como hex en `globals.css`; Tailwind necesita RGB para calcular opacidad vía `/n`, por lo que `text-foreground/60` generaba CSS inválido y texto negro invisible sobre fondo oscuro)
- Tokens de opacidad normalizados: `text-foreground/60` → `text-muted-foreground`, `border-primary/40` → `border-primary`, `bg-destructive/10` → `bg-rose-500/10`, `hover:border-primary/40` → `hover:border-primary`; para opacidad sobre tokens semánticos se usa clase `opacity-N` separada
- Abuso de `bg-card` con efecto glass eliminado de vistas de lista, sidebars y estados vacíos; reemplazado por separadores `border-b border-border`, columnas `border-r border-border` y divisores `divide-y divide-border`
- `hover:text-white` reemplazado por `hover:text-foreground` en todos los componentes del panel
- Módulos migrados: `meta-inbox` (ThreadItem, ThreadSidebar, ChatHeader, ContactPanel, AttentionIcon, ChannelIcon), `wa-control`, `welcome` (NotificacionesPanel, WeeklyChart), `ventas` (CatalogoTable, PreciosTable, PuntosCard), `fca-config`, `meta-config`, `social-postings` (CalendarioMes/Semana/Día, DayCard, TareaForm, GaleriaImagenes), `reportes`, `agenda`, `whatsapp-ads`, `profile`
- Toggle de vista en Social Postings (Mes/Semana/Día) migrado del patrón pill `bg-muted` al tab bar estándar con `border-b border-primary`
- `WhatsappAdsPage`: separada en tabs Whatsapp/Marketplace con navegación por item; stats globales y por item como bloques inline con `border-b`; reducido a 2 cards por tab (preview de artículo + lista de conversaciones)
- `Reportes`: sidebar sin card, solo `border-r border-border`; filtros como grid de inputs sueltos; 0 elementos con `bg-card`

## 3.9.0

### Changed
- `wa-backend`: estado `automationPaused` migrado de `config-bot.json` a Redis (`wa:bot:paused`) — persiste entre reinicios sin depender de bind-mount de archivo
- `wa-backend`: eliminada la función de bloqueo/desbloqueo de WhatsApp desde el panel WaControl (era duplicado del bloqueo nativo disponible en Meta Inbox)
- `wa-backend`: agregado `ioredis` como dependencia; nuevo módulo `bot-state.ts` con in-memory + sincronización Redis
- `docker-compose` wa-backend: eliminado volume `config-bot.json`, agregadas variables `REDIS_INTERNAL_URL` y `REDIS_PASSWORD`
- Frontend WaControl: removida sección "Bloqueos" de `WaControlPage` y acciones `bloquear`/`desbloquear` de `useWaDashboard`

### Fixed
- Error `EISDIR` al pausar el bot: Docker creaba `config-bot.json` como directorio cuando el archivo no existía en el host al momento del despliegue

## 3.8.0

### Added
- `app/fb-go/` — microservicio Go (mautrix/meta) que reemplaza `fca-unofficial` como transporte MQTT de Facebook
  - Maneja el protocolo LightSpeed de Facebook vía `mautrix/meta`
  - `cookiePreservingRoundTripper` resuelve redirect geográfico `www→web.facebook.com`
  - Cache `threadTypes` para routing correcto de mensajes de Marketplace (`MARKETPLACE_SEND_MESSAGE`)
  - Cache `threadListings` para capturar título e imagen del anuncio desde metadatos del thread (`LSSyncUpdateThreadName`, `LSSetThreadImageURL`)
  - `parseListingTitle()` extrae título del formato `"NombreComprador · TítuloAnuncio"` (U+00B7)
- `fb-backend` reescrito para conectarse a `fb-go` vía WebSocket en lugar de `fca-unofficial`
  - Nuevo `go-transport.gateway.ts` — cliente WS con reconexión automática
  - `handle-go-event.usecase.ts` — forward de eventos con todos los campos de listing de Marketplace

### Fixed
- Session isolation FCA: cada `threadID` de Facebook genera su propio scope `FCA:FACEBOOK:{actor}:{threadID}` en NestJS — conversaciones de distintos anuncios de Marketplace ya no se mezclan en el mismo hilo
- `fca_marketplace_leads.title` e `image_url` ahora se populan correctamente para nuevos contactos desde Marketplace
- Primer mensaje de hilo de Marketplace después de cierre crea hilo nuevo (no reactiva el anterior)

### Changed
- `docker-compose.yml` incluye servicio `fb-go` (puerto 3100 interno)
- Frontend: estilos del fallback de carga movidos de `index.html` a `index.css`

## 3.7.0

### Added
- `ColumnPicker` — componente compartido de selector de columnas con checkboxes y persistencia en `localStorage`
- `useColumnVisibility` — hook compartido que gestiona visibilidad de columnas por página
- Selector de columnas + búsqueda aplicados a: Signals, Stages, Offers, Usuarios, Ventas
- Página Agenda (Contactos) rediseñada: de tarjetas a tabla con tabs por canal (WhatsApp / Instagram / Fan Page / Facebook), búsqueda, edición en modal y botón "Nuevo contacto"
- Fix backend: filtro `objectType=FACEBOOK` en `GET /meta-inbox/contacts` no aplicaba — ahora incluye FACEBOOK como valor válido

### Changed
- Encabezados de página unificados a Patrón A (`<section class="space-y-6">` + h1 directo sin card wrapper) en: OffersPage, StageTemplatesPage, FcaConfigPage, MetaConfigPage, WhatsappAdsPage, SocialPostingsPage, LeadCatalogPage, Agenda
- Estilo de tabla unificado en todas las páginas: `rounded-2xl border-border bg-card`, thead con `bg-muted`, filas con `divide-border` y `hover:bg-muted/30` — sin colores hexadecimales hardcodeados
- Hardcodes eliminados en Usuarios y VentasTable (`#2D2D2D`, `#141414`, `#666666`, etc.) → tokens del sistema
- Toolbar (búsqueda + selector de columnas) posicionado uniformemente fuera del card, entre el h1 y la tabla
- Integrations (FcaConfigPage, MetaConfigPage) removido el `max-w-3xl` para igualar ancho al resto de páginas

### Fixed
- Scroll horizontal no activaba en tablas con muchas columnas (Stages, Offers): corregido con `min-w-0` y `overflow-x-hidden` en el `<main>` del BaseLayout

## 3.6.0

### Added
- Paginación server-side en Meta Inbox (Threads): el endpoint `GET /meta-inbox/threads` acepta `statusView` (OPEN|ARCHIVED|CLOSED), `objectType` y `attentionMode` como filtros aplicados en la DB
- Botón "Cargar más" en el sidebar de threads — carga 50 conversaciones por página en vez de traer hasta 200 de un solo golpe
- `PROVIDER_OPTIONS` como constante fija en el frontend (PAGE, INSTAGRAM, WHATSAPP, FACEBOOK)

### Changed
- `useMetaInbox` migrado de `useQuery` a `useInfiniteQuery` con `PAGE_SIZE = 50`; el `queryKey` incluye `statusView`, `providerFilter` y `attentionFilter` — cada combinación de filtros tiene su propia cache independiente
- La SQL de `listThreads` filtra por status en la DB (`WHERE thread_status IN ('OPEN','PAUSED')` para tab OPEN, etc.) en vez de traer todos y dejar que el cliente descarte
- El sidebar muestra el conteo solo en la tab activa; las inactivas muestran solo el ícono
- Default de `limit` en el DTO baja de 100 a 50
- Swagger del endpoint `/meta-inbox/threads` actualizado para reflejar los nuevos parámetros reales

## 3.5.0

### Added
- Soporte de stickers entrantes y salientes en WhatsApp (Baileys)
  - Entrantes: se descargan, suben a MinIO y se renderizan en el chat como imagen 120×120 sin borde
  - Salientes: nuevo endpoint `POST /meta-inbox/threads/:id/send-sticker` + galería en el compositor
- Bucket `stickers` en MinIO con 46 stickers oficiales de WhatsApp (Cuppy + Working From Home)
- Endpoint `GET /stickers` — lista los stickers del bucket para el panel humano
- `StickerPickerView` — galería flotante en el compositor del meta-inbox
- `MinioService.listBucketFiles` — lista objetos de cualquier bucket como URLs públicas
- Tipo `'sticker'` propagado end-to-end: wa-backend → NestJS → frontend
- Rediseño del grabador de voz: tarjeta flotante con 3 estados (idle / grabando / preview), botón X para cerrar en cualquier estado

### Fixed
- `websocket/tsconfig.json`: excluir archivos `.test.ts` del build de producción (evitaba el build del contenedor)
- Mensaje saliente de sticker no se duplicaba por mismatch de `externalEventId` entre optimistic update y WebSocket

## 3.4.2

### Added
- CI: triggers para wa-backend y scripts en workflow de Agora
- CI: auditoría npm audit con `--audit-level=moderate` en backend y frontend
- CI: nuevo job `audit-frontend` para auditoría de dependencias del frontend
- prepush-audit: verificación npm audit en api-backend-nest y frontend

### Changed
- .gitignore: excluir `coverage/` de frontend, `.codewhale/` y `.deepseek/`

## 3.4.1

### Changed
- Sidebar desktop colapsable por defecto — se expande al clic y empuja el contenido con transición suave
- Logo SVG en sidebar en lugar de texto
- Scrollbar global fina con track oscuro acorde al tema dark
- `SidebarContext` compartido entre sidebar y BaseLayout para sincronizar margen del contenido

## 3.4.0

### Changed
- **Refactor visual frontend** — nueva paleta de tokens: fondo oscuro uniforme, texto en escala de grises, naranja reservado exclusivamente para elementos accionables y badges de notificación
- Eliminados glassmorphism (`backdrop-filter`), glows y animaciones decorativas (`glow-pulse`, `.glow-primary`)
- Header de página unificado en todas las vistas: `text-3xl font-bold` flat sin tarjeta, patrón igual al de Roles/Usuarios
- Sidebar desktop con submenú expandible de Settings (Reports, Ads WA, Posts, Users, Roles, Sessions, Sales, Lists, Transition, Signals, Bot, Stages, Offers, Integrations, Facebook)
- BottomNav móvil: Home, Threads, Contacts, Settings, Profile
- Home rediseñado: stats (contacts, threads) integrados al header, grilla 1/3 notificaciones + 2/3 chart
- MetaInbox — panel de contacto sin naranja: título, labels de sección, inputs y botones neutralizados; botón guardar como acción primaria sólida
- Eliminados textos en naranja en todas las páginas auditadas (Welcome, Agenda, WA Control, Ads WA, MetaInbox)
- Eliminado abuso de `uppercase` y `tracking-wide` en labels y títulos de sección

## 3.3.0

### Added
- **Módulo Social Postings** — calendario de posteos programados para Fanpage (vistas mes/semana/día), crear/editar/eliminar posteos con imagen y caption
- Backend: módulo `social-postings` con CRUD panel + 2 endpoints N8N (`GET /social-postings/n8n/pendientes-hoy`, `PATCH /social-postings/n8n/:id/resultado`)
- Migración: tablas `galeria_imagenes_ofertas`, `posteos_programados`; columna `fanpage_id` en `meta_app_config`
- Frontend: `src/modules/socialPostings/` — componentes CalendarioMes, CalendarioSemana, CalendarioDia, DayCard, TareaForm, GaleriaImagenes
- `SocialPostingsPage.tsx` — ruta `/social-postings` protegida por feature flag `socialPostings` (`gestion_integraciones`)
- `POST /media/galeria-ofertas` — upload múltiple de imágenes (máx 10) al bucket MinIO `ofertas`; `GET` y `DELETE` correspondientes
- `fanpage_id` en `MetaConfigPage` (tab Graph API) — campo editable para configurar el ID numérico de la Fan Page

### Changed
- `UpdateMetaConfigDto` — campo `fanpage_id` opcional agregado
- `SidebarCompacto` — ícono `CalendarDays` para Social Postings

## 3.2.0

### Added
- **Homologación Frontend completa** — todas las categorías ✅
- `src/lib/storage.ts` — centraliza todo acceso a `localStorage` (token, OTP URL, notificaciones); única fuente de keys
- `src/lib/env.ts` — centraliza todas las variables `VITE_*`; falla en startup si falta una requerida
- **Feature flags en JWT** — backend (`access-auth.service.ts`) embebe `features: { conversations, reports, settings, botView, botControl, scheduleControl, salesManagement, superadmin }` en el token. Frontend nunca lee strings de permisos/roles
- `ProtectedRoute` usa `requiredFeature: keyof UserFeatures` — validado por TypeScript
- **261 tests Vitest** en 21 archivos: servicios, hooks React Query, componentes (ThreadItem, MessageBubble, ComposerView, PuntosCard, CatalogoTable, RegistrarVentaModal, CsvImportBanner), `useMetaInbox` (socket lifecycle, filtros, filteredThreads)

### Changed
- Variables de entorno del frontend reducidas de 7 a 4: solo `VITE_API_URL`, `VITE_WEBSOCKET_URL`, `VITE_MEDIA_BASE_URL`, `VITE_WA_PUBLIC_URL`. Eliminadas `VITE_AUTH_API_URL`, `VITE_API_URL_ACCESOS`, `VITE_ESTADO_BOT_URL` de Dockerfile, docker-compose, .env.example y .env.production
- `NotificacionContext.tsx` — localStorage vía `storage.ts`; keys centralizadas
- Modificadores de opacidad rotos (`/40`–`/80`) eliminados en 20+ archivos. Tokens CSS del sistema están en hex, no RGB — los `/n` generan CSS inválido. Reemplazados por tokens base (`text-muted-foreground`, `text-secondary-foreground`, `border-border-primary`)
- Colores hex hardcodeados en `Roles.tsx`, `SignalScoringRules.tsx`, `PuntosCard.tsx`, `ThreadItem.tsx`, `ChunkErrorPage.tsx`, `SidePanel.tsx` → tokens Tailwind del sistema
- `catch (e: any)` → `catch (e: unknown)` con `e instanceof Error` en `useMetaInbox` (5 handlers) y `useContactForm`
- `permissions.ts` (`hasPermission`, `hasAnyPermission`) eliminado — código muerto desde migración a feature flags

### Fixed
- `Dockerfile` — warning `SecretsUsedInArgOrEnv` eliminado al quitar `VITE_AUTH_API_URL` obsoleta
- Errores TypeScript en tests: `SaleRecord` campos faltantes, `Mock<Fn>` tipado correcto, `total_points: number` en `SaleMonthlyPoints`

## 3.1.0

### Added
- **OpenTelemetry — Fases 1-5 completas**: instrumentación distribuida end-to-end sobre todo el stack
- `api-backend-nest/src/tracing.ts` — bootstrap del SDK OTel (`NodeSDK` + `BatchSpanProcessor`, auto-instrumentaciones HTTP/Express/Prisma/NestJS); cargado vía `node --require ./dist/tracing.js` antes de que levante NestJS
- `api-backend-nest/src/shared/otel-bullmq.ts` — helpers `injectOtelToJob()` y `withJobSpan()` para propagación de contexto W3C entre jobs BullMQ; no-op transparente cuando `OTEL_ENABLED=false`
- Propagación de contexto en el pipeline de mensajes: `BaileysIngressService`, `FcaIngressService` y `MetaService` inyectan `_otel` al encolar; `MessagesProcessor`, `MsgDelegationProcessor` y `ThreadMsgDelegationProcessor` envuelven `process()` en un span hijo
- `wa-backend/src/tracing.ts` — bootstrap OTel para Express/ESM; cargado vía `node --import ./dist/tracing.js` (sintaxis ESM)
- `app/agora/config/otel-collector.yml` — OTel Collector contrib con receptor OTLP HTTP, `probabilistic_sampler` configurable por env var (`OTEL_SAMPLING_PERCENTAGE`) y exportador OTLP gRPC a Jaeger
- Plan interno de observabilidad actualizado fuera del repo publico

### Changed
- `app/agora/docker-compose.yml` — nuevo servicio `otel-collector`; Jaeger ahora usa volumen `jaeger_badger` persistente con `JAEGER_BADGER_EPHEMERAL` condicional (dev: memoria, prod: volumen); backend apunta a `otel-collector:4318` en lugar de Jaeger directo
- `app/wa-backend/docker-compose.yml` — agregadas variables `OTEL_ENABLED`, `OTEL_SERVICE_NAME`, `OTEL_EXPORTER_OTLP_ENDPOINT`
- `app/wa-backend/Dockerfile` — CMD actualizado a `node --import ./dist/tracing.js dist/main.js`
- `api-backend-nest/entrypoint.sh` — CMD actualizado a `node --require ./dist/tracing.js dist/main.js`
- Configuracion local de observabilidad actualizada fuera del repo publico

### Infrastructure
- Produccion preparada para persistencia de Jaeger Badger y sampling reducido

## 3.0.0

### Added
- `TransformInterceptor` — envelope `{ data, message, statusCode }` aplicado a 15 controllers del panel (meta-inbox, roles, usuarios, sesiones, ofertas, shortcuts, stage-templates, settings, meta-config, fca-config, sales-record, user-profile, permissions y otros)
- `lib/apiClient.ts` (frontend) — helper `unwrapEnvelope<T>` + instancia axios con interceptor que unwrapea el envelope automáticamente; compatible con y sin interceptor
- `@nestjs/swagger` — documentación OpenAPI disponible en `/api-docs` (condicional con `SWAGGER_ENABLED=true`); `@ApiTags` en todos los controllers, `@ApiBearerAuth` en endpoints del panel
- `@nestjs/terminus` — health checks de DB (Prisma) y Redis en `GET /ping/db`, reemplaza check raw SQL custom; `RedisHealthIndicator` custom con ioredis
- `nestjs-pino` — logger estructurado JSON integrado en NestJS (`bufferLogs: true`); reemplaza Logger default de NestJS
- `MetaWebhookHmacGuard` — verificación HMAC (sha256, timingSafeEqual) del webhook Meta extraída del controller a guard dedicado en `webhooks/meta/`
- `MetaInboxN8nController` — todos los endpoints N8N de meta-inbox extraídos a controller separado con `@Controller('meta-inbox/n8n')` y `N8nAuthGuard` a nivel de clase; rutas preservadas sin breaking change
- 4 sub-módulos de `meta-inbox`: `MetaInboxThreadModule`, `MetaInboxContactModule`, `MetaInboxMessagingModule`, `MetaInboxOffersModule` — desacopla dependencias por dominio
- Mapeo global de errores Prisma en `HttpExceptionFilter` — P2025 → `NotFoundException`, P2002/P2003/P2014 → `ConflictException`
- `crearLimitadores(host, port, password)` — factory de rate limiters; recibe config desde `ConfigService` en `main.ts` en lugar de singletons de módulo con `process.env` directo
- `mapUsuarioRow` — mapper explícito con tipo `UsuarioRow` en `users.service.ts`; reemplaza construcción inline de respuesta
- Migraciones: `gestion_integraciones` y `gestion_conexiones_ventas` — nuevos permisos en el sistema de acceso
- E2E en CI — `prisma migrate deploy` + `npm run test:e2e` integrados en `ci-cd-agora.yml`
- `husky` — git hooks configurados en el repo
- Tests: cobertura expandida — nuevos specs para `auth.service`, `vault.service`, `cache.service`, `rate-limiter`, `roles.service`, `sessions.service`, `users.service`, `baileys-ingress.service`, `meta-inbox.service`, `thread-event.service`, `offer-context.service`, guards (n8n, baileys, fca, jwt, superadmin), `HttpExceptionFilter`, `LoggingInterceptor`, `PrismaService`, `WebsocketNotifierService`, `MetaWebhookHmacGuard` y 3 tests E2E (sales-record)
- `MetaInboxPage.tsx` — campos `firstName`, `lastName`, `rut`, `address`, `region` incluidos en la actualización de contacto desde el panel

### Changed
- `reports.controller.ts` — `@Query() q: any` → `@Query() q: Record<string, string>` en los 5 endpoints de reportes
- `reports.service.ts` — firmas `Record<string, any>` → `Record<string, string>`; `where: any` → `Prisma.thread_eventsWhereInput` con construcción imperativa; `LIMIT 5000` en query `procesosSemanales`
- `main.ts` — reestructurado: `bufferLogs`, pino logger, Swagger condicional, `crearLimitadores` desde config, `setVaultService` en bootstrap
- Frontend: todos los services del panel actualizados para consumir envelope `{ data }` del TransformInterceptor (`metaInbox`, `metaConfig`, `fcaConfig`, `offers`, `shortcut`, `stageTemplates`, `profileService`, `usuarioService`, `rolService`, `sesionesService`, `settingsService`, `permisoService`, `salesRecordService`, `authService`)
- `abackend` services (Express) actualizados para consumir el nuevo formato de respuesta del backend NestJS

## 2.11.0

### Added
- E2E tests etapas 1-3: infraestructura (`test/helpers/test-app.factory.ts` con mocks de VAULT_GATEWAY, CacheService y MinioService), tests de auth guard (5 escenarios: sin token, token malformado, clave incorrecta, JWT válido, JWT con filtro de mes), script `npm run test:e2e`
- `coverageThreshold` en jest config — CI falla si cobertura baja de 44% líneas / 39% funciones (baseline actual, se sube incrementalmente)
- Plan de implementación completo en `docs/DOC-PLAN-E2E-TESTS.md` para continuar con etapas 4-5 (CRUD sales-record + integración CI)

### Changed
- `test/app.e2e-spec.ts` reemplazado — el placeholder que esperaba "Hello World!" ahora verifica que la app arranca sin errores
- `test/jest-e2e.json` actualizado con `forceExit: true`, `testTimeout: 30000` y alias de módulos

## 2.10.0

### Added
- `FcaConfigPage`: indicador de estado MQTT en tiempo real con badge verde/rojo/amarillo (conectado / desconectado / reconectando) suscrito vía WebSocket al evento `fcaMqttStatus`
- `fca-config.controller`: nuevo endpoint `GET /fca-config/mqtt-status` que devuelve el último estado MQTT conocido
- `panel-websocket`: nuevo endpoint `POST /notify/fca/mqtt-status` que emite evento `fcaMqttStatus` a todos los clientes conectados
- `fca-config-internal.controller`: al recibir actualización de estado con `mqtt_event`, persiste el estado en memoria y lo emite al panel vía WebSocket
- `websocket-notifier.service`: método `notificarFcaMqttStatus` para notificar el estado MQTT al panel

### Fixed
- `fb-backend`: foto del anuncio de Marketplace ahora se obtiene desde `imageSrc` de `getThreadInfo` en lugar de devolver `null`
- `incoming-message-persistence.service`: threads de Marketplace sin `sourceId` ahora generan un ID sintético (`title_<sha256[:24]>`) desde el título normalizado, permitiendo que aparezcan en la sección de Ads
- `fb-backend`: reconexión MQTT preventiva cada 30 minutos para evitar desconexiones silenciosas por inactividad del broker de Facebook (~50 min de idle timeout)
- `facebook.gateway`: `reportStatus` ahora acepta el evento MQTT (`connected` / `disconnected` / `cycling`) y solo consulta la info del usuario en el evento `connected`

## 2.9.0

### Added
- `fb-backend`: nuevo microservicio Node.js que conecta a Facebook Messenger personal vía `@dongdev/fca-unofficial` (equivalente a Baileys para Messenger)
- Integración FCA completa: mensajes de texto y adjuntos (imagen, audio, video) entrantes y salientes desde el panel
- Soporte de Facebook Marketplace: detección automática del contexto del artículo (título vía thread name) al primer mensaje; persistencia en `threads.metadata` y tabla `fca_marketplace_leads`
- Panel: card "Marketplace" en info de contacto con título, descripción, imagen y link al artículo
- Panel: tag con título del artículo en la lista de threads para hilos de Facebook Marketplace
- Panel: sección "Marketplace Facebook" en la página de Ads con estadísticas por publicación
- `fca-config`: módulo NestJS para gestionar la configuración de FCA (app_state cifrado AES-256-GCM, habilitación, URL del fb-backend)
- Migraciones: `fca_app_config`, enum `FCA`/`FACEBOOK`, tabla `fca_marketplace_leads`
- CI/CD: fb-backend agregado al path trigger, build y restart del pipeline

### Changed
- `delegation-gate.service.ts`: proveedor FCA habilitado en la whitelist de eventos delegables
- `message-send.service.ts`: routing de mensajes salientes hacia FCA (texto y media) con patrón fire-and-forget
- `docker-compose.yml`: servicio `fb-backend` agregado al stack

## 2.8.0

### Added
- Endpoint `POST /sales-record/bulk` para carga masiva de ventas — procesa cada fila con la misma lógica transaccional que el registro individual (acumulación de puntos, recálculo de rango, asignación de precio)
- Botón "Importar CSV" en VentasPage — parsea el archivo en el cliente, normaliza fechas DD-MM-YY, modalidades con espacios y el typo `adress`, y muestra un banner con el resultado fila por fila
- Archivo interno de prueba CSV actualizado fuera del repo publico

## 2.7.0

### Added
- `api-backend-nest`: modelo `wa_ad_leads` en Prisma — tabla para leads de anuncios de WhatsApp con índices en `source_id/first_seen_at` y `session_id`
- `api-backend-nest`: migración a Prisma Migrate — reemplaza `db push` por flujo de migraciones versionadas; baseline `0_init` + migración `20260525000000_add_wa_ad_leads`
- `api-backend-nest`: `entrypoint.sh` — corre `prisma migrate deploy` antes de arrancar la app; garantiza migraciones aplicadas en cada deploy

### Changed
- `api-backend-nest`: `Dockerfile.alpine` — usa `entrypoint.sh` como `CMD` en lugar de `node dist/main.js`
- `api-backend-nest`: `prisma.config.ts` — elimina `import "dotenv/config"` (Prisma carga `.env` nativamente; el import rompía la CLI en host sin `node_modules`)
- `api-backend-nest`: `schema.prisma` — limpieza de modelos no gestionados por este servicio (tablas N8N, `configuracion_bot`, `n8n_chat_histories`, `transiciones_estados`)
- `scripts/prepush-audit.sh` — excluye `prisma/migrations/**` del chequeo de archivos `.sql` sensibles

## 2.6.0

### Added
- CI/CD con GitHub Actions y path filters por servicio

## 2.5.1

### Fixed
- `api-backend-nest`, `frontend`, `websocket`: `package-lock.json` actualizados — `engine.io-client` → 6.6.5, `ws` → ~8.20.1 (fix CVE GHSA-58qx-3vcg-4xpx); `websocket` suma `engine.io` 6.6.8 y `@types/ws` 8.18.1

## 2.5.0

### Added
- `api-backend-nest`: interfaces OCP/DIP — `IVaultGateway` (auth), `IMetaInboxGateway` (meta-inbox), `IThreadGateway` (meta-inbox); providers `useExisting` exportados por sus módulos; `AuthService`, `ServiceTokenService`, `IncomingMessagePersistenceService`, `ContactService`, `MetaInboxService`, `MessageSendService` inyectan por token en lugar de concreto
- `api-backend-nest`: `IWebsocketNotifierGateway` — interfaz con 9 métodos; `WebsocketNotifierModule` exporta el token
- `api-backend-nest`: `MediaSendService` extraído de `MessageSendService` — responsable de validar, convertir y subir archivos a Minio; `MessageSendService` pasa de 8 a 7 dependencias
- `api-backend-nest`: caching Redis en `ThreadService` — `getThreadRow` y `getThreadSnapshot` cacheados 60 s; invalidación activa en `updateThreadControl`, `reopenThread`, `upsertThreadRecord`
- `api-backend-nest`: `AuthService` stateless — `privateKey`, `publicKey`, `publicKeyBot` movidos de propiedades de instancia a Redis con TTL 1 h vía `CacheService`
- `api-backend-nest`: specs nuevos — `access-auth.service.spec.ts` (9 casos), `incoming-message-persistence.service.spec.ts` (7 casos), `offer-context.service.spec.ts` (5 casos)

### Changed
- `api-backend-nest`: `roles.service.ts` — `mapRol(r: any)` tipado con `Prisma.rolGetPayload<{include: typeof ROL_INCLUDE}>`; `rp: any` eliminado
- `api-backend-nest`: `users.service.ts` — `actualizarUsuario(data: any)` con shape inline tipado; `datosActualizados: any` → `Prisma.usuariosUpdateInput`; `ActualizarUsuarioDto.rol` de `Record<string, unknown>` a `{ id: number }`
- `api-backend-nest`: `media.service.ts` — inyecta `IMinioGateway` por token `MINIO_GATEWAY` en lugar de `MinioService` concreto
- `api-backend-nest`: rate limiting fail-closed — `limitadorLogin`, `limitadorRecuperacion`, `limitadorRegistro` cambian `skip: () => !redisClient` a `skip: () => false`; siempre aplican límite (fallback in-memory si Redis cae)

### Fixed
- `wa-backend`: `@whiskeysockets/baileys` actualizado de `rc11` a `rc13`
- `wa-backend`: `protobufjs` override corregido de `7.5.6` (vulnerable GHSA-jggg-4jg4-v7c6) a `7.6.1`; `qs` y `ws` actualizados — 0 vulnerabilidades en audit

## 2.4.0

### Added
- `api-backend-nest`: cobertura de tests — specs para 10+ controllers (meta-inbox, baileys-ingress, media, reports, user-profile, webhooks/meta, msg-delegation-callback, accesos) y 4 services (MsgDelegationCompletionService, ReportsService, ThreadService, MessageSendService)
- `api-backend-nest`: guards reutilizables extraídos a `shared/guards/` — `N8nAuthGuard`, `N8nCallbackAuthGuard`, `BaileysInternalTokenGuard`; controllers eliminaron métodos privados `assertN8nToken`/`assertInternalToken`
- `api-backend-nest`: `IMessageGateway` interface y token `MESSAGE_GATEWAY` en `baileys/interfaces/`; `BaileysSenderService` implementa la interfaz; `MessageSendService` y `WhatsappIdentityService` inyectan por interfaz (OCP/DIP)
- `api-backend-nest`: `MetaGraphApiService` extraído de `MessageSendService` — gestiona transporte Graph API, tokens Meta/IG y manejo de errores `axios`
- `api-backend-nest`: `AudioConversionService` extraído de `MessageSendService` — conversión ffmpeg a AAC/m4a para Instagram
- `api-backend-nest`: `ReportFormatter` extraído de `ReportsService` — `parseDate`, `csvEscape`, `rowsToCsv`, `formatReportResponse` como utilidades puras

### Changed
- `api-backend-nest`: `updateWhatsappBlockStatus` movido de `MetaInboxService` a `WhatsappIdentityService`; `MetaInboxService` eliminó `PrismaService` y `BaileysSenderService` del constructor — facade puro de 26 métodos
- `api-backend-nest`: DTOs `ListThreadsQueryDto` y `ListMessagesQueryDto` corregidos — `@Transform` compatible con `enableImplicitConversion: true`
- `api-backend-nest`: módulo `respuestas-rapidas` renombrado a `shortcut`

## 2.3.1

### Fixed
- `api-backend-nest`: PATCH `/api/auth/usuarios/:id` devolvía 400 — `ActualizarUsuarioDto` ahora acepta `rol` como objeto completo (el frontend envía el objeto `Rol` completo) y `email` vacío (`@ValidateIf` evita que `@IsEmail()` rechace string vacío).

### Changed
- `frontend/Welcome.tsx`: gráfico semanal muestra `threads_distintos` (session IDs únicos por semana) en lugar de `total_eventos`, eliminando el doble conteo de sesiones que pasaron por múltiples orígenes (N8N, HUMAN, SYSTEM, etc.).

## 2.3.0

### Changed
- `api-backend-nest`: eliminados todos los `as any` y `: any` accionables en lógica de negocio — `tx` tipado como `Prisma.TransactionClient`, `req.userPayload/botPayload` con module augmentation de `express.d.ts`, `metadata` como `Record<string, unknown>`, `body` de webhooks Meta con interfaz `MetaWebhookPayload`, `res/req` en rate-limiter con tipos Express, JWT con `SignOptions`.
- `api-backend-nest`: `eslint-disable @typescript-eslint/no-explicit-any` en los `any` justificados (BullMQ job data, node-vault, payloads externos).
- `api-backend-nest`: 3 DTOs nuevos con `class-validator` — `CreateRolDto`, `PreregistrarUsuarioDto`, `ActualizarUsuarioDto`.
- `api-backend-nest`: `users.service.ts` — `omit: { token_2fa, mfa_new_secret }` en `findMany` y `omit` completo en `update` para evitar fuga accidental de campos sensibles.
- `api-backend-nest`: 10+ raw queries reemplazadas por Prisma model API donde no había justificación (`findFirst`, `findUnique`, `upsert`, `update`) — `delegation-gate.service`, `thread.service`, `incoming-message-persistence.service`.
- `api-backend-nest`: raw queries justificadas documentadas con comentario `// raw:` (LATERAL JOIN, `jsonb_set`, `RETURNING`, DDL).
- `delegation-gate.service.spec.ts`: mocks actualizados para reflejar API Prisma (en lugar de `$queryRawUnsafe`).

## 2.2.0

### Added
- Tabla `lifecycle_transition_rules` y enum `score_operator` en Prisma: reglas de transición de estado del actor extraídas del código hardcodeado a DB configurable.
- `TransitionRulesService` en `actor/transitions/`: resuelve el estado destino consultando las reglas activas por prioridad.
- Módulo `settings/` con endpoints `GET/PATCH /settings/transition-rules` y `GET/PATCH /settings/signal-scoring-rules`, protegidos con permiso `editar_configuracion`.
- Dos nuevas páginas en el frontend de Ajustes: `TransitionRules` y `SignalScoringRules` con tablas editables inline.
- Tarjetas "Reglas de transición" y "Señales de puntuación" en la sección Scoring & Ciclo de vida de Ajustes.
- Rate limiters `limitadorSettings` (30 req/min) y `limitadorRaiz` (60 req/min) en `rate-limiter.ts`.
- DTOs con `class-validator` para los 5 endpoints de `access-auth`: `LoginDto`, `RegisterUserDto`, `ResetPasswordDto`, `Setup2FAInitDto`, `Setup2FAConfirmDto`.
- 4 DTOs de query params para `meta-inbox.controller.ts`: `ListThreadsQueryDto`, `ListContactsQueryDto`, `ListAdLeadStatsQueryDto`, `ListMessagesQueryDto`.
- Enums `ActorLifecycleState` y `ScoreOperator` en `actor/actor.types.ts`.

### Changed
- Módulo `accesos/`: todos los subdirectorios y clases renombrados a inglés técnico (`sesiones→sessions`, `usuarios→users`, `permisos→permissions`, `reportes→reports`, `accesos-auth→access-auth`, `RequierePermiso→RequirePermission`).
- `limpiarSesionesExpiradas()` movido de `AccessAuthService` a `SessionsService`; `AccesosModule→AccessModule` lo llama vía `SessionsService`.
- `actor-transitions.processor.ts`: lógica hardcodeada de transición reemplazada por llamada a `TransitionRulesService`.
- Rate limiters de auth (`login`, `registro`, `recuperacion`) configurados con `passOnStoreError: false` (fail-closed).
- `limitadorMediaGuardar` subido a 150 req/min y `limitadorBaileysEvents` a 300 req/min para tráfico interno Docker.
- Excepciones `throw new Error()` en servicios HTTP reemplazadas por `NotFoundException`, `BadRequestException`, `UnprocessableEntityException`, `InternalServerErrorException`.
- Validaciones manuales de tipo/longitud en `AccessAuthService` eliminadas (cubiertas por DTOs + `ValidationPipe` global).
- `meta-inbox.controller.ts`: métodos `parseLimit()`/`parseOffset()` eliminados, reemplazados por DTOs tipados.

## 2.1.0

### Added
- Módulo `AccesosModule` en NestJS: migración completa de todos los endpoints de `abackend` (Express, puerto 4002) al servicio `backend` (NestJS, puerto 4001). Incluye auth, sesiones, usuarios, roles, permisos, service tokens y reportes (CSV/JSON).
- Rate limiting en endpoints de auth: login (10 req/15min), registro y reset-password (5 req/h), sesiones admin (30 req/min).
- Nuevas columnas en tabla `usuarios`: `invitation_token`, `reset_token`, `mfa_bypass_token`, `mfa_new_secret`, `login_attempts`, `bloqueado`, `cancelado`, `protegido`, `photo_url` y timestamps asociados.
- `VaultService` exportado desde `AuthModule` para uso por `ServiceTokenService`.

### Changed
- Servicio Docker renombrado de `api_backend_nest` a `backend` en `docker-compose.yml`.
- Frontend apunta a `API_PUBLIC_URL` para auth (`VITE_AUTH_API_URL`, `VITE_API_URL_ACCESOS`) — ya no depende de `abackend`.
- `FRONTEND_CSP_CONNECT_SRC` eliminó el dominio de `abackend` del default.
- Guards `RequirePermissionGuard` y `RequireRolesGuard` migrados a `reflector.getAllAndOverride` para soportar decoradores a nivel de clase.

### Removed
- Página `Oficinas`, `oficinaService` y tipo `oficina` del frontend — eran código muerto sin ruta ni consumo activo.

## 2.0.0

### Added
- Notificaciones en tiempo real en Welcome: ruta `POST /notify/globito` en el WebSocket server + método `notificarGlobito` en `WebsocketNotifierService` + llamada desde `MessagesProcessor` en cada mensaje INCOMING. El evento `nuevoMensajeGlobito` llega al `NotificacionContext` y aparece en la tarjeta de Notificaciones del dashboard.
- Indicador visual de no leídas en la tarjeta de notificaciones: dot naranja y borde `border-primary/50` por ítem no leído. El badge y el texto del mensaje muestran conteo de no leídas por actor (no total). El botón "Marcar como leídas" se deshabilita cuando no hay pendientes.
- `lastReadAt` expuesto por `NotificacionContext` para cómputo reactivo de no leídas en la vista.
- Módulo de respuestas rápidas integrado en MetaInbox: botón Zap en la barra del composer abre `RespuestasRapidasView` (panel CRUD completo, conectado al endpoint `/respuestas-rapidas` existente).
- Autocomplete `/atajo` en el input del chat: al escribir `/` aparece un panel de sugerencias sobre el composer; clic o Tab inserta el texto completo en el draft sin enviarlo.
- Textarea auto-expandible en el composer de MetaInbox: crece hasta 128px (≈5 líneas) con scroll interno al superar el máximo, se encoge al borrar. Botones del composer alineados al fondo (`items-end`).

### Changed
- `RespuestasRapidasView` migrado de clases hardcoded (`bg-white`, `bg-blue-600`, `bg-gray-50`) a tokens del sistema de diseño (`bg-card`, `bg-input`, `bg-primary`, `border-border`, `text-foreground`, etc.).
- Input del composer de MetaInbox (`<input>`) reemplazado por `<textarea>` con `resize-none` y auto-resize por efecto.

## 1.10.0

### Added
- Página de perfil (`/perfil`) accesible a todos los usuarios autenticados: datos personales, permisos de solo lectura, cambio de contraseña y configuración de 2FA.
- Foto de perfil: upload a MinIO (`agora-media/profile/`), validación 1:1 client-side y por magic bytes en el backend. Endpoint `GET/POST/DELETE /user-profile/photo` en NestJS con `PanelJwtAuthGuard`.
- Contexto `ProfilePhotoContext` compartido entre header y página de perfil — el avatar del header se actualiza al instante al subir o eliminar foto.
- Ítem "Profile" en `SidebarCompacto` (desktop) y `BottomNav` (móvil), con logout movido a la página de perfil.
- Avatar en header desktop es ahora botón que navega a `/perfil`.

### Changed
- Eliminados botones decorativos sin función (Bell, LayoutGrid) del header.
- Logout removido del sidebar, centralizado en la página de perfil.

### Fixed
- `BottomNav` limita ítems de nav a 4 + Profile fijo = 5, evitando que Profile se pierda al tener todos los permisos.

## 1.9.0

### Changed
- Reemplazados todos los colores semi-transparentes (rgba, Tailwind opacity modifiers como `bg-white/10`, `border-primary/30`, `text-white/70`, etc.) por equivalentes sólidos computados sobre fondo oscuro (#0E0E0E) en todo el frontend — globals.css, style.ts, SidebarCompacto, BaseLayout, SidePanel, y todas las páginas del módulo accesos, wa y meta. Excluidas las páginas de auth (Login, ResetPassword, Setup2FA).
- Objetivo: eliminar el alpha blending por GPU en cada elemento, reduciendo la presión sobre el tile cache del compositor Chrome Android (DPR=2 móvil, DPR=1.5 tablet) que causaba glitches visuales en casi todas las páginas.

## 1.8.2

### Fixed
- Glitch GPU compositor DPR=4 (corrección del fix v1.8.1): reemplazado `initial-scale=0.89` en viewport meta (inefectivo cuando el browser tiene zoom configurado al 100% — el setting del navegador sobreescribe `initial-scale`) por `document.documentElement.style.zoom = '0.89'` aplicado en `<head>`. CSS `zoom` opera al nivel de rendering CSS, independiente del zoom del navegador. Threshold ajustado a `devicePixelRatio >= 3.9` para capturar DPR=4 nativo al 100% sin activarse cuando el usuario ya bajó el zoom manualmente (~DPR 3.56 en ese caso).

## 1.8.1

### Fixed
- Glitch GPU compositor en dispositivos Android con DPR=4 (gama alta): ajuste automático de `initial-scale=0.89` en el viewport meta vía script en `<head>` para dispositivos touch con `devicePixelRatio >= 3.5`. Replica el comportamiento que el usuario obtenía manualmente bajando el zoom del browser al 89%. Aplicado antes del primer layout para evitar reflow visible. El efecto: Chrome procesa 4×0.89≈3.56 píxeles físicos por CSS pixel, eliminando la capa compositor extra responsable del glitch.

## 1.8.0

### Fixed
- Glitch GPU compositor (causa raíz del scroll): `100vh` en el sidebar `position:fixed` y en el wrapper del layout causaba que Chrome Android reconstruyera la capa compositor del sidebar cada vez que la URL bar se auto-ocultaba al hacer scroll (el viewport crece ~56px CSS y `100vh` cambia). Durante esa reconstrucción mid-scroll → tile corruption → scanlines. Reemplazado por `100svh` (small viewport height) que está fijado al viewport mínimo (URL bar visible) y nunca cambia durante el scroll. Explicación del patrón observado: tablet sin glitch (URL bar no se auto-oculta igual), zoom >100% sin glitch (viewport ya ajustado, URL bar no se mueve).

## 1.7.9

### Fixed
- Glitch GPU compositor (causa raíz confirmada por comportamiento en tablet y zoom): el problema real es tile cache overflow por alto DPR en móvil. Con DPR=3, cada card de 360×180px CSS = 1080×540 píxeles físicos ≈ 2.3MB. Con 24 cards + elementos fijos, el presupuesto de tiles del GPU (20–50MB en móvil mid-range) se agota. Confirmado porque tablet (DPR 1–1.5x) no presenta glitch, y zoom >100% en móvil tampoco (reduce el área física renderizada).
- Aplicado `content-visibility: auto` + `contain-intrinsic-size` en los tres puntos críticos: contact cards de Agenda (180px), module cards de Welcome (160px), y thread items de MetaInbox (72px). Esta propiedad CSS instruye a Chrome a omitir completamente el rendering de elementos fuera del viewport — sin tiles asignados, sin GPU budget consumido para contenido no visible. También implica `contain: layout style paint` por elemento, que aísla cada card en su propio contexto de layout.

## 1.7.8

### Fixed
- Glitch GPU compositor Agenda (scroll) — causa raíz: `box-shadow` rgba en el sidebar fixed (`shadow-[4px_0_24px_rgba(0,0,0,0.45)]`) extiende su sombra 24px hacia el contenido scrolleado; Chrome debe alpha-blendear esa sombra contra cada tile scrolleado en CADA FRAME de scroll → tile cache overflow. Eliminado con `md:shadow-[...]` (solo desktop). Eliminados `shadow-lg/xl/2xl` de Tailwind en ≤ 768px via CSS override global (los valores box-shadow también usan rgba).
- Glitch GPU compositor Welcome (entry 1 segundo) — `shadow-2xl/xl` en 5+ secciones y module cards de la página Welcome causan heavy rgba painting en el frame inicial. Cubierto por el mismo CSS override de shadows en mobile. `transition-all` en las barras del gráfico reemplazado por `transition-[height]` para no activar compositor durante el resize de barras. Sombra de glow de barras a `md:shadow-[...]`.
- MetaInboxPage — status badges (`attentionClass`) y canal badges (`channelClass`): backgrounds rgba (`bg-sky-400/15`, `bg-emerald-400/15`, etc.) reemplazados por hex sólidos pre-calculados; glow shadows a `md:shadow-[...]`. Cada item de la lista de threads tiene uno de estos badges — con 50+ threads son 50+ rgba fills.
- WhatsappAdsPage — sombras arbitrarias `shadow-[0_24px_80px_rgba(...)]` en header y article a `md:shadow-[...]`.

## 1.7.7

### Fixed
- Glitch GPU compositor global: eliminados todos los opacity modifiers de Tailwind (`bg-card/X`, `bg-input/X`, `bg-muted/X`, `bg-background/X`, `bg-primary/X`) en todas las páginas — MetaInboxPage (chatHeader, composer, chat bubbles, sticky filter, thread hover), Welcome (module cards deshabilitados, artículos superadmin, permission badges), Login/ResetPassword/Setup2FA (login card), WhatsappAdsPage. Reemplazados por tokens sólidos o hex pre-calculados equivalentes. Estos opacity modifiers generan RGBA en runtime aunque el token CSS sea sólido.
- Glitch GPU compositor Agenda (causa raíz): eliminado `-translate-y-1/2` del icono Search — cualquier CSS `transform` en elementos dentro de contenido scrolleado puede promover el elemento a capa compositor individual en Chrome Android. Reemplazado por `top-[14px]` (posición absoluta sin transform). Eliminado `isolate` del wrapper del grid de contactos — aunque `isolate` en sí no siempre promueve, su combinación con otros stacking contexts en la página podía hacerlo. El z-order se mantiene elevando el div de filtros a `z-20`.
- Móvil global: override nuclear de `backdrop-blur-*` de Tailwind en ≤ 768px — cubre todos los usos directos de `backdrop-blur-sm/md/lg/xl` en JSX (MetaInboxPage sticky headers, Login card) sin necesidad de modificar el TSX individualmente.

## 1.7.6

### Fixed
- Causa raíz del glitch GPU compositor en Chrome Android — todos los tokens de superficie (`--card`, `--popover`, `--secondary`, `--muted`, `--input`) usaban `rgba()` con alpha, lo que obliga al compositor de Chrome a hacer alpha blending por píxel en cada elemento pintado. Con 24+ tarjetas de contacto + header + inputs simultáneos en viewport, el tile cache del GPU se agotaba → scanlines, ghost frames, stale tiles. Reemplazados por equivalentes sólidos pre-calculados que producen el mismo color visual pero sin alpha runtime: `--card: #121327`, `--popover: #212235`, `--secondary: #17182C`, `--muted: #0F1025`, `--input: #252638`.
- Agenda móvil: `bg-background/40` y `bg-background/20` (opacity modifiers de Tailwind que generan RGBA independientemente de si el token CSS es sólido) reemplazados por `bg-muted` y `bg-background` en los tres stat cells y las 24 contact cards — elimina la última fuente de alpha blending por elemento en el grid de contactos.
- Móvil global: `backdrop-filter: blur()` desactivado en las utilidades `.glass-sm/md/lg` en viewports ≤ 768px — el blur de backdrop requiere que el compositor cree una capa separada por cada elemento con la clase, lo que en el header fijo detonaba la cadena compositor. Reemplazado con fondo sólido equivalente.

## 1.7.5

### Fixed
- Agenda: elementos de tarjetas de contacto superpuestos sobre la barra de búsqueda — corregido con `relative z-10` en el wrapper de controles de filtro y `isolate` en el contenedor del grid de tarjetas. Ambos establecen stacking contexts explícitos que garantizan que los controles pinten siempre por encima de las tarjetas.
- Global móvil: auto-zoom de Chrome Android al enfocar `<input>`, `<select>` y `<textarea>` — Chrome autozoomea cualquier input con font-size < 16px, lo que crea una transformación compositor que dispara el glitch GPU. Añadido `font-size: 16px` para todos los campos de formulario en viewports ≤ 768px via `globals.css`.

## 1.7.4

### Fixed
- Agenda móvil: eliminado glitch GPU compositor durante swipe — causa raíz: `transition` (que incluye `transform` en su scope) en cada uno de los 24 artículos de contacto hacía que Chrome Android promoviera cada card a una capa compositor individual al inicio de cualquier gesto táctil, desbordando el buffer GPU. Cambiado a `transition-colors` en todos los artículos, botones de contacto y controles de paginación.
- Agenda móvil: responsividad corregida — título `text-4xl` fijo reducido a `text-2xl md:text-4xl`, padding de secciones responsivo (`p-4 md:p-6`), stats siempre en 3 columnas (era 1 columna en mobile por `sm:grid-cols-3`), stats con tamaños responsivos y `min-w-0 overflow-hidden`. Botón "Nuevo contacto WhatsApp" a `w-full` en mobile.

## 1.7.3

### Fixed
- Welcome móvil: scroll del documento restaurado — `<main>` tenía `overflow-y-auto` en un contenedor flex sin altura fija, por lo que Chrome Android capturaba los touch events sin poder scrollear, dejando solo funcional el scroll interno del sidebar. Quitado `overflow-y-auto` del `<main>` no-inmersivo; el documento scrollea naturalmente.
- Pull-to-refresh: `overscroll-behavior-y: none` movido a `html, body` donde aplica al scroll del documento real.
- Header mobile: texto de nombre y rol oculto en mobile (`hidden md:block`), botón LayoutGrid oculto en mobile — libera ~80px en el header para evitar desbordamiento.
- Welcome móvil: stats grid (Perfil / Módulos / Bot WA) con `min-w-0 overflow-hidden` y `truncate` en todos los textos — las celdas de ~88px ya no desbordan con valores largos como "Control total" o "Superadmin".
- Welcome móvil: module cards con `min-w-0 overflow-hidden`, valor con `break-words`, botón "Ir al módulo" a `w-full text-xs` en mobile, badge "Sin permiso" truncado — las tarjetas de ~130px ya no desbordan.

## 1.7.2

### Fixed
- Welcome móvil: corregido glitch visual (artifact GPU compositor de Chrome Android) al renderizar las tarjetas de módulos. La causa raíz era un apilamiento de tres contextos compositor anidados — `overflow: hidden` en el wrapper externo de `BaseLayout`, `overflow: hidden auto` en `<main>` (generado por la combinación de clase `overflow-x-hidden` + inline style `overflowY: auto`), y las tarjetas semitransparentes con `shadow-2xl`. Se eliminó `overflow-hidden` del wrapper externo y se simplificó `<main>` a un único `overflow-y-auto` limpio.
- Mobile pull-to-refresh: `overscroll-behavior-y: none` movido desde `body` (que no scrollea) al `<main>` que es el scroll container real — ahora el bloqueo tiene efecto efectivo.

## 1.7.1

### Fixed
- Welcome: eliminado `useWaDashboard` del componente raíz — su ciclo de socket (múltiples `setState` por evento + reconexiones móviles) causaba re-renders continuos que se manifestaban como artefactos visuales de tipo "ghost frame" en las tarjetas de módulos en móvil.
- Welcome: lógica de notificaciones de actividad extraída a componente aislado `WaActivitySection` para que sus re-renders no propaguen al árbol padre.
- Welcome: eliminado badge "ACTIVO" de tarjetas de módulo (no aportaba información y participaba en el ciclo de re-render).
- Welcome: corregido import faltante de `Users` que causaba pantalla en blanco al cargar.

## 1.7.0

### Changed
- Sistema de estilos del frontend migrado completamente a design tokens CSS (`globals.css` + `tailwind.config.ts`): eliminados `estilos.ts`, `theme.ts`, `theme.css` y `tailwind.config.js`. Todos los componentes usan variables `--primary`, `--background`, `--card`, `--border`, `--foreground`, `--muted-foreground` y utilidades Tailwind estándar.
- `MetaInboxPage` reescrito sin dependencias del sistema de estilos antiguo: layout inmersivo sin márgenes, compositor de chat fijo al fondo, navegación WhatsApp en móvil (lista de hilos → seleccionar → sólo chat; X para volver).
- Sidebar (`SidebarCompacto`) responsivo: 56 px con sólo iconos en móvil, 256 px con etiquetas en escritorio.
- `BaseLayout`: corrección de superposición del header fijo sobre el contenido en escritorio — se reemplazó el shorthand `p-*` por `px-*`/`pb-*` para evitar que la variante `md:` de Tailwind sobreescriba el `pt-[88px]`.
- Página Welcome responsiva: grid de stats 3 columnas siempre, cards de módulo 2 cols móvil / 5 cols escritorio, gráfica de barras adaptada, tarjeta de permisos sin overflow.
- Login: layout CSS grid 50/50 (animación centrada en mitad izquierda, tarjeta en mitad derecha), hover del botón primario corregido (ya no vira a gris), links de recuperación legibles con contraste correcto.
- `ResetPassword` y `Setup2FA`: mismo fix de hover en botón primario.

## 1.6.2

### Fixed
- `handlePageEcho` ahora extrae correctamente el `recipientId` desde `payload.recipientId` (campo plano del mensaje normalizado) en lugar de `payload.recipient.id` que no existe en la estructura interna — corrige el `page_echo skip no_recipient` que bloqueaba todos los echoes.
- Delivery events ya no usan `delivery.mids[0]` como `externalEventId` — evita la colisión de jobId con el `message_echo` del mismo mensaje en BullMQ, que causaba que el echo de Messenger externo fuera descartado silenciosamente antes de procesarse.

## 1.6.1

### Fixed
- `message_echo` enviados desde la app de Messenger directamente (no desde el sistema) ahora se persisten como mensajes salientes en el thread correcto del cliente, usando `recipient.id` para hacer match con el `session_id` existente (cualquier estado). Si no existe thread para el destinatario, se ignora sin efectos secundarios. Echoes del propio sistema siguen siendo descartados por `ON CONFLICT (external_event_id) DO NOTHING`.

## 1.6.0

### Added
- Módulo `meta-config` en `api-backend-nest`: configuración de credenciales Meta/Facebook Developer desde el panel superadmin, sin depender de Vault ni reinicio de contenedor.
- Tabla `meta_app_config` en Postgres: singleton con 13 campos, campos sensibles cifrados con AES-256-GCM (`app_secret`, `meta_page_access_token`, `meta_ig_access_token`, `admin_access_token`).
- Cache Redis (TTL 5 min) para las 5 claves Meta operativas — `getRuntimeSecret` las resuelve desde DB/Redis, nunca desde Vault.
- Endpoint `GET /meta-config` y `PATCH /meta-config` protegidos con `SuperadminJwtGuard`.
- Endpoint `GET /meta-config/reveal/:field` para descifrar campos sensibles bajo demanda, sin exponer valores en el GET general.
- Página `MetaConfigPage` en el panel frontend: navbar interno con tabs Basic, Messenger, Instagram y Configuración API Graph. Replica visual del portal de Facebook Developers con campos enmascarados, ojito para revelar valores (llamada al endpoint reveal) y edición inline.
- Ruta `/integraciones` protegida con `requiredRole=superadmin` y acceso desde sidebar.

## 1.5.0

### Added
- Módulo `stage-templates` en `api-backend-nest`: CRUD completo (`GET`, `POST`, `PATCH`, `DELETE`) sobre la tabla `stage_templates`, restringido a rol `superadmin` mediante nuevo guard `SuperadminJwtGuard`.
- Módulo `offers` en `api-backend-nest`: CRUD completo sobre la tabla `precios_planes`, restringido a superadmin. Incluye validación de `tipo` (`individual`, `multilineas`, `adicional`) y detección de código duplicado en create.
- `SuperadminJwtGuard` en `auth/`: guard independiente que valida JWT de panel y exige `rol === 'superadmin'`, retorna 403 si no cumple.
- Página `StageTemplatesPage` en el panel frontend: tabla completa de `stage_templates` con todas las columnas, filtro por `stage_actual`, scroll horizontal/vertical, badges coloreados por `accion` y `decision`, modal de create/edit, y acceso exclusivo a superadmin.
- Página `OffersPage` en el panel frontend: tabla completa de `precios_planes` con miniatura de imagen derivada de `url_archivo`, lightbox al doble click, badges por `tipo`, precios formateados en CLP, modal de create/edit, y acceso exclusivo a superadmin.
- `ProtectedRoute` extendido con prop `requiredRole` para restringir rutas por rol además de permisos.
- Rutas `/stage-templates` y `/offers` en el router, con ítems en sidebar visibles solo para superadmin.

### Changed
- `MetaInboxThread` y `MetaInboxContactUpdate` ahora incluyen `firstName`, `lastName`, `rut`, `address` y `region` — campos que ya existían en la tabla pero no se exponían en el panel ni en el endpoint de actualización de contacto.
- `getThreadRow` en `meta-inbox.service.ts` actualizado para hacer SELECT de los nuevos campos de contacto.
- Panel de contacto en `MetaInboxPage` actualizado con inputs para todos los campos del contacto.
- Baileys actualizado de `7.0.0-rc10` a `7.0.0-rc11`: `libsignal` migra de dependencia git a NPM (`^6.0.0`), `whatsapp-rust-bridge` sube a `0.5.4`, fix para VPS sin soporte SIMD en WASM.
- Workflows de N8N actualizados: `Meta_Signal_Clasifier`, `SWF_Precheck`, `SWF_RAG_Orchestrator`.

### Fixed
- Campo `accion` corregido de `delegar` a `enviar` en `stage_templates` para las rutas `requisitos_rut_factible → requisitos_oferta_alta` (id 39) y `requisitos_lineas_factibles → requisitos_acepta_porta` (id 66), en ambos entornos (local y remoto).

## 1.4.1

### Changed
- Repositorio reorganizado en dos grupos independientes: `app/` (agora, accesos, wa-backend, env) y `n8n/` (n8n, whisper, tesseract, env).
- N8N ahora es completamente autónomo: su env incluye `HOST_BIND_IP`, `N8N_DATA_TYPE` y `N8N_DATA_VOLUME`; no depende del env global de app.
- Whisper y Tesseract movidos a `n8n/whisper/` y `n8n/tesseract/` — reflejan que son exclusivos de n8n.
- Redis, Nginx Proxy Manager y PgAdmin removidos del repo; operan con compose propio en el host.
- Scripts actualizados para reflejar nuevas rutas de compose y env.

## 1.4.0

### Changed
- Migración del sistema de almacenamiento de archivos multimedia (imágenes, audio, video, documentos) de disco local a un gestor de objetos S3-compatible.
- Los archivos subidos por usuarios y los generados internamente (conversiones de audio, medios salientes) ahora se almacenan y sirven desde el nuevo gestor de media, con acceso HTTPS público.
- El backend ya no sirve archivos estáticos directamente — la responsabilidad de entrega de media queda en el gestor de objetos.
- Variables de entorno actualizadas para reflejar el nuevo origen de media en CSP y configuración del cliente S3.
- Validación de URLs de media actualizada para aceptar el nuevo esquema de rutas.

## 1.3.7

### Fixed
- Inicializacion de RedisStore en rate limiter: eliminado `lazyConnect` y `enableOfflineQueue:false` para evitar error de timing al arrancar el contenedor. ioredis ahora conecta automaticamente y encola los comandos hasta estar listo.

## 1.3.6

### Fixed
- `trust proxy` habilitado en abackend para leer `X-Forwarded-For` correctamente detras de Nginx Proxy Manager — el rate limiter ahora identifica la IP real del cliente.
- Actualizacion de rol de usuario ahora acepta `rol: {id, nombre}` ademas de `rolId` plano — el cambio de rol desde el panel quedaba silenciosamente ignorado.

## 1.3.5

### Added
- Rate limiting con Redis en abackend para endpoints publicos de autenticacion.
- Login: 10 requests por 15 minutos por IP.
- Registro, reset de contrasena y setup 2FA: 5 requests por hora por IP.
- Fail-open automatico si Redis no esta disponible para no bloquear el servicio.

## 1.3.4

### Added
- Sistema completo de gestion de credenciales administrado por SuperAdmin: tokens de invitacion, reset de contrasena y reset de 2FA de un solo uso (bcrypt hash en BD, plain devuelto una sola vez).
- Lockout automatico por intentos fallidos de login (5 intentos → cuenta bloqueada, desbloqueo solo por admin).
- Soft delete de preregistros: campo `cancelado` en tabla `usuarios` — el registro queda en BD pero es invisible en el panel y no puede hacer login.
- Campo `protegido` en tabla `usuarios`: usuario marcado como protegido es intocable por cualquier accion admin.
- Guardas de auto-proteccion: ningun admin puede ejecutar acciones de credenciales sobre su propia cuenta activa.
- Flujos publicos de recuperacion sin autenticacion: `/reset-password` y `/setup-2fa` (inicio, QR, confirmacion TOTP).
- Estado calculado de usuario: `activo`, `preregistrado`, `invitacion_expirada`, `sin_invitacion`, `bloqueado`, `reset_contraseña`, `reset_2fa`.

### Changed
- Login ya no revela si el username existe (`"Credenciales incorrectas"` en todos los casos de fallo de identidad).
- Formulario de registro ahora exige codigo de invitacion como primer campo.
- Pantalla de login incluye links directos a recuperacion de contrasena y configuracion de autenticador.

### Fixed
- Cancelar preregistro ya no falla con FK constraint al existir sesiones asociadas al usuario (soft delete en lugar de hard delete).
- Username duplicado (incluso de usuario cancelado) devuelve 409 con mensaje amigable en lugar de crash interno.

## 1.3.3

### Fixed
- Endurecimiento de validacion de entrada en `api-backend-nest` y `abackend`.

## 1.3.2

### Fixed
- Incorporacion de seguridad y boton stop global.

## 1.3.1

### Added
- Documento de plan de mitigacion de superficies de ataque con alcance estricto al repo.
- Guia de configuracion publica del README enfocada en templates y despliegue por entorno.

### Changed
- Templates `env/*.env` y `n8n/env/*.env` sanados para usar placeholders.
- Docs operativos limpiados de valores reales de entorno.

### Fixed
- Banner de version del README alineado con la release actual.

## 1.2.1

### Added
- Indicadores de estado de socket en `WA Control` (`connecting/reconnecting`, intento y último sync).
- Métrica de sesión activa WA: duración desde `connection=open` (no desde inicio del bot).
- Botón de gestión en `Welcome` para marcar notificaciones como leídas y limpiar las de APP.
- Checklist operativo de release/deploy para VPS1.

### Changed
- Notificaciones de `Welcome` agrupadas por `clienteId` para reducir ruido.
- Tarjeta de notificaciones muestra contador de no leídas consistente.

### Fixed
- Robustez de reconexión en `wa-control` evitando estados ambiguos al navegar entre módulos.
- Limpieza automática (TTL) de notificaciones persistidas en frontend.

## 1.2.0

### Added
- Dashboard transversal `Welcome` con métricas reales, gráficos y panel de notificaciones.
- Módulo `WA Control` integrado dentro de la app con acciones de bot, QR y actividad.
- Página `Agenda` para buscar, crear y eliminar contactos.
- Notificaciones persistentes en frontend y acciones rápidas desde `Welcome`.

### Changed
- Layout unificado con sidebar fija y header global para todos los módulos.
- Integración nativa de `Meta Inbox` y ajustes visuales en `Chats`.
- Búsqueda en `Chats` basada en clientes lite con apertura directa de conversación.
- SidePanels y tarjetas (cliente, cierre, scraping) unificadas en estilo visual.

### Fixed
- Consistencia tipográfica en `Usuarios` y `Roles`.
- Corrección de scroll y layout en vistas inmersivas (`Chats`, `Meta`).
- Reconexión de notificaciones desde el contexto global.
