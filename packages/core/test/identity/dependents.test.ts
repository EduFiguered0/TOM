import { describe, expect, it } from 'vitest';
import {
  AccountService,
  CommandRejected,
  InMemoryAccountRepository,
  type Identity,
  type Profile,
  type RejectCode,
} from '../../src/index.js';
import { TestClock } from '../tournament/support.js';

const adult: Profile = { firstName: 'Carlos', lastName: 'Lima', birthYear: 1985, phone: null, guardianConsent: false };
const kid: Profile = { firstName: 'João', lastName: 'Lima', birthYear: 2016, phone: null, guardianConsent: true };

const identity = (login = 'pai'): Identity => ({ login, session: `s-${login}`, groups: [], provider: 'google' });

const setup = async () => {
  const accounts = new InMemoryAccountRepository();
  let n = 0;
  const service = new AccountService({ accounts, clock: new TestClock(), ids: { next: () => `i${String(++n)}` } });
  const guardian = await service.register(identity(), 'pai@example.com', { profile: adult, playerId: null });
  const principal = await service.authenticate(identity());
  return { accounts, service, guardian, principal };
};

const rejects = async (promise: Promise<unknown>, code: RejectCode, message?: string) => {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(CommandRejected);
  expect((error as CommandRejected).code).toBe(code);
  if (message) expect((error as CommandRejected).message).toBe(message);
};

describe('dependentes', () => {
  it('adulto cadastra dependente menor com consentimento', async () => {
    const { service, accounts, guardian } = await setup();
    const child = await service.createDependent(identity(), { profile: kid, playerId: '200001', email: null });
    expect(child).toMatchObject({ guardianId: guardian.id, logins: [], email: null, activeSession: null, playerId: '200001' });
    expect(accounts.events.filter((e) => e.accountId === child.id).map((e) => e.type)).toEqual(['dependent_created', 'player_id_claimed']);
    expect(accounts.events.find((e) => e.type === 'dependent_created')?.actor).toEqual({ role: 'system', source: 'login:pai' });
  });

  it('adulto cadastra dependente adulto', async () => {
    const { service } = await setup();
    const grandpa = await service.createDependent(identity(), { profile: { ...adult, firstName: 'Avô', birthYear: 1950, guardianConsent: true }, playerId: null, email: null });
    expect(grandpa.profile.birthYear).toBe(1950);
  });

  it('dependente sem consentimento é recusado (qualquer idade)', async () => {
    const { service } = await setup();
    await rejects(service.createDependent(identity(), { profile: { ...kid, guardianConsent: false }, playerId: null, email: null }), 'invalid_input');
    await rejects(service.createDependent(identity(), { profile: { ...adult, guardianConsent: false }, playerId: null, email: null }), 'invalid_input');
  });

  it('menor não pode ser responsável', async () => {
    const { service } = await setup();
    await service.register(identity('teen'), 'teen@example.com', { profile: { ...kid, birthYear: 2010 }, playerId: null });
    await rejects(service.createDependent(identity('teen'), { profile: kid, playerId: null, email: null }), 'forbidden');
  });

  it('sétimo dependente é recusado', async () => {
    const { service } = await setup();
    for (let i = 0; i < 6; i++) await service.createDependent(identity(), { profile: { ...kid, firstName: `F${String(i)}` }, playerId: null, email: null });
    await rejects(service.createDependent(identity(), { profile: kid, playerId: null, email: null }), 'invalid_input', 'Limite de 6 jogadores');
  });

  it('e-mail já usado é recusado', async () => {
    const { service } = await setup();
    await rejects(
      service.createDependent(identity(), { profile: kid, playerId: null, email: ' PAI@example.com ' }),
      'account_exists', 'Esse e-mail já tem conta; use Ligar responsável',
    );
  });

  it('dependente com e-mail guarda o e-mail normalizado', async () => {
    const { service } = await setup();
    const child = await service.createDependent(identity(), { profile: kid, playerId: null, email: ' Joao@Example.com ' });
    expect(child.email).toBe('joao@example.com');
  });

  it('Player ID em uso é recusado', async () => {
    const { service } = await setup();
    await service.register(identity('outro'), 'outro@example.com', { profile: adult, playerId: '300001' });
    await rejects(service.createDependent(identity(), { profile: kid, playerId: '300001', email: null }), 'player_id_taken');
  });

  it('lista os dependentes do responsável em ordem alfabética', async () => {
    const { service } = await setup();
    await service.createDependent(identity(), { profile: { ...kid, firstName: 'Maria' }, playerId: null, email: null });
    await service.createDependent(identity(), { profile: kid, playerId: null, email: null });
    expect((await service.dependentsOf(identity())).map((a) => a.profile.firstName)).toEqual(['João', 'Maria']);
  });

  it('actingAs de dependente de outro responsável é recusado', async () => {
    const { service } = await setup();
    await service.register(identity('mae'), 'mae@example.com', { profile: adult, playerId: null });
    const other = await service.createDependent(identity('mae'), { profile: kid, playerId: null, email: null });
    await rejects(service.actingAs(await service.authenticate(identity()), other.id), 'forbidden');
    await rejects(service.actingAs(await service.authenticate(identity()), 'nao-existe'), 'forbidden');
  });

  it('actingAs devolve o dependente com ator em nome do responsável', async () => {
    const { service, principal, guardian } = await setup();
    const child = await service.createDependent(identity(), { profile: kid, playerId: '200001', email: null });
    const acting = await service.actingAs(principal, child.id);
    expect(acting.account.id).toBe(child.id);
    expect(acting.actor).toEqual({ role: 'player', accountId: child.id, playerId: '200001', onBehalfOf: guardian.id });
    expect(acting.guardian?.id).toBe(guardian.id);
  });

  it('actingAs de dependente sem Player ID: sem ator', async () => {
    const { service, principal } = await setup();
    const child = await service.createDependent(identity(), { profile: kid, playerId: null, email: null });
    expect((await service.actingAs(principal, child.id)).actor).toBeNull();
  });

  it('remover dependente libera o Player ID e some da lista', async () => {
    const { service, accounts } = await setup();
    const child = await service.createDependent(identity(), { profile: kid, playerId: '200001', email: null });
    await service.removeDependent(identity(), child.id);
    expect(await accounts.findByPlayerId('200001' as never)).toBeNull();
    expect(await service.dependentsOf(identity())).toEqual([]);
  });

  it('não remove dependente de outro responsável', async () => {
    const { service } = await setup();
    await service.register(identity('mae'), 'mae@example.com', { profile: adult, playerId: null });
    const other = await service.createDependent(identity('mae'), { profile: kid, playerId: null, email: null });
    await rejects(service.removeDependent(identity(), other.id), 'forbidden');
  });
});
