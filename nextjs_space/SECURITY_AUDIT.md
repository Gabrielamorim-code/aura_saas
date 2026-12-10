# Auditoria de Segurança de Aplicações (AppSec) — Aura SaaS

**Escopo:** Diretório `nextjs_space/` (`app/api/**`, `app/[slug]/**`, `app/admin/**`, `lib/**`, `auth.ts`, `next.config.js`, `prisma/**`, `types/**`)  
**Stack:** Next.js 16.4.5 (App Router), TypeScript, Prisma ORM, PostgreSQL / Supabase (schemas `public` e `demo`), NextAuth v5  
**Data da Auditoria:** 2026-12-10

---

## Sumário Executivo

A varredura completa do código-fonte identificou **falhas críticas de isolamento multi-tenant, IDOR, BFLA (Broken Function Level Authorization), exposição de hashes de senha (`passwordHash`) e PII em APIs/RSC, Mass Assignment, aceitação de SVG em upload de logo, ausência de rate limiting, ausência de cabeçalhos de segurança HTTP e ausência de Row Level Security (RLS) no Supabase**.

| Severidade | Quantidade | Principais Riscos |
| --- | --- | --- |
| **Crítica** | 6 | IDOR cross-tenant sem validação de `tenantId`/`tenantSlug`, endpoints administrativos/profissionais sem checagem de `role`, retorno de `passwordHash` em JSON, aceitação de `image/svg+xml` no upload de logo e ausência de RLS no Supabase |
| **Alta** | 9 | Vazamento de PII (`clientName`, `title`, `notes`) em `available-slots`, ausência de guarda uniforme `tenantSlug === slug`, colisão/bypass entre schemas `public` e `demo`, falta de rate limiting, ausência de headers HTTP de segurança e sessão sem checagem de tenant ativo/demo expirado |
| **Média** | 5 | Mass Assignment em `signup`/`profile`/`tenants`, exposição de `error.message` em `demo/start`, queries RSC com `include: { user: true }`, ausência de validação de tamanho/formato de payloads e falta de validação de env vars no startup |
| **Baixa** | 2 | Tipagem incompleta de sessão (`as any` em `next-auth.d.ts`) e `next.config.js` sem CSP/HSTS em produção |

---

## Parte 1 — Mapeamento Detalhado de Vulnerabilidades e Vazamentos

### 1. Quebra de Isolamento Multi-Tenant e IDOR (Cross-Tenant Data Leak)

1. **[CRÍTICA] Leitura irrestrita de agendamentos entre salões e entre usuários**
   - **Arquivo:** `app/api/tenant/[slug]/appointments/route.ts` (`GET`, linhas 7–35)
   - **Falha:** Verifica apenas `if (!session?.user)` e consulta `tenant` pelo `slug`, sem validar `session.user.tenantSlug === slug` (exceto `SUPER_ADMIN`). Além disso, não restringe `clientId = session.user.id` para `CLIENT` nem `professionalId = session.user.professionalId` para `PROFESSIONAL`.
   - **Impacto:** Qualquer usuário autenticado de um salão A (inclusive `CLIENT`) pode ler todos os agendamentos, nomes, telefones de clientes e serviços de qualquer outro salão B apenas alterando `[slug]` na URL.

2. **[CRÍTICA] Criação e edição de clientes sem validação de `tenantSlug`, `role` ou `tenantId`**
   - **Arquivos:**
     - `app/api/tenant/[slug]/clients/route.ts` (`POST`, linhas 6–42)
     - `app/api/tenant/[slug]/clients/[id]/route.ts` (`PATCH`, linhas 6–36)
   - **Falha:**
     - `POST /clients` não verifica `role` nem `session.user.tenantSlug === slug`, e não valida se `primaryProId` pertence ao `tenant.id`.
     - `PATCH /clients/[id]` não verifica `role`, não verifica `tenantSlug === slug`, e executa `prisma.user.findUnique({ where: { id } })` seguido de `prisma.user.update({ where: { id } })` **sem** filtrar `tenantId: tenant.id` nem `role: 'CLIENT'`.
   - **Impacto:** Qualquer usuário autenticado de qualquer salão (inclusive `CLIENT`) pode criar clientes em outro salão ou alterar `name`, `email`, `phone` e `primaryProId` de qualquer usuário da base (inclusive contas `ADMIN` ou `SUPER_ADMIN`) trocando o parâmetro `id`.

