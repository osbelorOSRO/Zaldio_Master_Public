# Blueprint del monorepo

Cómo está organizado este repositorio y qué corre dónde. Sirve como mapa
antes de tocar código o de armar tu propio despliegue.

## Estructura del repo

```text
app/
  agora/
    frontend/          # React (Nginx)
    api-backend-nest/  # API REST principal (NestJS)
    websocket/         # WebSocket panel humano (Socket.IO)
  wa-backend/           # Bridge WhatsApp/Baileys (Express)
  fb-backend/           # Bridge Facebook Messenger (Express, cliente WS de fb-go)
  fb-go/                # Transporte MQTT Facebook (Go, mautrix/meta)
  env/                  # Templates de configuración por perfil (app)

n8n/
  docker-compose.yml
  whisper/              # STT — solo usado por n8n
  tesseract/             # OCR — solo usado por n8n
  env/                  # Templates de configuración por perfil (n8n)

scripts/                # Utilidades de desarrollo (ver docs/deployment/OPERATIONS-CONCEPTS.md)
```

## Servicios core

### Compose principal — `app/agora/docker-compose.yml`

| Contenedor | Carpeta | Descripción |
|---|---|---|
| `panel_frontend` | `app/agora/frontend` | Frontend React (Vite, servido por Nginx) |
| `backend` | `app/agora/api-backend-nest` | API REST principal + auth/permisos (NestJS) |
| `panel_websocket` | `app/agora/websocket` | WebSocket panel humano (Socket.IO) |
| `fb-go` | `app/fb-go` | Transporte MQTT Facebook (Go, mautrix/meta) — solo red interna |
| `fb-backend` | `app/fb-backend` | Bridge Facebook Messenger (Express, cliente WS de fb-go) |

### Compose separado — `app/wa-backend/docker-compose.yml`

| Contenedor | Carpeta | Descripción |
|---|---|---|
| `wa_backend` | `app/wa-backend` | Bridge WhatsApp/Baileys (Express) |

Va en un compose aparte porque su ciclo de vida (sesión WhatsApp persistente)
es independiente del resto del stack.

## Servicios de soporte (fuera del repo)

Estos servicios no tienen código ni compose en este repositorio — cada quien
los levanta con su propia infraestructura, y los servicios de arriba se
conectan por variables de entorno:

- **Postgres** — base de datos principal, se accede por DSN (`DATABASE_URL`).
- **Redis** — caché y rate limiting.
- **Reverse proxy** — a elección del deployer (Nginx Proxy Manager, Nginx puro
  en el host, Traefik, lo que sea). El repo no asume un edge específico; los
  controles de seguridad viven en la app, no en el borde.
- **Vault** — gestor de secretos (ver `docs/deployment/SECRETS-VAULT.md`).

Todos se conectan a la misma red Docker (el compose de `app/agora` la nombra
`npm_network` por razones históricas — no implica que uses Nginx Proxy
Manager específicamente).

## Automatización e IA

n8n es completamente autónomo: su compose y su configuración de entorno son
independientes del stack de `app/`.

- `n8n/` — orquestador de flujos.
- `n8n/whisper/` — Speech-to-Text (solo lo usa n8n).
- `n8n/tesseract/` — OCR (solo lo usa n8n).

## Política de configuración

Los archivos `*.env` versionados en `app/env/` y `n8n/env/` son **templates
con placeholders** — nunca contienen valores reales. Cada despliegue completa
su propia capa de secretos en `*.secrets.env` (gitignored), o los saca de un
gestor de secretos en tiempo de arranque.

Convenciones usadas en los templates:
- `HOST_BIND_IP` — IP de bind de puertos públicos por entorno.
- `*_PUBLIC_URL` — URLs accesibles desde el exterior.
- `*_INTERNAL_URL` — URLs internas de la red Docker.

## Estado persistente

El repo contiene solo configuración declarativa versionada. Todo estado
operativo vive fuera del árbol versionado, en el host de cada despliegue:

- Sesiones WhatsApp (`auth/`)
- Datos de n8n
- Uploads y media (en un bucket S3-compatible, fuera del repo)
- Volúmenes de base de datos
- Certificados TLS
- Backups y dumps

## Bases de datos

Las apps consumen Postgres como servicio externo por DSN (`DATABASE_URL`). El
repo no incluye compose de base de datos. El schema se aplica con Prisma
Migrate — ver `docs/deployment/PRISMA-MIGRATIONS-RUNBOOK.md`.

## Entornos / perfiles

El repo usa un patrón de "perfiles" para separar configuración por entorno:
cada perfil tiene su propio `<perfil>.env` (template versionado) +
`<perfil>.secrets.env` (valores reales, no versionado). Los nombres de
perfil son arbitrarios — usa los que tengan sentido para tu despliegue (por
ejemplo `dev.local` y `prod`); los templates incluidos en este repo usan
`dev.local1` y `prod.vps1` como ejemplo de un setup con una máquina de
desarrollo y un único servidor de producción.
