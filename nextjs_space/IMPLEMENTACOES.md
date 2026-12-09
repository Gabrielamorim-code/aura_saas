# Registro de Implementações — Aura SaaS

Este documento reúne todas as funcionalidades, ajustes de arquitetura, rotas de API e correções implementadas no projeto após a análise inicial.

---

## 1. Banco de Dados e Modelagem (SQLite + Prisma)

- **Configuração para SQLite** em `prisma/schema.prisma`:
  - `datasource db` configurado com `provider = "sqlite"`.
- **Vínculo de Cliente com Profissional Principal**:
  - Adicionado o campo `primaryProId` (FK opcional para `Professional`) e a relação `"ClientPrimaryPro"` no modelo `User` (`assignedClients` em `Professional`).
- **Bloqueios de Agenda (`ScheduleBlock`)**:
  - Modelo `ScheduleBlock` (`professionalId`, `tenantId`, `startDate`, `endDate`, `reason`) para impedir agendamentos em períodos de pausa, almoço ou indisponibilidade.
- **Duração de Procedimentos**:
  - Uso do campo `duration` (em minutos) no modelo `Service` para calcular o `endTime` dos agendamentos e evitar sobreposições na agenda.

---

## 2. Painel Super Admin (`app/admin/dashboard.tsx`)

- **Cards Indicadores Analíticos Clicáveis**:
  - Os cards de **Salões**, **Usuários** e **Agendamentos** navegam diretamente para suas respectivas abas analíticas (`saloes`, `usuarios`, `agendamentos`) com listagens detalhadas e busca.
- **Cadastro e Edição de Salões**:
  - Ao clicar em um salão cadastrado, abre-se o modal/formulário de visualização e edição completa (nome, slug, telefone, endereço, dias de inatividade), integrado à API `/api/admin/tenants` e `/api/admin/tenants/[id]`.
- **Acesso às Telas por Salão (`Acessar Telas`)**:
  - Adicionada a aba `simulador` (`Acessar Telas`) permitindo que o Super Admin selecione obrigatoriamente o salão desejado (`selectedTenantSlug`) antes de acessar as telas de Admin do Salão, Profissional ou Cliente.

---

## 3. Painel Admin do Salão (`app/[slug]/admin/dashboard.tsx`)

- **Cards Indicadores Analíticos**:
  - Cards clicáveis para **Agendamentos Hoje** (`appts_today`), **Agendamentos da Semana** (`appts_week`), **Clientes** (`clients`) e **Profissionais** (`pros`), abrindo os dados que alimentam cada indicador.
- **Gráfico e Métricas de Agendamentos**:
  - Gráfico com filtro de período (**Dia**, **Semana**, **Mês**) e filtro por **Profissional** (geral ou individual), exibindo totais por status (`CONFIRMED`, `PENDING`, `COMPLETED`, `CANCELLED`) e distribuição por profissional.
- **Gestão Completa e Atalhos de Edição**:
  - Controle completo de **Clientes** (incluindo seleção de profissional principal `primaryProId`), **Profissionais**, **Procedimentos/Serviços** (com campo de duração em minutos) e **Horários de Funcionamento**.
  - Botões/atalhos de edição direta nos registros de clientes, profissionais e procedimentos, conectados às rotas:
    - `/api/tenant/[slug]/clients` e `/api/tenant/[slug]/clients/[id]`
    - `/api/tenant/[slug]/professionals` e `/api/tenant/[slug]/professionals/[id]`
    - `/api/tenant/[slug]/services` e `/api/tenant/[slug]/services/[id]`
    - `/api/tenant/[slug]/schedules`
- **Novo Agendamento**:
  - Aba `new_booking` integrada com o componente `CalendarTimePicker` e botão padronizado **"Confirmar Agendamento"**.

---

## 4. Painel do Profissional (`app/[slug]/pro/dashboard.tsx`)

- **Visão Restrita ao Profissional**:
  - Replicação da estrutura de métricas, analíticos e gestão do Admin do Salão filtrada para o profissional autenticado (`proId`): visão geral, agendamentos do dia, todos os agendamentos, seus clientes vinculados, seus serviços, seus horários e criação de novos agendamentos.
- **Bloqueios de Horário**:
  - Aba `blocks` e modal **"Bloquear Horário na Agenda"** para criar e remover bloqueios de horário, além de suporte ao bloqueio também pelo Admin do Salão.

---

## 5. Agenda Visual, Horários Disponíveis e Prevenção de Conflitos

