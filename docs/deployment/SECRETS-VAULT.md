# Mapa de secretos (Vault)

Este stack está pensado para leer secretos desde HashiCorp Vault en
arranque, en vez de tenerlos en archivos de entorno versionados. No es
obligatorio usar Vault — es el patrón que asume el código de
`api-backend-nest` / `wa-backend` (auth por AppRole) — pero puedes adaptarlo
a otro gestor de secretos siguiendo el mismo mapa de qué necesita cada
servicio.

## Regla base

- En el repo (`*.env`, `.env.example`) solo van placeholders de **acceso** a
  Vault:
  - `VAULT_ADDR`
  - `VAULT_ROLE_ID`
  - `VAULT_SECRET_ID`
- Nunca van en el repo: tokens, passwords, API keys, access tokens, ni DSN
  con credenciales embebidas.

## Convención de paths en Vault

Un path base por servicio:
- `secret/data/<tu-namespace>/api-backend-nest`
- `secret/data/<tu-namespace>/websocket`
- `secret/data/<tu-namespace>/wa-backend`
- `secret/data/<tu-namespace>/n8n/<perfil>` (bootstrap)

Opcionalmente, separado también por entorno:
- `secret/data/<entorno>/<tu-namespace>/<servicio>`

El namespace y el nombre exacto de los paths son elección tuya — lo que
importa es la separación por servicio (cada AppRole con policy que solo lee
su propio path) y, si aplica, por entorno.

## Qué secreto necesita cada servicio

### `api-backend-nest`

Keys esperadas en su path:
- `DATABASE_URL`
- `MONGODB_URI` (si aplica)
- `REDIS_PASSWORD`
- `API_KEY_WS`
- `N8N_SECRET_TOKEN`
- `N8N_CALLBACK_SECRET_TOKEN`
- `N8N_API_KEY`
- `BOT_TOKEN_SECRET`
- `META_PAGE_ACCESS_TOKEN`
- `META_INSTAGRAM_ACCESS_TOKEN`
- `META_VERIFY_TOKEN`
- `META_IG_VERIFY_TOKEN`

`api-backend-nest` lee `API_KEY_WS` desde su propio path de Vault. El mismo
valor puede existir también en el path del websocket — el backend no
consulta el path del websocket, cada servicio lee solo el suyo.

### `websocket`

- `API_KEY_WS` (debe coincidir con el valor que usa el backend para
  autenticar la conexión interna).

### `wa-backend`

- `TOKEN_ENDPOINT_SECRET` (si se usa en runtime).
- Las llaves RSA/socket de sesión también van por Vault, no por archivo.

### `n8n` (vía bootstrap AppRole)

Un path por perfil:
- `secret/data/<tu-namespace>/n8n/<perfil-dev>`
- `secret/data/<tu-namespace>/n8n/<perfil-prod>`

Keys:
- `N8N_BASIC_AUTH_USER`
- `N8N_BASIC_AUTH_PASSWORD`
- `N8N_API_KEY_X`
- `N8N_CUSTOM_SECRET_KEY`
- `N8N_API_KEY_CALLBACK`

## Checklist de adopción en un despliegue nuevo

1. Crear un AppRole (role + policy) por servicio, con la policy limitada a
   leer únicamente el path de ese servicio.
2. Cargar los secretos reales en los paths definidos arriba.
3. En cada `*.secrets.env`, dejar solo las tres variables de acceso a Vault
   (`VAULT_ADDR`, `VAULT_ROLE_ID`, `VAULT_SECRET_ID`) — nunca los secretos en
   sí.
4. Levantar n8n primero y resolver su bootstrap de secretos (lee su propio
   path de Vault al arrancar).
5. Levantar el resto del stack (`app/agora/docker-compose.yml` y
   `app/wa-backend/docker-compose.yml`).
6. Verificar que cada servicio arrancó sano revisando sus logs — si el
   AppRole o el path están mal, el servicio falla al leer sus secretos en
   el arranque en vez de arrancar con valores vacíos.
