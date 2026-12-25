import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

// In Docker the settings are already in the environment.
if (existsSync('.env')) process.loadEnvFile('.env')

export default defineConfig({
  out: './drizzle',
  schema: './src/db/schema.ts',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
})
