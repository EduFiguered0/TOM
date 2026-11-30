import type { Actor } from '../shared/actor.js';
import { CommandRejected } from '../shared/command-rejected.js';
import { ConcurrencyError } from '../shared/concurrency-error.js';
import { InvalidPlayerIdError, toPlayerId } from '../shared/player-id.js';
import type { Clock, IdGenerator } from '../shared/ports.js';
import {
  fullName,
  InvalidProfileError,
  normalizeEmail,
  validName,
  validProfile,
  type Account,
  type IdentityEventData,
  type PlayerField,
  type Profile,
} from './account.js';
import { AccountConflictError, PlayerIdTakenError, type AccountRecord, type AccountRepository } from './account-repository.js';

/** O que o token validado (Cognito) diz sobre quem chama. */
export interface Identity {
  /** `sub` do Cognito: um por forma de login (e-mail e senha, Google). */
  login: string;
  /** De onde veio o login; só o Google prova o e-mail. */
  provider: 'password' | 'google';
  /** `origin_jti`: identifica o login neste dispositivo e sobrevive às renovações do token. */
  session: string;
  /** `cognito:groups`. */
  groups: readonly string[];
}

export interface Principal {
  account: Account;
  /** null para jogador sem Player ID: entra, mas ainda não pode agir. */
  actor: Actor | null;
  /** Agindo por um dependente: o responsável logado (quem de fato está no celular). */
  guardian?: Account;
}

/** Cadastro de jogador pelo responsável; o e-mail é opcional. */
export interface DependentInput {
  profile: Profile;
  playerId: string | null;
  email: string | null;
}

const MAX_DEPENDENTS = 6;
const ADULT_AGE = 18;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface AccountServiceDeps {
  accounts: AccountRepository;
  clock: Clock;
  ids: IdGenerator;
}

const MAX_ATTEMPTS = 3;
const SEARCH_LIMIT = 20;
const PLAYERS_LIMIT = 200;

/** Sem acento e em minúsculas, para comparar nomes. */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const byName = (accounts: Account[]) => accounts.sort((a, b) => fullName(a.profile).localeCompare(fullName(b.profile), 'pt-BR'));

const actorFor = (account: Account, groups: readonly string[]): Actor | null => {
  if (groups.includes('admin')) return { role: 'admin', accountId: account.id };
  return account.playerId ? { role: 'player', accountId: account.id, playerId: account.playerId } : null;
};

function requireAdmin(actor: Actor | null): asserts actor is Actor {
  if (actor?.role !== 'admin') throw new CommandRejected('forbidden', 'Só o ADM pode executar esta ação');
}

/** Quem age em nome da própria conta antes de ter papel (cadastro, sessão). */
const self = (id: Identity): Actor => ({ role: 'system', source: `login:${id.login}` });

const notFound = () => new CommandRejected('account_not_found', 'Conta não cadastrada');

/** Erros de validação do domínio viram recusa do comando. */
const validated = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof InvalidProfileError || e instanceof InvalidPlayerIdError) throw new CommandRejected('invalid_input', e.message);
    throw e;
  }
};

export class AccountService {
  constructor(private readonly deps: AccountServiceDeps) {}

  /**
   * Cadastro após o primeiro login; o Player ID informado já vale (o primeiro a cadastrar fica com ele).
   * O e-mail vem do Cognito, nunca do corpo da requisição.
   */
  async register(identity: Identity, email: string, input: { profile: Profile; playerId: string | null }): Promise<Account> {
    const now = this.deps.clock.now();
    const normalized = normalizeEmail(email);
    if ((await this.deps.accounts.findByLogin(identity.login)) || (await this.deps.accounts.findByEmail(normalized))) {
      throw accountExists();
    }
    const profile = validated(() => validProfile(input.profile, now));
    const playerId = input.playerId ? validated(() => toPlayerId(input.playerId ?? '')) : null;
    const account: Account = {
      id: this.deps.ids.next(),
      email: normalized,
      logins: [identity.login],
      emailProven: identity.provider === 'google',
      profile,
      nameReviewed: true,
      playerId,
      activeSession: identity.session,
      createdAt: now,
    };
    const events: IdentityEventData[] = [
      { type: 'account_registered', login: identity.login },
      ...(playerId ? [{ type: 'player_id_claimed' as const, playerId }] : []),
      { type: 'session_activated', session: identity.session, replaced: null },
    ];
    try {
      await this.deps.accounts.save(account, events.map((e) => this.event(account.id, self(identity), e)), 0);
    } catch (e) {
      if (e instanceof AccountConflictError) throw accountExists();
      if (e instanceof PlayerIdTakenError) throw takenRejection();
      throw e;
    }
    return account;
  }

