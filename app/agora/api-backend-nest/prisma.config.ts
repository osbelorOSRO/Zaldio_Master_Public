import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL"),
    // Opcional: solo necesaria localmente para `prisma migrate dev` (shadow DB
    // persistente, ver .env). `prisma generate` en el build de Docker no la
    // usa y no siempre la tiene definida.
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
