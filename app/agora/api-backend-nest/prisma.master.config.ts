import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/master/schema.prisma",
  datasource: {
    url: env("MASTER_DATABASE_URL"),
  },
});
