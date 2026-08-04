# Zaldio Master

Monorepo operativo de la plataforma Zaldio: atención multicanal, automatización y control de conversaciones con arquitectura multitenant. Incluye panel web para operadores, panel master de administración global, backend transaccional, WebSocket en tiempo real, bridges WhatsApp y Meta Inbox, orquestación n8n y servicios auxiliares de IA/OCR.

## Version
- Actual: `v4.12.0`
- Fecha: `2026-07-08`
- Target rama `simplifica`: `v4.13.0` (PR hacia `main`, pendiente de tag al merge)
- Fecha target: `2026-08-02`

La evolución de cambios se documenta en `CHANGELOG.md`.

## Arquitectura

La plataforma corre en modo **multitenant**: un tenant por instancia de backend operativo, todos administrados desde un único panel master. Cada componente es consciente del tenant al que pertenece.

### Servicios principales (compose `stack_agora`)

| Contenedor | Descripción | Puerto (dev) |
|---|---|---|
| `backend` | API principal NestJS — tenant `agora-core` | 4001 |
| `backend_master` | API master (misma imagen, `APP_ROLE=master`) | 4002 |
| `panel_frontend` | Panel de operadores React (`FRONTEND_APP_SCOPE=tenant`) | 5173 |
| `panel_frontend_master` | Panel master React (`FRONTEND_APP_SCOPE=master`) | 5174 |
| `panel_websocket` | WebSocket Socket.IO — salas tenant-aware | 5050 |
| `fb-go` | Transporte MQTT Facebook (Go, mautrix/meta) | interno |
| `fb-backend` | Bridge Facebook Messenger (Express) | 3001 |
| `otel-collector` / `jaeger` | Trazas distribuidas (OTel) | 4317/4318/16686 |

**`wa-backend`** corre en un compose separado (`app/wa-backend/`).

**Infra externa** (composes independientes, red `npm_network`): Postgres, Redis, Vault, reverse-proxy de borde (Nginx puro u otro — a elección del deployer).

### Panel master

Accesible en el subdominio master del deployer. Permite:
- Crear y gestionar tenants (provisioning automático de BD, migraciones y claves JWT en Vault).
- Ver estado de salud de cada tenant.
- Administrar sesiones WhatsApp por tenant.
- Gestionar usuarios de cada tenant.

### Panel de operadores

Un container `panel_frontend` por tenant (diferenciado por subdominio vía Nginx). Incluye:
- Meta Inbox multicanal (WhatsApp, Messenger, Instagram).
- Control de etapas conversacionales (StageControl).
- Supervisión de cola humana con alertas en tiempo real (SLA sin polling).
- Gestión de asignación: manual, claim, round-robin con horario operativo.
- Control wa-backend, agenda, reportes e integraciones Meta.

## Estructura

```
app/
  agora/
    api-backend-nest/   # NestJS — backend operativo y master (APP_ROLE=master)
    frontend/           # React + Vite — panel operadores y master (mismo build, distinto scope)
    websocket/          # Socket.IO — salas tenant-aware
  wa-backend/           # bridge WhatsApp/Baileys (compose propio)
  fb-backend/           # bridge Facebook Messenger (Express)
  fb-go/                # transporte MQTT Facebook (Go, mautrix/meta)
  env/                  # templates de configuracion por perfil

n8n/
  docker-compose.yml
  whisper/              # STT (solo usado por n8n)
  tesseract/            # OCR (solo usado por n8n)
  env/                  # templates de configuracion por perfil

scripts/                # utilidades de desarrollo
docs/deployment/        # guias de despliegue propio (self-hosting)
```

## Configuracion

Los archivos `app/env/*.env` y `n8n/env/*.env` son templates con placeholders. Los valores reales, credenciales, dominios, tokens y rutas de infraestructura deben vivir fuera del repositorio en archivos ignorados o en un gestor de secretos.

## Documentacion

- `CHANGELOG.md`: historial de releases.
- `docs/deployment/MONOREPO-BLUEPRINT.md`: mapa de servicios y estructura del repo.
- `docs/deployment/OPERATIONS-CONCEPTS.md`: qué hace falta para levantar y operar el stack por tu cuenta.
- `docs/deployment/SECRETS-VAULT.md`: convención de secretos por servicio (Vault u otro gestor).
- `docs/deployment/PRISMA-MIGRATIONS-RUNBOOK.md`: procedimiento de migraciones y recuperación ante fallos.

Este fork público no incluye los scripts ni workflows de CI/CD del despliegue original — están atados a infraestructura propia que no forma parte del código que se comparte. Los documentos de arriba explican los conceptos para que puedas armar tu propia versión.

## Comunidad

¿Preguntas sobre el stack, configuración o despliegue? Únete al servidor de Discord:

[![Discord](https://img.shields.io/badge/Discord-Agora_Platform-5865F2?logo=discord&logoColor=white)](https://discord.gg/SJFvqdcJW)

El bot **@Agora_Bot** está disponible en el servidor para responder preguntas técnicas sobre el stack.

## Licencia

El código propio de este repositorio se distribuye bajo la licencia **MIT** — libre para cualquier uso. Ver `LICENSE`.

Dependencias de terceros incluidas o referenciadas, cada una bajo su propia licencia:

| Componente | Licencia | Restricción relevante |
|---|---|---|
| [Baileys](https://github.com/WhiskeySockets/Baileys) | GPL-3.0 | Distribución de código que lo use debe ser GPL-3.0 |
| [n8n](https://github.com/n8n-io/n8n) | Sustainable Use License | No puede ofrecerse como servicio gestionado a terceros |
| [Whisper](https://github.com/openai/whisper) | MIT | Sin restricciones relevantes |
| [Tesseract](https://github.com/tesseract-ocr/tesseract) | Apache 2.0 | Requiere atribución |
| [mautrix/meta](https://github.com/mautrix/meta) | AGPL-3.0 | Distribución de código que lo use debe ser AGPL-3.0 |
