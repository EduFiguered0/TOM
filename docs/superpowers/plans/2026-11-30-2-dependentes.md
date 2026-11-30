# Dependentes sem login — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um responsável cadastra jogadores na própria conta (sem e-mail/login), inscreve pelo QR e reporta por eles no mesmo celular, com um cartão por jogador.

**Architecture:** Dependente = `Account` com `guardianId` e `email` opcional. O servidor troca o "principal" pelo do dependente depois de conferir `guardianId` (`AccountService.actingAs`), e as rotas de jogador existentes são reaproveitadas sob o prefixo `/dependents/{id}/…`. Nada muda para TV, painel e enviador.

**Tech Stack:** TypeScript, Preact + Tailwind, Vitest, DynamoDB (aws-adapters), API Lambda.

**Spec:** `docs/superpowers/specs/2026-11-30-responsavel-dependentes-design.md` (item 2)

## Global Constraints

- Textos em pt-BR. Consentimento: menor → "Sou o responsável legal por este jogador e autorizo o uso dos dados acima"; adulto → "Esta pessoa autorizou que eu cadastre e use os dados dela para os torneios."
- Responsável: conta com login e ≥ 18 anos no ano corrente (`year - birthYear >= 18`). Até **6** dependentes.
- Vínculo não é transitivo: só `dependente.guardianId === principal.account.id`.
- Quem é juiz do evento não inscreve nem reporta por dependentes (mensagem existente "Você é juiz deste evento").
- **E-mail opcional só para dependente sem login** (`guardianId` e nenhum login). Dependente com conta própria ativa: e-mail obrigatório. Conta **sem** responsável continua exigindo e-mail e login.
- Confirmação de reporte por dependente mostra o **nome** do jogador: "Confirmar o resultado de **{Nome}**, mesa {n}: {opção}?".

## Review Focus

- Responsável A tenta agir pelo dependente de B (id adivinhado) → 403 `forbidden`, em todas as rotas `/dependents/{id}/…`.
- Dependente sem Player ID aparece na lista mas não pode ser inscrito ("Complete o cadastro com o Player ID para se inscrever").
- Dependente com Player ID já usado por outra conta → "Esse Player ID já está em uso, procure o ADM", e nada é gravado.
- Responsável e dependente na mesma mesa (pai x filho): cada cartão reporta pelo seu lado; o termômetro confere os dois normalmente.
- Remover dependente inscrito num evento em andamento → recusa ("Remova depois do evento ou peça ao ADM").

---

### Task 1: Modelo — e-mail opcional, `guardianId`, `onBehalfOf`

**Files:**
- Modify: `packages/core/src/identity/account.ts` (`Account.email: string | null`, `guardianId?: string | null`, eventos `dependent_created { guardianId }`, `dependent_removed`)
- Modify: `packages/core/src/shared/actor.ts` (player ganha `onBehalfOf?: string`)
- Modify: `packages/aws-adapters/src/dynamo-account-repository.ts` (`locksOf`: sem trava de e-mail quando `null`)
- Modify: `packages/core/src/identity/account-service.ts` (`players()`: `a.email?.includes(...)`)
- Modify: `packages/contracts/src/index.ts` (`AccountResponse.email: string | null`) e quem exibe e-mail no web (`home.tsx`, `players.tsx`, `registrations.tsx`, `team.tsx`, `admin-shell.tsx`: mostrar "sem e-mail")
- Test: `packages/aws-adapters/test/dynamo-account-repository.test.ts` (ou o teste existente do repositório)

**Regra (usuário): e-mail opcional só para dependente sem login.** `email === null` exige `guardianId` **e** `logins.length === 0`. Dependente com conta própria ativa (login, itens 3 e 4) tem e-mail obrigatório. Garantir com `assertEmailRule(account: Account): void` em `account.ts`, chamada no `save` dos dois repositórios (lança `InvalidAccountError`), e em teste.

- [ ] **Step 1:** testes:
  - `'conta sem e-mail não cria trava de e-mail; dois dependentes sem e-mail convivem'`: salvar duas contas com `guardianId` e `email: null` → ambas gravadas; `findByEmail` de qualquer valor → `null`.
  - `'conta sem responsável e sem e-mail é recusada no save'` (in-memory e Dynamo).
  - `'dependente com login e sem e-mail é recusado no save'`.
  - `'cadastro normal (POST /me) continua exigindo e-mail'`: `register` sem e-mail → erro.