### 5.1. API de Horários Disponíveis
- **Arquivo:** `app/api/tenant/[slug]/available-slots/route.ts`
- **Funcionamento:**
  - Recebe `professionalId`, `date` (`YYYY-MM-DD`) e `duration` (em minutos).
  - Consulta o expediente do profissional (`Schedule`) para o dia da semana (padrão `08:00` às `19:00` caso não haja configuração específica).
  - Gera intervalos de 30 em 30 minutos e verifica colisões com:
    - Agendamentos ativos (`status` diferente de `CANCELLED`).
    - Bloqueios de agenda (`ScheduleBlock`).
  - Retorna `availableSlots` contendo **exclusivamente os horários livres** (horários agendados ou bloqueados são removidos da lista) e `timeline` com os metadados completos.

### 5.2. Componente Visual de Horários
- **Arquivo:** `components/calendar-time-picker.tsx`
- **Funcionamento:**
  - Exibe os horários disponíveis organizados em grade visual por turnos (**Manhã**, **Tarde** e **Noite**).
  - Horários já agendados ou bloqueados **não são exibidos** na interface.
  - Possui estado de carregamento, mensagem quando não há horários livres na data e limpeza automática da seleção caso o horário escolhido deixe de estar disponível após troca de data/serviço.
- **Integrado em:**
  - `app/[slug]/cliente/client-home.tsx` (fluxo do cliente)
  - `app/[slug]/admin/dashboard.tsx` (aba `new_booking`)
  - `app/[slug]/pro/dashboard.tsx` (aba `new_booking`)
- **Botão de Confirmação:**
  - Padronizado como **"Confirmar Agendamento"** nas telas de agendamento.

### 5.3. Validação de Conflitos e API de Bloqueios
- **Arquivo:** `app/api/tenant/[slug]/appointments/route.ts`
  - No `POST`, calcula `endTime` com base na duração do procedimento e valida sobreposição com `ScheduleBlock` e com agendamentos existentes (`status` diferente de `CANCELLED`), retornando HTTP `409` com mensagem descritiva em caso de conflito.
- **Arquivos de Bloqueios:**
  - `app/api/tenant/[slug]/blocks/route.ts` (`GET` e `POST`)
  - `app/api/tenant/[slug]/blocks/[id]/route.ts` (`DELETE`)

---

## 6. Correções de Bugs e Estabilidade

- **Erro de Hydration Mismatch (`app/layout.tsx`)**:
  - Removido o `<script>` externo no `<head>` e adicionado `suppressHydrationWarning` em `<html>` e `<body>` para evitar divergências entre HTML renderizado no servidor e no cliente.
- **Shift de Fuso Horário em Datas (`available-slots/route.ts` e `appointments/route.ts`)**:
  - Corrigido o uso de `new Date(date)` (que gerava deslocamento de dia em UTC-3) para parsing explícito de `YYYY-MM-DD` com `Date.UTC(...)` e janela de busca `±1 dia` filtrada por `toISOString().split('T')[0] === date`.
  - Isso garantiu que agendamentos criados sejam salvos no dia correto e imediatamente ocultados na listagem de horários disponíveis do profissional.
- **Limpeza Geral**:
  - Removido import não utilizado de `auth` em `available-slots/route.ts` e excluídos scripts temporários de verificação (`scripts/test-appts.ts`, `scripts/test-pros.ts`, `scripts/check-appts.mjs`).

## 7. Mensagens Personalizadas por Profissional

- **Banco de Dados**:
  - Adicionado o model `ProfessionalMessageTemplate`, vinculado ao profissional e ao salão, com exclusão em cascata e índices para as relações.
- **API Multi-Tenant**:
  - Criadas rotas para listar/criar, editar e excluir mensagens em `app/api/tenant/[slug]/professional-messages`.
  - Profissionais só acessam seus próprios registros; Admins podem gerenciar mensagens de profissionais do salão selecionado.
- **Painel**:
  - Adicionada a tela `app/[slug]/pro/messages` com cadastro e edição de nome e texto, seleção de profissional para Admin, inserção de variáveis, contador de caracteres, cópia e exclusão com confirmação.
  - Incluídos atalhos para Mensagens nos menus do Profissional e do Admin do Salão.
- **Variáveis disponíveis**:
  - `{cliente}`, `{profissional}`, `{servico}`, `{data}` e `{horario}` para uso nos textos personalizados.
  - A ação de WhatsApp no agendamento abre um seletor com as mensagens do profissional, mostra uma prévia com as variáveis preenchidas e permite abrir o WhatsApp para envio.

## 8. Navegação e Experiência dos Painéis

