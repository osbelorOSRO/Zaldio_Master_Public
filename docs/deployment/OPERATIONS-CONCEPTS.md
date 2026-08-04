# Conceptos operativos

Este repo no incluye los scripts de operación del despliegue original (viven
fuera de este fork a propósito, porque están atados a una topología de
infraestructura específica: nombres de host, red Tailscale, runner de CI/CD
self-hosted). Lo que sí tiene sentido compartir es **qué hace falta
resolver** para operar el stack — así cualquiera puede escribir su propia
versión de estos scripts para su propia infraestructura.

## Qué necesitas para levantar el stack

### 1. Red Docker compartida

Todos los servicios (app, n8n, y los externos — Postgres, Redis, Vault,
reverse proxy) deben compartir una red Docker (`bridge`) para resolverse por
nombre de contenedor. Créala una vez por host:

```bash
docker network create --driver bridge <nombre-de-tu-red>
```

### 2. Servicios externos al repo

Antes de levantar `app/` o `n8n/`, deben existir y estar en esa misma red:
- Postgres
- Redis
- Vault (ver `docs/deployment/SECRETS-VAULT.md`)
- Reverse proxy (a tu elección)

### 3. Preparar los archivos de secretos

Los templates versionados (`app/env/*.env`, `n8n/env/*.env`) no tienen
valores reales. El patrón que asume el código es: copiar el template a
`<perfil>.secrets.env` (gitignored) y completar ahí los valores reales —
o resolverlos en runtime desde Vault, según cómo lo configures.

```bash
cp app/env/<tu-perfil>.env app/env/<tu-perfil>.secrets.env
cp n8n/env/<tu-perfil>.env n8n/env/<tu-perfil>.secrets.env
# completar con valores reales
```

`scripts/init-service-envs.sh` hace lo mismo para los `.env` de cada
servicio individual (`app/agora/api-backend-nest`, `app/agora/websocket`,
`app/wa-backend`) a partir de su `.env.example`.

### 4. Base de datos — primera vez

Ver `docs/deployment/PRISMA-MIGRATIONS-RUNBOOK.md` para el procedimiento
completo (extensión `uuid-ossp` + `prisma migrate deploy`).

### 5. Validar antes de levantar

Antes de un `docker compose up`, vale la pena escribir (o adaptar) dos
chequeos simples:
- **Validación de env**: que las variables requeridas por cada servicio
  existan y no sean placeholders sin completar (buscar literales tipo
  `<algo>` en los valores).
- **Validación de compose**: `docker compose -f <archivo> config` sin
  levantar nada, para detectar errores de sintaxis o variables faltantes
  antes del `up` real.

### 6. Levantar

```bash
docker compose -f app/agora/docker-compose.yml --env-file <tu-perfil>.secrets.env up -d
docker compose -f app/wa-backend/docker-compose.yml --env-file <tu-perfil>.secrets.env up -d
docker compose -f n8n/docker-compose.yml --env-file <tu-perfil>.secrets.env up -d
```

### 7. Smoke check post-deploy

Un chequeo mínimo post-deploy verifica, por cada contenedor esperado: que
existe, que está `running`, y que su healthcheck (si lo define el compose)
está en `healthy`. También vale la pena confirmar que la red compartida
existe. Esto detecta rápido el caso típico de "el daemon de Docker se
reinició y algunos contenedores perdieron su attachment de red" sin tener
que revisar logs uno por uno.

### 8. Bajar

```bash
docker compose -f app/agora/docker-compose.yml down
docker compose -f app/wa-backend/docker-compose.yml down
docker compose -f n8n/docker-compose.yml down
```

## Arquitectura de frontend — un contenedor por dominio/ámbito

Si tu frontend sirve más de un ámbito (por ejemplo un panel de operador y un
panel de administración, en dominios distintos), conviene un contenedor por
ámbito en vez de uno solo sirviendo ambos dominios: con un único contenedor,
el nginx interno no puede saber a cuál backend enviar cada request si ambos
dominios comparten el mismo upstream configurado. Separarlos elimina la
ambigüedad — cada contenedor apunta inequívocamente a su propio backend vía
su propia variable de entorno de upstream.

### DNS diferido en el nginx interno del contenedor (importante)

Si tu nginx interno hace `proxy_pass` hacia otro contenedor por nombre, usa
la forma con variable, no el literal:

```nginx
set $api_up http://backend:4001;
proxy_pass $api_up;
```

en vez de:

```nginx
proxy_pass http://backend:4001;
```

Con `proxy_pass` literal, nginx resuelve el nombre una sola vez al arrancar
y cachea la IP. Si el contenedor destino se reinicia, su IP interna de
Docker cambia y nginx sigue apuntando a la IP vieja (`Connection refused`).
Con la forma de variable, nginx usa el resolver interno de Docker en cada
request y siempre resuelve la IP actual.

## Reverse proxy — el edge no es parte de este repo

El repo no asume un reverse proxy específico. Sea cual sea el que uses
(Nginx Proxy Manager, Nginx puro, Traefik, Caddy), su trabajo es solo:
1. Terminar TLS.
2. Enviar cada dominio al contenedor correspondiente (por su nombre en la
   red Docker compartida, o por el puerto que publica en el host).
3. Pasar el upgrade de WebSocket donde aplique (`Upgrade`/`Connection:
   upgrade`) para las rutas de socket.

El routing de rutas internas de API (`/api`, `/socket.io/`, etc.) lo maneja
el nginx **dentro** de cada contenedor de frontend, no el edge — el edge
solo necesita enrutar por dominio.

## Health checks del backend

El backend expone (al menos conceptualmente) dos niveles de healthcheck:
- Uno que responde si el proceso está vivo, sin depender de nada más.
- Uno que además valida la conexión a base de datos.

Tener ambos por separado ayuda a distinguir "el proceso está colgado" de
"el proceso está bien pero la base de datos no responde" sin tener que leer
logs para saberlo.

## Rollback

El patrón más simple y suficiente para la mayoría de los casos: volver al
commit/tag anterior y reconstruir/recrear los contenedores afectados.

```bash
git checkout <tag-anterior>
docker compose -f app/agora/docker-compose.yml up -d --build --force-recreate <servicios-afectados>
```

## Webhooks rechazados (401/403)

Las rutas protegidas por guard de firma/token estático (HMAC de Meta, token
compartido con n8n, etc.) fallan casi siempre por una de estas causas:
- El token/secreto se rotó de un lado y no del otro.
- Reloj desincronizado, si el guard valida timestamp además de firma.
- El request fue bloqueado en el edge (reverse proxy) antes de llegar al
  backend — en ese caso no aparece ni en logs ni en trazas del backend;
  revisar logs del propio edge.

Nunca hay un "restart" que resuelva un problema de credenciales
desincronizadas — hay que reconciliar el valor en ambos lados y confirmar
con logs que el rechazo dejó de aparecer.
