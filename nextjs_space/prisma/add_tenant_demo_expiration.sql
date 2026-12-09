-- Apply to the application's default PostgreSQL schema (normally public).
-- Keeps the shared Prisma Tenant model compatible with existing non-demo tenants.
ALTER TABLE public."Tenant"
  ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3);