  /**
   * Primeiro acesso pelo Google de quem já tinha conta: liga o login à conta do mesmo e-mail.
   * Sem conta com esse e-mail, recusa como não cadastrada. Login por senha não prova o e-mail, então nunca liga.
   * Conta criada com senha (e-mail não provado): o Google prova o dono, e os logins de senha caem — quem
   * cadastrou o e-mail de outra pessoa perde o acesso.
   */
  async linkLogin(identity: Identity, email: string): Promise<Account> {
    const record = await this.deps.accounts.findByEmail(normalizeEmail(email));
    if (!record) throw notFound();
    if (record.account.logins.includes(identity.login)) return record.account;
    if (identity.provider === 'password') throw googleAccountExists();
    return this.execute(record.account.id, (account) => {
      if (account.logins.includes(identity.login)) return null;
      if (account.emailProven === false) {
        return {
          actor: self(identity),
          account: { ...account, logins: [identity.login], emailProven: true },
          data: { type: 'login_linked', login: identity.login, dropped: account.logins },
        };
      }
      return {
        actor: self(identity),
        account: { ...account, logins: [...account.logins, identity.login] },
        data: { type: 'login_linked', login: identity.login },
      };
    });
  }

  /**
   * Torna este dispositivo o ativo. No primeiro acesso ativa direto; com outro dispositivo ativo,
   * só troca com `replace` (o jogador confirmou na tela) e o anterior fica revogado.
   */
  async activateSession(identity: Identity, replace: boolean): Promise<Account> {
    const { account } = await this.resolve(identity);
    return this.execute(account.id, (current) => {
      if (current.activeSession === identity.session) return null;
      if (current.activeSession && !replace) {
        throw new CommandRejected('session_conflict', 'Outro dispositivo está ativo; confirme para desconectá-lo');
      }
      return {
        actor: self(identity),
        account: { ...current, activeSession: identity.session },
        data: { type: 'session_activated', session: identity.session, replaced: current.activeSession },
      };
    });
  }

  /** Valida a sessão do token a cada chamada da API e resolve o papel. */
  async authenticate(identity: Identity): Promise<Principal> {
    const { account } = await this.resolve(identity);
    if (account.activeSession !== identity.session) {
      throw new CommandRejected('session_inactive', 'Este dispositivo foi desconectado; entre de novo para usá-lo');
    }
    return { account, actor: actorFor(account, identity.groups) };
  }

  /** Conta antiga confere o nome separado automaticamente (ou corrige nome e sobrenome), uma vez só. */
  async confirmName(identity: Identity, input: { firstName: string; lastName: string }): Promise<Account> {
    const name = validated(() => validName(input));
    const { account } = await this.resolve(identity);
    return this.execute(account.id, (current) => {
      if (current.nameReviewed) throw new CommandRejected('name_reviewed', 'Seu nome já foi conferido. Para corrigir, procure o ADM.');
      return {
        actor: self(identity),
        account: { ...current, profile: { ...current.profile, ...name }, nameReviewed: true },
        data: { type: 'name_confirmed' },
      };
    });
  }

  /** Conta pelo id (dono de uma foto); null se não existe. */
  async byId(accountId: string): Promise<Account | null> {
    return (await this.deps.accounts.get(accountId))?.account ?? null;
  }

  /** Id da conta de quem está logado. */
  async resolveId(identity: Identity): Promise<string> {
    return (await this.resolve(identity)).account.id;
  }

