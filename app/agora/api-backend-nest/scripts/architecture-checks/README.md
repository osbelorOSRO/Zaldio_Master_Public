# Architecture checks

Checks incrementales para `ARCHITECTURE.md`.

Uso:

```bash
npm run architecture:check
npm run architecture:check -- --area 5
npm run architecture:check -- --area 1,2,10 --mode warn
npm run architecture:check -- --mode fail
npm run architecture:check -- --write-baseline
npm run ci:validate:full
```

Modos:

- `report`: muestra `info`, `warn` y `fail`; no bloquea.
- `warn`: muestra `warn` y `fail`; no bloquea.
- `fail`: muestra solo `fail` y sale con codigo 1 si hay alguno.

Cada area vive en `checks/area-XX-*.mjs`. El runner comun mantiene la salida
uniforme y permite promover reglas de `info` a `warn` o `fail` por etapa.
Si se solicita un area inexistente, el runner falla de forma explicita.

Baseline:

- `architecture-baseline.json` registra findings conocidos por `area`, `code`
  y `file`.
- Findings registrados como `known` o `allowed` bajan a severidad efectiva
  `info`.
- Findings no registrados aparecen como `new`.
- `--mode warn` y `--mode fail` sirven para detectar desviaciones nuevas sin
  bloquear por deuda inventariada.

El Area 2 (`RUTAS`) no admite supresion por baseline: su manifiesto es un
contrato de compatibilidad y cualquier drift permanece bloqueante.

## Area 2: rutas por consumidor

`architecture-manifests/routes-by-consumer.json` es el contrato versionado de
cada operacion HTTP de Nest. No es un reporte automatico: antes de commitear
cambios se revisan el consumidor, politica de cambio, owner y excepciones
publicas de cada operacion afectada.

```bash
npm run architecture:check -- --area 2 --mode fail
npm run architecture:routes:generate
```

El segundo comando reconstruye el inventario desde decorators Nest. Solo se
usa cuando se necesita regenerar el manifiesto y siempre requiere revision del
diff antes de commitearlo.

## Validacion completa del job `ci-nest`

`npm run ci:validate:full` ejecuta desde `api-backend-nest` el flujo local
completo equivalente al job `ci-nest` del workflow `ci-cd-agora.yml`,
incluyendo:

- build de `@agora/contracts`;
- `npm ci`, `npm audit`, Prisma tenant/master;
- `architecture:check` areas `1` a `13` con los mismos modos del CI;
- type-check, tests unitarios, Postgres limpio, `migrate deploy`, E2E, Redis,
  build y export OpenAPI.
