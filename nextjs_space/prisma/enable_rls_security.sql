-- ============================================================================
-- Aura SaaS — Blindagem de Banco de Dados Supabase (RLS & Least Privilege)
-- ============================================================================
-- Objetivo:
--   1. Ativar Row Level Security (RLS) em todas as tabelas dos schemas
--      `public` e `demo`, bloqueando qualquer leitura/escrita via PostgREST
--      com as roles `anon` ou `authenticated`.
--   2. Revogar privilégios desnecessários das roles `PUBLIC`, `anon` e
--      `authenticated` nos schemas `public` e `demo`.
--   3. Preservar acesso integral para o backend via Prisma (`postgres` /
--      `service_role`).
--
-- Script idempotente: pode ser executado múltiplas vezes com segurança no
-- SQL Editor do Supabase.
-- ============================================================================

BEGIN;

-- 1. Revogar acesso ao schema `demo` para roles de API pública (PostgREST)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'demo') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA demo FROM PUBLIC';
    EXECUTE 'REVOKE USAGE ON SCHEMA demo FROM anon, authenticated';
  END IF;
END
$$;

-- 2. Ativar RLS e revogar privilégios em todas as tabelas existentes de `public` e `demo`
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT schemaname, tablename
    FROM pg_tables
    WHERE schemaname IN ('public', 'demo')
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY;', rec.schemaname, rec.tablename);
    EXECUTE format('REVOKE ALL ON TABLE %I.%I FROM PUBLIC;', rec.schemaname, rec.tablename);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON TABLE %I.%I FROM anon;', rec.schemaname, rec.tablename);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON TABLE %I.%I FROM authenticated;', rec.schemaname, rec.tablename);
    END IF;
  END LOOP;
END
$$;

-- 3. Ativação explícita de RLS nas tabelas do schema `public` (documentação e garantia)
ALTER TABLE IF EXISTS public."Tenant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."Professional" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."Service" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."Schedule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."ScheduleBlock" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."Appointment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."Coupon" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."ClientRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."InviteLink" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."MessageTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."ProfessionalMessageTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."DemoLead" ENABLE ROW LEVEL SECURITY;

-- 4. Ativação explícita de RLS nas tabelas do schema `demo` (quando existir)
DO $$
DECLARE
  demo_tables TEXT[] := ARRAY[
    'Tenant',
    'User',
    'Professional',
    'Service',
    'Schedule',
    'ScheduleBlock',
    'Appointment',
    'Coupon',
    'ClientRecord',
    'InviteLink',
    'MessageTemplate',
    'ProfessionalMessageTemplate',
    'DemoLead'
  ];
  tbl TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'demo') THEN
    FOREACH tbl IN ARRAY demo_tables
    LOOP
      IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'demo' AND table_name = tbl
      ) THEN
        EXECUTE format('ALTER TABLE demo.%I ENABLE ROW LEVEL SECURITY;', tbl);
      END IF;
    END LOOP;
  END IF;
END
$$;

-- 5. Garantir privilégios apenas para roles administrativas / backend (service_role)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role';
    EXECUTE 'GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role';
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'demo') THEN
      EXECUTE 'GRANT USAGE ON SCHEMA demo TO service_role';
      EXECUTE 'GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA demo TO service_role';
      EXECUTE 'GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA demo TO service_role';
    END IF;
  END IF;
END
$$;

-- 6. Impedir que futuras tabelas criadas no schema `public` ou `demo` recebam acesso público padrão
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'demo') THEN
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA demo REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA demo REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA demo REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated';
  END IF;
END
$$;

COMMIT;