  /** A própria pessoa põe, troca ou tira a foto (a imagem já foi gravada pelo PhotoService). */
  async setPhoto(identity: Identity, photoId: string | null): Promise<Account> {
    const { account } = await this.resolve(identity);
    return this.execute(account.id, (current) => (
      (current.photoId ?? null) === photoId ? null : { actor: self(identity), account: { ...current, photoId }, data: { type: 'photo_set', photoId } }
    ));
  }

  /** O ADM tira uma foto inadequada. */
  async clearPhoto(actor: Actor | null, accountId: string): Promise<Account> {
    requireAdmin(actor);
    return this.execute(accountId, (current) => (
      current.photoId ? { actor, account: { ...current, photoId: null }, data: { type: 'photo_set', photoId: null } } : null
    ));
  }

  /** Menor: o responsável autoriza (ou não) mostrar a foto nas mesas. */
  async setImageConsent(identity: Identity, consent: boolean): Promise<Account> {
    const { account } = await this.resolve(identity);
    return this.execute(account.id, (current) => (
      (current.imageConsent ?? false) === consent
        ? null
        : { actor: self(identity), account: { ...current, imageConsent: consent }, data: { type: 'image_consent_set', consent } }
    ));
  }

  /** Conta sem Player ID informa depois. Para trocar um Player ID já cadastrado, só pelo ADM. */
  async claimPlayerId(identity: Identity, playerId: string): Promise<Account> {
    const value = validated(() => toPlayerId(playerId));
    const { account } = await this.resolve(identity);
    return this.execute(account.id, (current) => {
      if (current.playerId) {
        throw new CommandRejected('player_id_set', 'Seu Player ID já está cadastrado. Para trocar, procure o ADM.');
      }
      return {
        actor: self(identity),
        account: { ...current, playerId: value },
        data: { type: 'player_id_claimed', playerId: value },
      };
    });
  }

  /** O ADM procura quem cadastrou um Player ID antes de desfazer o vínculo. */
  async findByPlayerId(actor: Actor | null, playerId: string): Promise<Account> {
    requireAdmin(actor);
    return (await this.holderOf(playerId)).account;
  }

  /** Vínculo errado: o ADM tira o Player ID da conta, e o dono verdadeiro pode cadastrá-lo. */
  async unlinkPlayerId(actor: Actor | null, playerId: string): Promise<Account> {
    requireAdmin(actor);
    const value = validated(() => toPlayerId(playerId));
    const { account } = await this.holderOf(value);
    return this.execute(account.id, (current) => {
      if (current.playerId !== value) return null;
      return { actor, account: { ...current, playerId: null }, data: { type: 'player_id_unlinked', playerId: value } };
    });
  }

  /**
   * O ADM corrige os dados do jogador, com as validações do cadastro. Player ID vazio desfaz o vínculo;
   * de outra conta, recusa sem dizer de quem é. O jogador é avisado dos campos alterados.
   */
  async editPlayer(actor: Actor | null, accountId: string, input: PlayerEdit): Promise<Account> {
    requireAdmin(actor);
    const now = this.deps.clock.now();
    const playerId = input.playerId?.trim() ? validated(() => toPlayerId(input.playerId ?? '')) : null;
    try {
      return await this.execute(accountId, (current) => {
        const { firstName, lastName, birthYear } = input;
        const phone = input.phone === undefined ? current.profile.phone : input.phone;
        const profile = validated(() => validProfile({ ...current.profile, firstName, lastName, birthYear, phone }, now));
        const fields = PLAYER_FIELDS.filter((f) => (f === 'playerId' ? current.playerId !== playerId : current.profile[f] !== profile[f]));
        if (!fields.length) return null;
        const adminChanges = [...new Set([...(current.adminChanges ?? []), ...fields])];
        return { actor, account: { ...current, profile, playerId, nameReviewed: true, adminChanges }, data: { type: 'player_edited', fields } };
      });
    } catch (e) {
      if (e instanceof CommandRejected && e.code === 'player_id_taken') {
        throw new CommandRejected('player_id_taken', 'Este Player ID já está cadastrado em outra conta.');
      }
      throw e;
    }
  }

