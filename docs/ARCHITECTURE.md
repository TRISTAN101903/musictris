# MUNICTRIS Architecture & Migration Guide

## 1. Music Provider Adapter Architecture

All streaming providers implement `MusicProviderAdapter` (`backend/src/providers/types.ts`):
- `isConfigured(): boolean`
- `getHealth(): Promise<ProviderHealth>`
- `verifyLicense(...): LicenseCheckResult`
- `search(query, limit): Promise<ProviderTrackResult[]>`
- `resolveStream(providerTrackId, requestedQuality): Promise<ProviderTrackSource | null>`

To add a new licensed provider:
1. Create a new adapter in `backend/src/providers/myProvider.ts` implementing `MusicProviderAdapter`.
2. Enforce license verification inside `verifyLicense`.
3. Register the instance inside `providerAdapters` in `backend/src/providers/registry.ts`.

No frontend changes are needed when adding compliant providers.

## 2. Migrating from SQLite to PostgreSQL

1. Install the PostgreSQL driver in `backend/`:
   ```bash
   npm install --prefix backend pg @types/pg
   ```
2. Create a PostgreSQL database and apply `database/postgres/schema.sql`:
   ```bash
   psql "$DATABASE_URL" -f database/postgres/schema.sql
   ```
3. Update `.env`:
   ```env
   DB_CLIENT=postgres
   DATABASE_URL=postgresql://munictris_user:password@localhost:5432/munictris
   ```
4. Seed initial data:
   ```bash
   npm run db:seed
   ```