3. **[CRÍTICA] Criação e edição de profissionais sem validação de `tenantSlug`, `role` ou `tenantId`**
   - **Arquivos:**
     - `app/api/tenant/[slug]/professionals/route.ts` (`POST`, linhas 7–24)
     - `app/api/tenant/[slug]/professionals/[id]/route.ts` (`PATCH`, linhas 6–46)
   - **Falha:**
     - `POST /professionals` checa apenas `if (!session?.user)` — sem checar `role` ou `tenantSlug === slug`.
     - `PATCH /professionals/[id]` checa apenas `if (!session?.user)` e executa `prisma.professional.findUnique({ where: { id } })` e `prisma.user.update({ where: { id: pro.userId } })` sem filtrar por `tenantId: tenant.id`.
   - **Impacto:** Um usuário `CLIENT` ou de outro salão pode criar novos profissionais ou alterar nome, e-mail de login, especialidades e status `active` de profissionais de outro salão.

4. **[ALTA] Checagem incompleta de `tenantSlug === slug` para `PROFESSIONAL` e `CLIENT` em múltiplas rotas**
   - **Arquivos:**
     - `app/api/tenant/[slug]/appointments/route.ts` (`POST`, linha 76: checa `tenantSlug !== slug` apenas para `ADMIN`; queries `scheduleBlock` na linha 112 e `appointment` na linha 130 omitem `tenantId: tenant.id`)
     - `app/api/tenant/[slug]/appointments/[id]/route.ts` (`PATCH`, linha 25: checa `tenantSlug !== slug` apenas para `ADMIN`)
     - `app/api/tenant/[slug]/blocks/route.ts` (`GET`/`POST`, linhas 14 e 46: checam `tenantSlug !== slug` apenas para `ADMIN`)
     - `app/api/tenant/[slug]/blocks/[id]/route.ts` (`DELETE`, linha 15: checa `tenantSlug !== slug` apenas para `ADMIN`)
     - `app/api/tenant/[slug]/coupons/route.ts` (`GET`/`POST`, linhas 16 e 86: não validam `tenantSlug === slug` para `PROFESSIONAL` e `GET` retorna `[]` antes da autorização se tenant não existir)
     - `app/api/tenant/[slug]/coupons/[id]/route.ts` (`getOwnedCoupon`, linha 14: valida `tenantSlug !== slug` apenas para `ADMIN`)
     - `app/api/tenant/[slug]/invite/route.ts` (`POST`, linha 24: valida `tenantSlug !== slug` apenas para `ADMIN`)
     - `app/api/tenant/[slug]/schedules/route.ts` (`POST`, linha 26: valida `tenantSlug !== slug` apenas para `ADMIN`)
     - `app/api/tenant/[slug]/services/route.ts` (`POST`, linha 27: valida `tenantSlug !== slug` apenas para `ADMIN`)
     - `app/api/tenant/[slug]/services/[id]/route.ts` (`PATCH`/`DELETE`, linhas 15 e 62: validam `tenantSlug !== slug` apenas para `ADMIN`)
     - `app/api/tenant/[slug]/clients/[id]/records/route.ts` (`GET`/`POST`, linhas 18 e 64: validam `tenantSlug !== slug` apenas para `ADMIN`)
   - **Impacto:** Falta de defesa em profundidade consistente entre `public` e `demo`, além de permitir enumeração de existência de recursos/tenants e risco de colisão caso `professionalId` ou `id` seja utilizado fora do escopo estrito do `tenantSlug`.

5. **[ALTA] Isolamento insuficiente entre schemas `public` e `demo`**
   - **Arquivos:** `auth.ts` (linhas 25–36), `app/api/auth/login/route.ts` (linhas 13–24), `lib/db.ts` (linhas 52–73)
   - **Falha:**
     - `auth.ts` e `/api/auth/login` consultam `public` e depois fazem fallback automático para `demo` sem validar se o tenant está `active` ou se o ambiente `demo` já expirou (`expiresAt <= now`).
     - `getDbForAppointmentId(id)` em `lib/db.ts` consulta `public` e cai em `demo` sem verificar `active` ou expiração do tenant demo.
     - Sessões criadas no `demo` não possuem validação contínua de expiração no callback JWT/Session nem bloqueio de cruzamento de schema caso `SUPER_ADMIN` (`public`) ou usuário comum interaja com rotas `[slug]`.