- [ ] **Step 2:** rodar o teste → FAIL.
- [ ] **Step 3:** implementar; deixar o compilador (`npm run typecheck`) apontar cada uso de `email` e tratar `null`.
- [ ] **Step 4:** `npm run check` → verde.
- [ ] **Step 5:** commit `feat(conta): e-mail opcional e responsável no modelo`.

### Task 2: Criar, listar e agir pelo dependente (core)

**Files:**
- Modify: `packages/core/src/identity/account-service.ts`
- Modify: `packages/core/src/identity/account-repository.ts` + `in-memory-account-repository.ts` + Dynamo: `remove(id: string, events: readonly IdentityEvent[], expectedVersion: number): Promise<void>` (apaga conta e travas; eventos ficam até o TTL)
- Test: `packages/core/test/identity/dependents.test.ts`

**Interfaces (Produces):**
- `Principal` ganha `guardian?: Account` (o adulto que age).
- `createDependent(identity: Identity, input: { profile: Profile; playerId: string | null; email: string | null }): Promise<Account>`
- `dependentsOf(identity: Identity): Promise<Account[]>` (ordem alfabética)
- `actingAs(principal: Principal, accountId: string): Promise<Principal>` → `{ account: dependente, actor: playerId ? { role: 'player', accountId, playerId, onBehalfOf: guardian.id } : null, guardian }`
- `removeDependent(identity: Identity, accountId: string): Promise<void>`
- `setDependentPhoto(principal: Principal, photoId: string | null)` / `setImageConsentFor(principal: Principal, consent: boolean)`: versões que recebem o principal já resolvido (as atuais por `identity` passam a delegar para elas).

- [ ] **Step 1: testes** em `dependents.test.ts`:
  - `'adulto cadastra dependente menor com consentimento'` → conta com `guardianId`, `logins: []`, `email: null`, evento `dependent_created`.
  - `'adulto cadastra dependente adulto'` → aceito com `guardianConsent: true`.
  - `'dependente sem consentimento é recusado'` (qualquer idade) → `invalid_input`.
  - `'menor não pode ser responsável'` → `forbidden`.
  - `'sétimo dependente é recusado'` → `invalid_input` "Limite de 6 jogadores".
  - `'e-mail já usado é recusado'` → `account_exists` "Esse e-mail já tem conta; use Ligar responsável".
  - `'Player ID em uso é recusado'` → `player_id_taken`.
  - `'actingAs de dependente de outro responsável'` → `forbidden`.
  - `'actingAs devolve ator com onBehalfOf'`.
  - `'remover dependente libera o Player ID'` → `findByPlayerId` → `null`.
- [ ] **Step 2:** `npx vitest run packages/core/test/identity/dependents.test.ts` → FAIL.
- [ ] **Step 3:** implementar. Consentimento do dependente: `guardianConsent` obrigatório em qualquer idade (validar antes de `validProfile`). Limite e "adulto" contados com `clock.now()`. `dependentsOf` = `all()` filtrado por `guardianId` (poucas contas por loja).
- [ ] **Step 4:** testes passam; `npm run check` verde.
- [ ] **Step 5:** commit `feat(conta): responsável cadastra e age pelos dependentes`.

### Task 3: Inscrição e juiz

**Files:**
- Modify: `packages/core/src/tournament/registration-service.ts` (`join`, `rejoin`: recusar se `event.judges` inclui `account.id` **ou** `principal.guardian?.id`)
- Test: `packages/core/test/tournament/registration-service.test.ts` (ou o existente)

- [ ] **Step 1:** testes `'responsável inscreve o dependente pelo QR'` (inscrição com `accountId` do dependente, `by: 'self'`) e `'responsável juiz do evento não inscreve dependente'` → `forbidden`.
- [ ] **Step 2:** rodar → o segundo FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** verde.
- [ ] **Step 5:** commit `feat(inscrição): responsável inscreve dependente`.

### Task 4: API e contratos

**Files:**
- Modify: `packages/contracts/src/index.ts`: `DependentDto { id; profile; playerId; photo; imageConsent; email }`, `MeResponse.dependents: DependentDto[]`, `CreateDependentRequest` + `parseCreateDependentRequest`
- Modify: `apps/api/src/api.ts`
- Test: `apps/api/test/dependents.test.ts`

**Rotas (todas com `actingAs` antes; `ID` = regex `ACCOUNT_ID` existente):**