  /** O jogador deu OK no aviso das correções do ADM. */
  async dismissAdminChanges(identity: Identity): Promise<Account> {
    const { account } = await this.resolve(identity);
    return this.execute(account.id, (current) => (
      current.adminChanges?.length ? { actor: self(identity), account: { ...current, adminChanges: null }, data: { type: 'admin_changes_seen' } } : null
    ));
  }

  /** Equipe: o ADM marca ou desmarca o juiz. O juiz é uma conta de jogador, então precisa de Player ID. */
  async setJudge(actor: Actor | null, accountId: string, judge: boolean): Promise<Account> {
    requireAdmin(actor);
    return this.execute(accountId, (account) => {
      if ((account.judge ?? false) === judge) return null;
      if (judge && !account.playerId) throw new CommandRejected('invalid_input', 'O juiz precisa ter Player ID cadastrado');
      return { actor, account: { ...account, judge }, data: { type: 'judge_set', judge } };
    });
  }

  /** Convite de juiz aceito: a conta entra na equipe (o ator é o próprio convite). */
  async grantJudge(accountId: string, source: string): Promise<Account> {
    const actor: Actor = { role: 'system', source };
    return this.execute(accountId, (account) => {
      if (account.judge === true) return null;
      if (!account.playerId) throw new CommandRejected('invalid_input', 'O juiz precisa ter Player ID cadastrado');
      return { actor, account: { ...account, judge: true }, data: { type: 'judge_set', judge: true } };
    });
  }

  /** Busca da Equipe: só dígitos = Player ID exato; senão parte do nome, sem acento nem maiúsculas. */
  async search(actor: Actor | null, query: string): Promise<Account[]> {
    requireAdmin(actor);
    const text = query.trim();
    if (text.length < 2) throw new CommandRejected('invalid_input', 'Digite pelo menos 2 caracteres');
    const wanted = fold(text);
    const match = /^\d+$/.test(text) ? (a: Account) => a.playerId === text : (a: Account) => fold(fullName(a.profile)).includes(wanted);
    return byName((await this.deps.accounts.all()).filter(match)).slice(0, SEARCH_LIMIT);
  }

  /**
   * Guia Jogadores: todos em ordem alfabética, ou a busca sobre os dados completos (a API mascara a resposta).
   * Só dígitos = Player ID que começa com o texto; senão parte do nome completo ou do e-mail.
   */
  async players(actor: Actor | null, query: string): Promise<Account[]> {
    requireAdmin(actor);
    const text = query.trim();
    const wanted = fold(text);
    const match = !text
      ? () => true
      : /^\d+$/.test(text)
        ? (a: Account) => a.playerId?.startsWith(text) === true
        : (a: Account) => fold(fullName(a.profile)).includes(wanted) || a.email?.includes(text.toLowerCase());
    return byName((await this.deps.accounts.all()).filter(match)).slice(0, PLAYERS_LIMIT);
  }

  /** Juízes da equipe, para o ADM escalar no evento. */
  async listJudges(actor: Actor | null): Promise<Account[]> {
    requireAdmin(actor);
    return byName((await this.deps.accounts.all()).filter((a) => a.judge === true));
  }

  /**
   * Responsável maior de idade cadastra um jogador na conta dele (sem login; e-mail opcional). O consentimento é
   * obrigatório em qualquer idade: menor = responsável legal; adulto = a pessoa autorizou.
   */
  async createDependent(identity: Identity, input: DependentInput): Promise<Account> {
    const now = this.deps.clock.now();
    const { account: guardian } = await this.resolve(identity);
    if (now.getUTCFullYear() - guardian.profile.birthYear < ADULT_AGE) {
      throw new CommandRejected('forbidden', 'Só maiores de idade cadastram jogadores');
    }
    if (!input.profile.guardianConsent) throw new CommandRejected('invalid_input', 'Confirme a autorização para cadastrar este jogador');
    const profile = validated(() => validProfile(input.profile, now));
    const playerId = input.playerId?.trim() ? validated(() => toPlayerId(input.playerId ?? '')) : null;
    const email = input.email?.trim() ? normalizeEmail(input.email) : null;
    if (email !== null && !EMAIL.test(email)) throw new CommandRejected('invalid_input', 'E-mail inválido');
    if ((await this.dependentsOfId(guardian.id)).length >= MAX_DEPENDENTS) {
      throw new CommandRejected('invalid_input', `Limite de ${String(MAX_DEPENDENTS)} jogadores`);
    }
    if (email !== null && (await this.deps.accounts.findByEmail(email))) throw dependentEmailTaken();
    const account: Account = {
      id: this.deps.ids.next(),
      email,
      guardianId: guardian.id,
      logins: [],
      profile,
      nameReviewed: true,
      playerId,
      activeSession: null,
      createdAt: now,
    };
    const events: IdentityEventData[] = [
      { type: 'dependent_created', guardianId: guardian.id },
      ...(playerId ? [{ type: 'player_id_claimed' as const, playerId }] : []),
    ];
    try {
      await this.deps.accounts.save(account, events.map((e) => this.event(account.id, self(identity), e)), 0);
    } catch (e) {
      if (e instanceof AccountConflictError) throw dependentEmailTaken();
      if (e instanceof PlayerIdTakenError) throw takenRejection();
      throw e;
    }
    return account;
  }