---

### 2. Escalação de Privilégio Horizontal e Vertical (BFLA)

1. **[CRÍTICA] Endpoints administrativos de profissionais e clientes acessíveis por `CLIENT` e `PROFESSIONAL`**
   - **Arquivos:**
     - `app/api/tenant/[slug]/professionals/route.ts` (`POST`) e `professionals/[id]/route.ts` (`PATCH`): sem validação de `ADMIN`/`SUPER_ADMIN`.
     - `app/api/tenant/[slug]/clients/route.ts` (`POST`) e `clients/[id]/route.ts` (`PATCH`): acessíveis por `CLIENT`; permitem ainda que `PROFESSIONAL` edite clientes de outros profissionais do mesmo salão e altere `primaryProId`.
   - **Impacto:** Escalação vertical (`CLIENT` atuando como `ADMIN`) e horizontal (`PROFESSIONAL` manipulando clientes não vinculados a ele).

2. **[ALTA] Listagem de agendamentos sem trava por perfil (`CLIENT` / `PROFESSIONAL`)**
   - **Arquivo:** `app/api/tenant/[slug]/appointments/route.ts` (`GET`)
   - **Falha:** Um `CLIENT` pode consultar agendamentos de qualquer cliente do salão; um `PROFESSIONAL` pode passar `?professionalId=<outro_pro>` ou omitir o filtro para listar a agenda de outros profissionais.

3. **[MÉDIA] `PATCH /api/tenant/[slug]/services/[id]` permite que `PROFESSIONAL` reatribua `professionalId`**
   - **Arquivo:** `app/api/tenant/[slug]/services/[id]/route.ts` (linhas 31–43)
   - **Falha:** Embora cheque `existing.professionalId !== user.professionalId`, se um `PROFESSIONAL` enviar `professionalId` de outro colega no body do `PATCH`, o código aceita transferir o serviço para outro profissional do salão.

4. **[MÉDIA] Código HTTP `401` em vez de `403` em `/api/admin/tenants` e ausência de checagem de expiração em `[slug]`**
   - **Arquivos:** `app/api/admin/tenants/route.ts` (linha 9), `app/api/admin/tenants/[id]/route.ts` (linhas 9 e 30)
   - **Falha:** Usuários autenticados sem `SUPER_ADMIN` recebem `401` em vez de `403`, e `app/[slug]/admin/page.tsx` permite `ADMIN` mesmo se `tenant.active === false`.

---

### 3. Exposição Excessiva de Dados Sensíveis (Data Leaks em API e RSC)

1. **[CRÍTICA] Retorno direto de `passwordHash` em respostas JSON da API de Clientes**
   - **Arquivos:**
     - `app/api/tenant/[slug]/clients/route.ts` (`POST`, linha 37: `return NextResponse.json(user)`)
     - `app/api/tenant/[slug]/clients/[id]/route.ts` (`PATCH`, linha 31: `return NextResponse.json(updated)`)
   - **Falha:** As chamadas `prisma.user.create` e `prisma.user.update` não possuem `select` explícito, retornando o campo `passwordHash` (hash bcrypt da senha do usuário) diretamente no payload HTTP JSON.

2. **[ALTA] Vazamento de PII e detalhes internos de clientes/bloqueios em `available-slots`**
   - **Arquivo:** `app/api/tenant/[slug]/available-slots/route.ts` (`GET`, linhas 65–162)
   - **Falha:** Rota pública (sem autenticação) que retorna o array `timeline` contendo `clientName` (nome completo do cliente agendado), `title` (nome do serviço ou motivo de bloqueio administrativo) e `durationMinutes`. Nenhuma tela do front-end (`CalendarTimePicker` / `AllProfessionalsTimePicker`) consome `timeline`.
   - **Impacto:** Qualquer visitante anônimo pode coletar nomes de clientes e horários de atendimento de qualquer salão.

