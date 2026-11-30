# Responsável com dependentes + empate no reporte — design

Data: 2026-11-30. Origem: evento do fim de semana (pai com 2 filhos e um celular só; jogador sem opção de empate).

## Por quê

- Jogadores menores: pela LGPD (art. 14), quem responde por eles é o responsável. Hoje cada criança precisa de e-mail e conta própria (`spec-tom.md`, "Dados pessoais"), o que não faz sentido para uma criança de 9 anos e força o "um celular, uma conta".
- O reporte "Ganhei/Perdi" (commit `6aaa05e`) deixou o empate de fora sem querer; o servidor já aceita e confere empate.

## Objetivos

1. Jogador reporta **Empate**.
2. Um responsável (adulto) cadastra filhos **sem login** dentro da própria conta, inscreve e reporta por eles.
3. Um adolescente com conta própria continua reportando sozinho, e o responsável **liga** a conta dele à sua (vê e reporta também).
4. Um perfil sem login pode **virar conta própria** quando o filho ganhar celular, sem perder Player ID, histórico ou o vínculo com o responsável.

## Não objetivos

- Trocar de conta no mesmo celular (alternar login): descartado, reabre o risco de marcar errado e briga com a sessão única.
- Botão separado de "Intentional draw" para o jogador (para o TOM vira empate igual).
- Responsável que não é ADM editar dados de dependente de outra pessoa; SMS.

## Anti-objetivos (falha mesmo funcionando)

- Reportar pelo filho errado. Todo reporte por dependente mostra **nome e foto do jogador** na confirmação.
- Ligar a conta de um menor sem ele saber.
- Abrir caminho para um adulto qualquer "adotar" Player IDs alheios.

## Abordagens consideradas

| | Como | Troca | Decisão |
| --- | --- | --- | --- |
| A | Dependentes dentro da conta do responsável (perfil sem login ou conta ligada) | Muda o modelo de conta e o reporte, mas mantém a sessão única e tira o e-mail da criança | **Escolhida** |
| B | Cada filho com conta/e-mail próprio + botão "alternar" | Pouco código, mas exige e-mail de criança e conflita com a sessão única | Descartada |
| C | Manter a regra atual (ADM reporta por quem não tem celular) | Zero código, não resolve a LGPD nem o caso real | Descartada |

## Decisões (do usuário)

- Ordem: 1 empate, 2 perfis sem login, 3 ligar adolescente, 4 promover perfil a conta. Um PR por item.
- Adolescente com conta própria **continua reportando sozinho**; o responsável ligado também reporta.
- Celular do responsável mostra **um cartão por jogador, empilhados** (ele mesmo, se joga, e cada dependente).
- Ligação do adolescente por **código de 6 dígitos, 10 minutos**, gerado pelo adolescente e digitado pelo responsável.

## Desenho

### 1. Empate

- `reportOptions()` ganha `{ label: 'Empate', report: { kind: 'score', own: 0, opponent: 0 }, tone: 'draw' }`.
- O servidor já valida (`assertValidGames(0,0)`) e confere (`thermometer.ts`: 0x0 contra 0x0 = empate). Só web + teste.

### 2. Dependente sem login

**Modelo.** O dependente é uma `Account` comum (reaproveita trava de Player ID, foto, inscrição, TTL, edição pelo ADM, lista de jogadores) com:

- `guardianId: string | null` — conta do responsável.
- `email: string | null` — **opcional só para dependente sem login** (usuário); dependente com conta própria ativa (itens 3 e 4) tem e-mail obrigatório. O responsável pode informar o e-mail do dependente no cadastro ou deixar em branco. Continua único: e-mail que já tem conta é recusado ("Esse e-mail já tem conta; use Ligar responsável").
- `logins` pode ficar vazio (`activeSession: null`). Conta sem responsável continua exigindo e-mail e login, como hoje.
- Novos eventos de identidade: `dependent_created` (no dependente, ator = responsável), `guardian_linked` / `guardian_unlinked`.

**Quem pode ser responsável:** conta com login e maior de idade pelo ano de nascimento (≥ 18 no ano corrente). Pode ela mesma estar ligada a um responsável (ex.: filho de 18 ainda ligado aos pais cadastra o irmão). O vínculo não é transitivo: cada responsável só vê e age pelos dependentes diretos. *(Usuário: adulto também cadastra outro adulto; regra "não ser dependente" retirada.)*

**Dependente de qualquer idade** (avô sem celular, amigo, filho maior). O consentimento muda com a idade:

- menor: "Sou o responsável legal por este jogador e autorizo o uso dos dados acima" (LGPD art. 14);
- adulto: "Esta pessoa autorizou que eu cadastre e use os dados dela para os torneios."

**Cadastro do dependente** (tela "Meus jogadores" na conta do responsável): nome, sobrenome, ano de nascimento, Player ID (opcional, mesma trava "primeiro a cadastrar"; o ADM desfaz vínculo errado), checkbox de consentimento conforme a idade (obrigatório), autorização de imagem (opcional), foto (opcional). Limite de **6 dependentes** por responsável *(chamada minha)*.