  /** Jogadores da conta do responsável logado, em ordem alfabética. */
  async dependentsOf(identity: Identity): Promise<Account[]> {
    return this.dependentsOfAccount((await this.resolve(identity)).account);
  }

  /** Jogadores de uma conta, em ordem alfabética. Menor não tem dependentes: nem consulta. */
  async dependentsOfAccount(account: Account): Promise<Account[]> {
    if (this.deps.clock.now().getUTCFullYear() - account.profile.birthYear < ADULT_AGE) return [];
    return byName(await this.dependentsOfId(account.id));
  }

  /**
   * O responsável age por um dependente direto (o vínculo não passa adiante). Recusa sem dizer se a conta existe.
   * O ator grava quem estava no celular (`onBehalfOf`).
   */
  async actingAs(principal: Principal, accountId: string): Promise<Principal> {
    const guardian = principal.account;
    const record = await this.deps.accounts.get(accountId);
    if (!record || record.account.guardianId !== guardian.id) throw notYours();
    const { account } = record;
    const actor: Actor | null = account.playerId
      ? { role: 'player', accountId: account.id, playerId: account.playerId, onBehalfOf: guardian.id }
      : null;
    return { account, actor, guardian };
  }

  /** O responsável remove um jogador sem login da conta dele: perfil, travas e Player ID saem; a auditoria expira no TTL. */
  async removeDependent(identity: Identity, accountId: string): Promise<void> {
    const { guardian, record } = await this.ownDependent(identity, accountId);
    if (record.account.logins.length > 0) {
      throw new CommandRejected('invalid_input', 'Este jogador tem conta própria: desfaça o vínculo em vez de remover');
    }
    try {
      await this.deps.accounts.remove(accountId, [this.event(accountId, self(identity), { type: 'dependent_removed', guardianId: guardian.id })], record.version);
    } catch (e) {
      if (e instanceof ConcurrencyError) throw new CommandRejected('concurrency', 'Muitas alterações simultâneas; tente de novo');
      throw e;
    }
  }

  /** Jogador da conta do responsável logado; recusa sem dizer se a conta existe. */
  async dependentOf(identity: Identity, accountId: string): Promise<Account> {
    return (await this.ownDependent(identity, accountId)).record.account;
  }

  /** O responsável põe, troca ou tira a foto do jogador (a imagem já foi gravada pelo PhotoService). */
  async setDependentPhoto(identity: Identity, accountId: string, photoId: string | null): Promise<Account> {
    await this.ownDependent(identity, accountId);
    return this.execute(accountId, (current) => (
      (current.photoId ?? null) === photoId ? null : { actor: self(identity), account: { ...current, photoId }, data: { type: 'photo_set', photoId } }
    ));
  }

  /** Jogador cadastrado sem Player ID: o responsável informa depois. Para trocar, só o ADM. */
  async claimDependentPlayerId(identity: Identity, accountId: string, playerId: string): Promise<Account> {
    const value = validated(() => toPlayerId(playerId));
    await this.ownDependent(identity, accountId);
    return this.execute(accountId, (current) => {
      if (current.playerId) throw new CommandRejected('player_id_set', 'O Player ID deste jogador já está cadastrado. Para trocar, procure o ADM.');
      return { actor: self(identity), account: { ...current, playerId: value }, data: { type: 'player_id_claimed', playerId: value } };
    });
  }

