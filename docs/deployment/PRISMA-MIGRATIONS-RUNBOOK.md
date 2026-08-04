# Runbook — Prisma Migrations

## Base de datos nueva — primera vez

Solo aplica al montar una base de datos nueva desde cero.

**Paso 1 — habilitar la extensión `uuid-ossp`** antes de correr cualquier
migración (las migraciones usan `uuid_generate_v4()`; si se omite este
paso, el primer `migrate deploy` falla):

```bash
docker exec -it <contenedor-postgres> psql -U <user> -d <dbname> \
  -c 'CREATE EXTENSION IF NOT EXISTS "uuid-ossp";'
```

**Paso 2 — aplicar todas las migraciones** (crea todas las tablas, enums,
índices y permisos del sistema, desde el baseline inicial hasta la más
reciente, de una sola vez):

```bash
docker compose -p <tu-proyecto-compose> \
  --env-file app/env/<tu-perfil>.secrets.env \
  -f app/agora/docker-compose.yml \
  run --rm --no-deps backend \
  sh -c "npx prisma migrate deploy"
```

Esto no migra datos de negocio, solo estructura.

## Flujo normal en un pipeline de CI/CD propio

El patrón recomendado para automatizar esto en tu propio CI/CD es separar
migrar de reiniciar en dos pasos independientes:

1. **Build** — construir la imagen nueva del backend.
2. **Migrate** — correr `prisma migrate deploy` en un contenedor temporal
   conectado a la red Docker interna. Si este paso falla, el pipeline se
   detiene ahí.
3. **Restart** — reemplazar los contenedores solo si el paso de migración
   pasó.

Si el paso de migración falla, el backend actual sigue corriendo sin
cambios — nunca reinicies contenedores con una migración fallida a mitad de
camino.

## Intervención manual — cuándo y por qué

Es necesario intervenir manualmente si una migración quedó en estado
`failed` en la tabla `_prisma_migrations`. Esto ocurre cuando el SQL de una
migración empezó a ejecutarse y se rompió a mitad (ej. constraint
violation, tipo que ya existe, tabla que ya existe).

En ese estado, `prisma migrate deploy` se niega a continuar con error
`P3009`.

## Comandos de recuperación

Requieren que la imagen del backend (la que arma tu `docker-compose.yml`)
ya esté construida.

### 1 — Obtener el `DATABASE_URL`

```bash
DB_URL=$(grep '^API_DATABASE_URL=' app/env/<tu-perfil>.secrets.env | cut -d'=' -f2-)
```

### 2a — Marcar una migración como aplicada

Usar cuando el error es que la tabla/tipo ya existía antes de que Prisma la
empezara a gestionar.

```bash
docker run --rm \
  --network <tu-red-docker> \
  -e DATABASE_URL="$DB_URL" \
  <tu-imagen-backend> \
  sh -c "npx prisma migrate resolve --applied '<nombre_migracion>'"
```

### 2b — Marcar una migración como revertida

Usar cuando el SQL falló y la migración no llegó a aplicarse. Después de
esto hay que corregir el SQL y volver a desplegar.

```bash
docker run --rm \
  --network <tu-red-docker> \
  -e DATABASE_URL="$DB_URL" \
  <tu-imagen-backend> \
  sh -c "npx prisma migrate resolve --rolled-back '<nombre_migracion>'"
```

### 3 — Reiniciar el backend después de resolver

```bash
docker compose -p <tu-proyecto-compose> \
  --env-file app/env/<tu-perfil>.secrets.env \
  -f app/agora/docker-compose.yml \
  restart backend
```

## Cómo consultar el estado de migraciones

```bash
docker run --rm \
  --network <tu-red-docker> \
  -e DATABASE_URL="$DB_URL" \
  <tu-imagen-backend> \
  sh -c "npx prisma migrate status"
```

## Por qué correr esto vía `docker run` y no `npx` directo en el host

Si el host de deploy no tiene `node_modules` instalado (deploy solo por
imagen Docker, sin toolchain de Node en el host), `npx prisma` no funciona
ahí directamente. Además, si tu Postgres solo es accesible desde la red
Docker interna (no publicado al host), correr el comando desde un
contenedor en esa misma red es la única forma de alcanzarlo.

## Baseline inicial (solo una vez, por base de datos que ya tenía tablas)

Si estás configurando Prisma Migrate sobre una base de datos que ya tenía
tablas creadas por otro medio (`db push`, SQL directo, otra herramienta),
hay que marcar el baseline como aplicado antes del primer deploy real:

```bash
docker run --rm \
  --network <tu-red-docker> \
  -e DATABASE_URL="$DB_URL" \
  <tu-imagen-backend> \
  sh -c "npx prisma migrate resolve --applied '0_init'"
```

Esto le dice a Prisma que la base de datos ya tiene ese estado y no debe
ejecutar ese SQL.