| Método | Caminho | Reaproveita |
| --- | --- | --- |
| POST | `/dependents` | `createDependent` → `201` + `MeResponse` |
| POST | `/dependents/{id}/remove` | `removeDependent` → `MeResponse` |
| POST | `/dependents/{id}/join/{code}` | handler de `/join/{code}` |
| GET | `/dependents/{id}/event` | handler de `/me/event` |
| POST | `/dependents/{id}/event/rejoin` | handler de `/me/event/rejoin` |
| GET | `/dependents/{id}/round` | handler de `/round/me` |
| POST | `/dependents/{id}/round/report` | handler de `/round/report` (checa `isJudging` do **responsável**) |
| POST | `/dependents/{id}/photo` | upload/remoção de foto |
| POST | `/dependents/{id}/image-consent` | autorização de imagem |

Extrair os handlers atuais para funções que recebem `Principal` (as rotas `/me…` passam o próprio; as `/dependents/{id}…` passam o de `actingAs`). `PhotoService.upload` passa a receber o dono (`Principal`).

- [ ] **Step 1:** testes de API: criar dependente e vê-lo em `GET /me`; `GET /dependents/{id}/round` de dependente alheio → 403; reporte por dependente grava ator com `onBehalfOf`; juiz escalado → 403 no reporte do dependente; remover dependente inscrito (não removido) no evento ativo → `event_state` "Remova depois do evento ou peça ao ADM"; pai x filho na mesma mesa → cada um reporta seu lado e a mesa fica verde.
- [ ] **Step 2:** rodar → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npm run check` verde.
- [ ] **Step 5:** commit `feat(api): rotas do responsável pelos dependentes`.

### Task 5: Web — "Meus jogadores"

**Files:**
- Create: `apps/web/src/screens/dependents.tsx` (lista + formulário + remover + foto/autorização por dependente reaproveitando `PhotoCard` com props de destino)
- Modify: `apps/web/src/api.ts` (`createDependent`, `removeDependent`, `dependent(id)` com `joinEvent/myEvent/rejoinEvent/myRound/report/setPhoto/setImageConsent` sob `/dependents/{id}`)
- Modify: `apps/web/src/screens/home.tsx` (cartão "Meus jogadores" para conta adulta)
- Test: `apps/web/test/dependents.test.ts` (validação do formulário: texto do consentimento muda com o ano; botão "Adicionar" some com 6)

- [ ] **Step 1:** testes da função pura `consentText(birthYear: number, now: Date): string` e `canAddDependent(count: number): boolean`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** implementar (skill `frontend-preact`).
- [ ] **Step 4:** `npm run check` verde; abrir no navegador (skill `browser-automation`) com 0, 1 e 6 dependentes.
- [ ] **Step 5:** commit `feat(web): responsável cadastra jogadores`.

### Task 6: Web — QR para vários e cartões empilhados

**Files:**
- Modify: `apps/web/src/pending-join.ts` / `apps/web/src/flow.ts`: com dependentes, o QR abre "Quem vai jogar?" (caixas: eu, se tiver Player ID; cada dependente com Player ID) e chama `join` de cada um; sem dependentes, igual a hoje.
- Modify: `apps/web/src/screens/my-event.tsx` e `apps/web/src/round/round-card.tsx`: recebem `player: { id: string | null; name; photo }` e um `api` "do jogador" (próprio ou `api.dependent(id)`); cabeçalho com foto + nome grande quando há mais de um jogador; confirmação com o nome.
- Modify: `apps/web/src/screens/home.tsx`: um `MyEventCard` + `RoundCard` por jogador (o próprio primeiro, se joga).
- Test: `apps/web/test/round.test.ts` (`confirmText(name, table, label)`), teste do seletor do QR.

- [ ] **Step 1:** testes `confirmText('João Silva', 12, 'Ganhei')` → `'Confirmar o resultado de João Silva, mesa 12: Ganhei?'`; seletor sem dependentes → não aparece.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npm run check` verde; navegador com responsável + 2 dependentes em mesas diferentes.
- [ ] **Step 5:** commit `feat(web): cartões por jogador e QR para vários`.

### Task 7: Spec, privacidade e ADM

**Files:**
- Modify: `docs/spec-tom.md` (decisão nº 5; "Conta e Player ID"; LGPD "dois e-mails" → dependentes)
- Modify: `apps/web/src/public/privacy-page.tsx` (parágrafo sobre dependentes e exclusão pelo responsável)
- Modify: `apps/web/src/screens/players.tsx` + `PlayerRowDto` (`guardian: string | null` → "dependente de Fulano")

- [ ] **Step 1:** teste do `toPlayerRow` com `guardian`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm run check` verde.
- [ ] **Step 5:** commit `docs: dependentes na spec e na privacidade`; push + PR.
