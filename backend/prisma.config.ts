import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // `prisma generate` (run by npm install) needs no database, so a missing
    // DATABASE_URL must not break a fresh install. Migrate and seed still need it.
    url: process.env.DATABASE_URL ?? "",
  },
});