- **Navegação compartilhada do Profissional**:
  - Criado um shell reutilizável para o dashboard e as telas de Agenda, Clientes, Procedimentos, Cupons, Mensagens e Prontuários.
  - O item selecionado acompanha a rota e as abas do dashboard são refletidas na query string para preservar a navegação ao atualizar ou usar voltar/avançar.
- **Cabeçalho autenticado**:
  - Mantido o cabeçalho superior fixo com menu mobile e ação de sair no canto superior direito; removidos os controles de tema e logout duplicados das barras laterais.
  - Tema escuro premium fixado no `ThemeProvider`, sem alternância por preferência do sistema.
- **Painel Administrativo**:
  - Compartilhado o shell nas telas de configurações e mensagens, preservando a navegação do salão.
- **Responsividade e feedback visual**:
  - Aplicadas transições, estados de foco visíveis, conteúdo responsivo e rolagem horizontal para áreas que excedem a largura disponível.
  - Ajustados os cards KPI do profissional para evitar truncamento dos rótulos e subtítulos.
  - Padronizados estados vazios e adicionados skeletons para carregamento das páginas do Profissional.

- **Mensagens integradas ao painel do profissional**:
  - A aba e o item da sidebar abrem Mensagens dentro do dashboard em `?tab=messages`, preservando o cabeçalho, métricas e navegação.
  - O acesso direto de profissionais a `/pro/messages` redireciona para a aba integrada; o acesso administrativo existente permanece disponível.
  - Cabeçalho e cards de mensagens seguem a largura do painel, com títulos alinhados, prévia legível e ações alinhadas ao rodapé dos cards.

## 9. Ambiente de Demonstração

- O botão **Ver Demo** cria um tenant novo no schema PostgreSQL `demo`, popula os dados em uma transação e autentica o visitante como administrador.
- O seed inclui duas profissionais, horários de segunda a sábado, quatro serviços, três clientes, quatro agendamentos nas datas de hoje e amanhã pelo calendário de `America/Sao_Paulo`, um prontuário, um cupom e dois modelos de mensagens.
- O `getDbForSlug` direciona slugs `demo-*` para uma instância Prisma separada com `schema=demo`; autenticação por credenciais procura os usuários de demonstração no mesmo schema. As rotas de admin, profissional, cliente e suas APIs mantêm o mesmo roteamento.
- `DEMO_DATABASE_URL` pode apontar para a conexão da demo; se omitida, o cliente deriva a URL de `DATABASE_URL` e força `schema=demo`. URLs Supabase Transaction Pooler recebem `pgbouncer=true` e `connection_limit=1`.
- O botão da landing page cria o ambiente, autentica com NextAuth e só então navega para o painel com navegação de página completa, garantindo o envio do cookie de sessão.
- O layout dinâmico de `app/[slug]` mostra navegação entre as visões Salão, Profissional e Cliente. Cada demo expira após 24 horas; ambientes expirados exibem uma tela de renovação e convites para essas demos não aceitam novos cadastros.
- Os helpers `lib/tenant.ts` e `getDbForInviteToken` escolhem o banco pelo slug/token, incluindo leitura de convites demo e login de usuários registrados nesses convites. O campo opcional `Tenant.expiresAt` é incluído no schema Prisma; aplique `prisma/add_tenant_demo_expiration.sql` ao schema padrão e `prisma/create_demo_schema.sql` ao schema demo para atualizar instalações existentes.
- O schema deve ser criado/atualizado previamente com `prisma/create_demo_schema.sql`. Slugs e e-mails levam um sufixo aleatório por tenant para evitar colisões entre sessões simultâneas.

## 10. Identidade visual por estabelecimento

- O administrador do tenant pode carregar uma logo PNG, JPG, WEBP ou SVG. O processamento ocorre no navegador, converte para PNG transparente com dimensões máximas de 512 × 512 px e extrai uma paleta HSL com contraste WCAG.
- Os temas Claro, Escuro e Minha logo são aplicados no layout `app/[slug]`; no tema personalizado, primária, secundária, contraste e fundo são configuráveis, e os valores chegam também aos shells client-side por contexto.
- O componente `TenantBrand` usa a logo e o nome do salão nos cabeçalhos do admin, profissional e cliente, mantendo a marca Aura como fallback.
- Apenas o administrador associado ao slug pode editar os dados, a logo e o tema. A migração idempotente `prisma/add_tenant_branding.sql` adiciona as colunas aos schemas `public` e `demo`; execute-a no Supabase antes do deploy.