  /** Menor: o responsável autoriza (ou não) mostrar a foto do jogador nas mesas. */
  async setDependentImageConsent(identity: Identity, accountId: string, consent: boolean): Promise<Account> {
    await this.ownDependent(identity, accountId);
    return this.execute(accountId, (current) => (
      (current.imageConsent ?? false) === consent
        ? null
        : { actor: self(identity), account: { ...current, imageConsent: consent }, data: { type: 'image_consent_set', consent } }
    ));
  }

  private async ownDependent(identity: Identity, accountId: string): Promise<{ guardian: Account; record: AccountRecord }> {
    const { account: guardian } = await this.resolve(identity);
    const record = await this.deps.accounts.get(accountId);
    if (!record || record.account.guardianId !== guardian.id) throw notYours();
    return { guardian, record };
  }

  private async dependentsOfId(guardianId: string): Promise<Account[]> {
    return (await this.deps.accounts.all()).filter((a) => a.guardianId === guardianId);
  }

  private async holderOf(playerId: string): Promise<AccountRecord> {
    const record = await this.deps.accounts.findByPlayerId(validated(() => toPlayerId(playerId)));
    if (!record) throw new CommandRejected('account_not_found', 'Nenhuma conta com esse Player ID');
    return record;
  }

  private async resolve(identity: Identity): Promise<AccountRecord> {
    const record = await this.deps.accounts.findByLogin(identity.login);
    if (!record) throw notFound();
    return record;
  }

  private event(accountId: string, actor: Actor, data: IdentityEventData) {
    return { ...data, id: this.deps.ids.next(), accountId, at: this.deps.clock.now(), actor };
  }

  /** Lê, decide e grava; repete se outra gravação passou na frente. `null` = nada a mudar. */
  private async execute(
    accountId: string,
    decide: (account: Account) => Promise<Change | null> | Change | null,
  ): Promise<Account> {
    for (let attempt = 1; ; attempt++) {
      const record = await this.deps.accounts.get(accountId);
      if (!record) throw notFound();
      const change = await decide(record.account);
      if (!change) return record.account;
      try {
        await this.deps.accounts.save(change.account, [this.event(accountId, change.actor, change.data)], record.version);
        return change.account;
      } catch (e) {
        if (e instanceof PlayerIdTakenError) throw takenRejection();
        if (e instanceof AccountConflictError) throw accountExists();
        if (!(e instanceof ConcurrencyError)) throw e;
        if (attempt >= MAX_ATTEMPTS) throw new CommandRejected('concurrency', 'Muitas alterações simultâneas; tente de novo');
      }
    }
  }
}

/** O que o ADM corrige; o e-mail fica de fora (é o login). */
export interface PlayerEdit {
  firstName: string;
  lastName: string;
  birthYear: number;
  /** Ausente mantém o atual: o ADM só vê o telefone mascarado. */
  phone?: string | null;
  /** Vazio ou null desfaz o vínculo. */
  playerId: string | null;
}

const PLAYER_FIELDS: readonly PlayerField[] = ['firstName', 'lastName', 'birthYear', 'phone', 'playerId'];

interface Change {
  actor: Actor;
  account: Account;
  data: IdentityEventData;
}

const accountExists = () => new CommandRejected('account_exists', 'Esse e-mail já tem conta. Entre com a sua senha ou pelo Google.');

/** Senha num e-mail de conta existente: os logins de senha usam o e-mail como nome, então a conta é do Google. */
const googleAccountExists = () => new CommandRejected('account_exists', 'Esse e-mail já tem conta pelo Google. Entre com o Google.');

const dependentEmailTaken = () => new CommandRejected('account_exists', 'Esse e-mail já tem conta; use Ligar responsável');

const notYours = () => new CommandRejected('forbidden', 'Este jogador não está na sua conta');

const takenRejection = () => new CommandRejected('player_id_taken', 'Esse Player ID já está em uso, procure o ADM');
