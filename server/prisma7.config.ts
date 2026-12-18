import { config as loadEnvFile } from "dotenv";
import { defineConfig, env } from "prisma/config";

loadEnvFile({ path: [`.env.${process.env.NODE_ENV ?? "development"}`, ".env"], quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