3. **[ALTA] Queries Prisma com `include: { user: true }` ou `findMany` sem `select` em RSC e API**
   - **Arquivos:**
     - `app/api/tenant/[slug]/professionals/[id]/route.ts` (linha 17: `include: { user: true }`)
     - `app/[slug]/pro/page.tsx` (linha 66: `include: { user: true }`; linha 110: `prisma.user.findMany` sem `select`)
     - `app/[slug]/admin/page.tsx` (linha 62: `prisma.user.findMany` sem `select`)
     - `app/admin/page.tsx` (linha 22: `prisma.user.findMany` sem `select`)
     - `app/[slug]/cliente/perfil/page.tsx` (linha 15: `prisma.user.findUnique` sem `select`)
     - `auth.ts` (linhas 28, 32, 35: `include: { tenant: true, professional: true }`)
     - `app/api/auth/login/route.ts` (linhas 16, 20, 23: `include: { tenant: true, professional: true }`)
   - **Impacto:** Carrega `passwordHash` e todos os campos da tabela `User` na memória do servidor/RSC, aumentando o risco de serialização acidental para Client Components.

4. **[MÉDIA] Exposição de dados em endpoints públicos de agendamento**
   - **Arquivos:**
     - `app/api/public/appointments/[id]/route.ts` (`GET`, linhas 11–47): endpoint público sem autenticação que retorna `notes` (observações potencialmente sensíveis do atendimento), nome completo do cliente e `tenant.slug`.
     - `app/api/appointments/[id]/confirm/route.ts` (`POST`): endpoint sem autenticação e sem validação de `tenant.active`/expiração.

5. **[MÉDIA] Exposição de mensagem de erro interna do banco/Prisma em `/api/demo/start`**
   - **Arquivo:** `app/api/demo/start/route.ts` (linhas 42–50)
   - **Falha:** Retorna `details: error.message...` na resposta HTTP `500`, podendo expor estrutura de tabelas, nomes de colunas ou erros internos do PostgreSQL/Prisma em produção.

---

### 4. Mass Assignment e Falta de Validação de Entrada

1. **[ALTA] Auto-vinculação arbitrária de `tenantId` no cadastro público (`/api/signup`)**
   - **Arquivo:** `app/api/signup/route.ts` (linhas 9 e 20)
   - **Falha:** Lê `tenantId` diretamente do corpo JSON quando `inviteToken` não é informado (`let resolvedTenantId = tenantId ?? null`). Um atacante pode registrar uma conta `CLIENT` em qualquer estabelecimento privado sem possuir um `InviteLink` válido.

2. **[ALTA] Ausência de validação estrita de payload e limites de tamanho nas APIs**
   - **Arquivos:** `app/api/signup/route.ts`, `app/api/profile/route.ts`, `app/api/admin/tenants/route.ts`, `app/api/admin/tenants/[id]/route.ts`, `app/api/tenant/[slug]/clients/**`, `app/api/tenant/[slug]/professionals/**`, `app/api/tenant/[slug]/services/**`, `app/api/tenant/[slug]/appointments/**`, `app/api/tenant/[slug]/blocks/**`
   - **Falha:** Falta validação centralizada de formato de e-mail, força mínima de senha, formato de `slug` (impedindo criação de `demo-*` no schema `public`), datas inválidas (como `birthday` em `/api/profile`), limites de comprimento de strings (`notes`, `bio`, `description`, `reason`, `specialties`) e rejeição de campos não permitidos.

---

### 5. XSS Armazenado e Vulnerabilidades no Upload de Logo / Inputs

1. **[CRÍTICA] Aceitação de `image/svg+xml` no upload de logo (`Tenant.logo`)**
   - **Arquivos:**
     - `lib/logo-theme.ts` (linha 284: `const supportedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']`)
     - `app/[slug]/admin/settings/settings-form.tsx` (linha 179: `accept="image/png,image/jpeg,image/webp,image/svg+xml"`)
   - **Falha:** Permite que o usuário selecione arquivos SVG (XML que pode conter `<script>`, `onload`, `<foreignObject>` etc.). Mesmo com conversão via `<canvas>` no cliente, manter suporte a SVG no fluxo aumenta a superfície de XSS no navegador e vai contra a política estrita de rasterização segura.
   - **Backend (`app/api/tenant/[slug]/settings/route.ts`, linha 49):** Aceita strings Base64 de até `2 * 1024 * 1024` (2 MB), acima do limite seguro de 600 KB para armazenamento em coluna `TEXT` carregada no layout de todas as páginas do salão, e não valida os magic bytes do conteúdo decodificado.