**Ator.** Reporte/inscrição por dependente grava `{ role: 'player', accountId: <dependente>, playerId, onBehalfOf: <responsável> }`. `onBehalfOf` é opcional no tipo `Actor` de jogador; auditoria passa a mostrar "por Fulano (responsável)".

**Regra de acesso (servidor).** `actingAs(principal, accountId?)`: sem `accountId` = a própria conta; com `accountId`, só se `dependente.guardianId === principal.account.id`; senão `forbidden`. Toda rota de jogador que aceitar dependente passa por aí.

**Inscrição pelo QR.** Ao escanear, o responsável escolhe quem entra (checkboxes: eu, João, Maria; só quem tem Player ID). `POST /join/{code}` aceita `accountIds: string[]` (vazio/ausente = só eu). Cada um vira uma `Registration` própria (`accountId` do dependente).

**Meu evento / rodada.** Novas formas, lista em vez de um só:

- `GET /me/event` devolve `players: [{ accountId, name, photo, registration, placement }]` (o próprio responsável primeiro, se inscrito).
- `GET /round/me` devolve `seats: [{ accountId, name, photo, seat }]` com o mesmo `round` comum.
- `POST /round/report` aceita `accountId` opcional.

**Tela.** Cartões empilhados, um por jogador inscrito, cabeçalho com **foto + nome grande** do jogador. Confirmação: "Confirmar resultado de **JOÃO**, mesa 12: Ganhei?". Quem não está pareado na rodada mostra a linha curta de bye/fora.

**Juiz.** Quem julga o evento não reporta nem por dependentes (mesma regra de hoje, conflito de interesse). *(Chamada minha.)*

**ADM.** Lista de jogadores mostra "dependente de Fulano"; o ADM edita e desfaz vínculo de Player ID igual às outras contas. Reportar pelo jogador no painel continua igual.

**LGPD.** O consentimento é do responsável e fica registrado no evento `dependent_created`. Exclusão: o responsável remove o dependente (apaga perfil e foto; inscrições seguem o TTL). Página de privacidade ganha um parágrafo sobre dependentes. `spec-tom.md`: atualizar decisão nº 5, a linha de LGPD ("dois e-mails") e "Conta e Player ID".

### 3. Ligar adolescente que já tem conta

- Na conta de quem quer ser ligado (qualquer idade, sem `guardianId`; o caso típico é o adolescente): "Ligar responsável" gera código de 6 dígitos, válido 10 min, um ativo por vez (gerar outro invalida o anterior). Guardado com TTL no DynamoDB, mesma ideia dos convites de juiz.
- O responsável digita o código em "Meus jogadores" → `guardian_linked`. Até 5 tentativas erradas por responsável a cada 10 min *(chamada minha)*.
- O adolescente continua com login e sessão próprios e reporta sozinho. O responsável vê o cartão dele e também reporta. **Vale o primeiro reporte**; o segundo vê "Resultado já enviado por Fulano" (regra atual: corrige com o juiz).
- Desligar: o responsável ou o ADM. O adolescente não desliga sozinho *(chamada minha: menor)*. Ao fazer 18 anos o vínculo continua até alguém desligar; o adulto pode desligar a partir daí *(chamada minha)*.

### 4. Perfil sem login vira conta própria

- **Dependente com e-mail informado + entra pelo Google com esse e-mail:** reaproveita a ligação por e-mail que já existe (`linkingNewLogin`): o Google prova o e-mail e o login cai na conta do dependente. Nenhum código.
- **Demais casos** (sem e-mail, ou entra por e-mail e senha, que não prova o e-mail): o responsável gera no cartão do dependente um código de 6 dígitos (10 min), "Entregar conta". O filho entra no celular dele e, antes de cadastrar, toca "Tenho um código do meu responsável". O login (e o e-mail, se a conta não tinha) passa a ser do dependente (`login_linked`).
- Em ambos, o dependente mantém Player ID, foto, histórico e o `guardianId`. E-mail que já é de outra conta: recusa ("Esse e-mail já tem conta; use outro ou peça ao ADM").

## Fica a cargo de quem constrói

- Forma exata dos DTOs em `@tom/contracts` e se `GET /round/me` muda de formato ou vira rota nova (manter compatível com a TV e o painel).
- Como o repositório Dynamo trata `email: null` na trava de unicidade (não criar trava).
- Índice para "dependentes de X" (poucas contas por loja: `all()` filtrado é aceitável, como já é na busca).
- Textos finais das telas.

## Riscos

- `myRound`/`opponentOf` assumem um ator; virar lista mexe na tela mais usada no evento. Testar com 1, 2 e 3 jogadores.
- Mudança de `email` para opcional toca muitos lugares do `account-service`; tipar bem para o compilador achar todos.