2. **[MÉDIA] Falta de sanitização e limite em campos de texto armazenados**
   - **Arquivos:** `app/api/tenant/[slug]/appointments/route.ts`, `appointments/[id]/route.ts`, `services/route.ts`, `professionals/route.ts`, `blocks/route.ts`, `clients/[id]/records/route.ts`, `professional-messages/route.ts`
   - **Falha:** Campos como `notes`, `bio`, `description`, `reason` e `content` não passam por sanitização/normalização de caracteres de controle nulos e limites consistentes de tamanho.

---

### 6. Autenticação, Sessão e Abuso de Endpoints Públicos

1. **[ALTA] Sessão NextAuth sem checagem de tenant ativo / demo expirado e sem política explícita de cookies/expiração**
   - **Arquivo:** `auth.ts` (linhas 7–84)
   - **Falha:**
     - Não define `session.maxAge`, `session.updateAge`, nem atributos explícitos de cookie (`httpOnly: true`, `sameSite: 'lax'`, `secure` em produção).
     - `authorize()` não bloqueia login quando `tenant.active === false`, quando `professional.active === false` (`role === 'PROFESSIONAL'`) ou quando `isDemoSlug(slug)` e `tenant.expiresAt <= new Date()`.
     - O callback `jwt`/`session` não revalida/invalida sessões de demos expiradas.
     - `app/api/auth/login/route.ts` duplica a autenticação fora do fluxo CSRF do NextAuth e não verifica status ativo/expiração nem aplica rate limiting.

2. **[ALTA] Ausência de Rate Limiting em endpoints sensíveis e públicos**
   - **Arquivos:**
     - `app/api/auth/[...nextauth]/route.ts` e `app/api/auth/login/route.ts` (força bruta de credenciais)
     - `app/api/signup/route.ts` (criação em massa de contas)
     - `app/api/demo/start/route.ts` (spam de tenants e seed no schema `demo`, causando exaustão de disco/conexões)
     - `app/api/tenant/[slug]/appointments/route.ts` e `coupons/route.ts` (abuso de agendamentos / força bruta de códigos de cupom)
     - `app/api/tenant/[slug]/available-slots/route.ts`, `app/api/public/appointments/[id]/route.ts` e `app/api/appointments/[id]/confirm/route.ts`

---

### 7. Configuração de Hospedagem, Cabeçalhos HTTP e Banco (Supabase)

1. **[ALTA] Ausência de cabeçalhos de segurança HTTP e Middleware de proteção**
   - **Arquivos:** `next.config.js` (linhas 15–18), ausência de `middleware.ts`
   - **Falha:** `next.config.js` retorna `[]` em `headers()` fora do ambiente `development`. Não há `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` nem `Permissions-Policy`.

2. **[MÉDIA] Ausência de validação de variáveis de ambiente críticas no startup**
   - **Arquivos:** `lib/db.ts`, `auth.ts`
   - **Falha:** Não existe verificação centralizada garantindo presença de `DATABASE_URL` e `NEXTAUTH_SECRET` (com entropia mínima adequada em produção). Nenhuma variável sensível foi encontrada com prefixo `NEXT_PUBLIC_` no código atual.

3. **[CRÍTICA] Falta de Row Level Security (RLS) no Supabase (`public` e `demo`)**
   - **Arquivos:** `prisma/schema.prisma`, `prisma/create_demo_schema.sql` (linha 10: `GRANT USAGE ON SCHEMA demo TO anon, authenticated;`)
   - **Falha:** Nenhuma tabela dos schemas `public` e `demo` possui `ENABLE ROW LEVEL SECURITY` ativo, nem revogação explícita de permissões das roles `anon` e `authenticated` do PostgREST/Supabase. Caso a chave pública `anon` do projeto Supabase seja utilizada contra a API REST, os dados (incluindo `User.passwordHash`, `DemoLead.cpf`, `ClientRecord`) ficam expostos sem políticas RLS restritivas.
