import type { ActiveEventResponse, MeResponse, MyEventResponse, MyRoundResponse } from '@tom/contracts';
import { describe, expect, it } from 'vitest';
import { register, setupRound, withEvent } from './support.js';

const kid = { firstName: 'João', lastName: 'Souza', birthYear: 2016, phone: null, guardianConsent: true };

type Call = Awaited<ReturnType<typeof withEvent>>['call'];

const addDependent = async (call: Call, token: string, playerId: string | null = null, email: string | null = null) => {
  const response = await call('POST', '/dependents', token, { profile: kid, playerId, email });
  const me = response.body as MeResponse;
  return { response, id: me.dependents.at(-1)?.id ?? '' };
};

const eventCode = async (call: Call) => ((await call('GET', '/events/active', 'adm:a1:admin')).body as ActiveEventResponse).event?.code ?? '';

describe('responsável e dependentes na API', () => {
  it('cadastra dependente e o vê em GET /me', async () => {
    const { call } = await withEvent();
    await register(call, 'pai:c1');
    const { response, id } = await addDependent(call, 'pai:c1', '200001');
    expect(response.status).toBe(201);
    expect((await call('GET', '/me', 'pai:c1')).body).toMatchObject({
      dependents: [{ id, playerId: '200001', email: null, photo: null, imageConsent: false, profile: { firstName: 'João', birthYear: 2016 } }],
    });
  });

  it('dependente de outro responsável: 403 em todas as rotas', async () => {
    const { call } = await withEvent();
    await register(call, 'pai:c1');
    await register(call, 'mae:c2');
    const { id } = await addDependent(call, 'mae:c2', '200001');
    const code = await eventCode(call);
    const routes: [string, string, unknown][] = [
      ['POST', `/dependents/${id}/join/${code}`, undefined],
      ['GET', `/dependents/${id}/event`, undefined],
      ['POST', `/dependents/${id}/event/rejoin`, undefined],
      ['GET', `/dependents/${id}/round`, undefined],
      ['POST', `/dependents/${id}/round/report`, { report: { kind: 'intentional_draw' } }],
      ['POST', `/dependents/${id}/photo`, { photo: null }],
      ['POST', `/dependents/${id}/image-consent`, { consent: true }],
      ['POST', `/dependents/${id}/remove`, undefined],
    ];
    for (const [method, path, body] of routes) {
      expect((await call(method, path, 'pai:c1', body)).status, `${method} ${path}`).toBe(403);
    }
  });

  it('responsável inscreve o dependente pelo QR e vê o evento dele', async () => {
    const { call } = await withEvent();
    await register(call, 'pai:c1');
    const { id } = await addDependent(call, 'pai:c1', '200001');
    const code = await eventCode(call);
    expect((await call('POST', `/dependents/${id}/join/${code}`, 'pai:c1')).body).toMatchObject({ registration: { playerId: '200001' } });
    expect(((await call('GET', `/dependents/${id}/event`, 'pai:c1')).body as MyEventResponse).registration).toMatchObject({ playerId: '200001' });
    expect(((await call('GET', '/me/event', 'pai:c1')).body as MyEventResponse).registration).toBeNull();
  });

  it('pai x filho na mesma mesa: cada um reporta o seu lado e a mesa fica verde', async () => {
    const ctx = await setupRound();
    // p1 (100001) é o pai; o filho fica com o 100002, o oponente dele na mesa 1. O p2 original sai.
    await ctx.call('POST', '/player-ids/100002/unlink', 'adm:a1:admin');
    const { id } = await addDependent(ctx.call, 'p1:c1', '100002');
    await ctx.start();
    const son = await ctx.call('GET', `/dependents/${id}/round`, 'p1:c1');
    expect((son.body as MyRoundResponse).round?.seat).toMatchObject({ kind: 'table', table: 1 });
    await ctx.report('p1:c1', { kind: 'score', own: 2, opponent: 1 });
    const after = await ctx.call('POST', `/dependents/${id}/round/report`, 'p1:c1', { report: { kind: 'score', own: 1, opponent: 2 } });
    expect((after.body as MyRoundResponse).round?.seat).toMatchObject({ color: 'green' });
  });

  it('responsável juiz escalado não reporta pelo dependente', async () => {
    const ctx = await setupRound();
    await ctx.call('POST', '/player-ids/100002/unlink', 'adm:a1:admin');
    await register(ctx.call, 'pai:c9', '100088');
    const { id } = await addDependent(ctx.call, 'pai:c9', '100002');
    const pai = (await ctx.call('GET', '/me', 'pai:c9')).body as { id: string };
    await ctx.call('POST', `/staff/accounts/${pai.id}/judge`, 'adm:a1:admin', { judge: true });
    await ctx.call('PUT', `/events/${ctx.eventId}/judges`, 'adm:a1:admin', { judges: [pai.id] });
    await ctx.start();
    expect(await ctx.call('POST', `/dependents/${id}/round/report`, 'pai:c9', { report: { kind: 'score', own: 2, opponent: 1 } })).toMatchObject({
      status: 403, body: { message: 'Você é juiz deste evento' },
    });
  });

  it('remover dependente inscrito no evento ativo é recusado; sem inscrição, sai', async () => {
    const { call } = await withEvent();
    await register(call, 'pai:c1');
    const { id } = await addDependent(call, 'pai:c1', '200001');
    const other = await addDependent(call, 'pai:c1', '200002');
    await call('POST', `/dependents/${id}/join/${await eventCode(call)}`, 'pai:c1');
    expect(await call('POST', `/dependents/${id}/remove`, 'pai:c1')).toMatchObject({
      status: 409, body: { error: 'event_state', message: 'Remova depois do evento ou peça ao ADM' },
    });
    const removed = await call('POST', `/dependents/${other.id}/remove`, 'pai:c1');
    expect((removed.body as MeResponse).dependents.map((d) => d.id)).toEqual([id]);
  });

  it('foto e autorização de imagem do dependente', async () => {
    const { call } = await withEvent();
    await register(call, 'pai:c1');
    const { id } = await addDependent(call, 'pai:c1');
    const consent = await call('POST', `/dependents/${id}/image-consent`, 'pai:c1', { consent: true });
    expect((consent.body as MeResponse).dependents[0]).toMatchObject({ id, imageConsent: true });
    const photo = await call('POST', `/dependents/${id}/photo`, 'pai:c1', { photo: 'data:image/webp;base64,AAAA' });
    expect((photo.body as MeResponse).dependents[0]?.photo).toEqual(expect.any(String));
    expect((await call('GET', '/me', 'pai:c1')).body).toMatchObject({ photo: null });
  });

  it('responsável vê a foto do dependente menor mesmo sem autorização de imagem', async () => {
    const { call } = await withEvent();
    await register(call, 'pai:c1');
    const { id } = await addDependent(call, 'pai:c1');
    const photo = 'data:image/webp;base64,AAAA';
    const me = (await call('POST', `/dependents/${id}/photo`, 'pai:c1', { photo })).body as MeResponse;
    const key = me.dependents[0]?.photo ?? '';
    expect((await call('GET', `/photos/${key}`, 'pai:c1')).body).toEqual({ photo });
    await register(call, 'outro:c3');
    expect((await call('GET', `/photos/${key}`, 'outro:c3')).body).toEqual({ photo: null });
  });

  it('responsável põe o Player ID depois no dependente cadastrado sem ele', async () => {
    const { call } = await withEvent();
    await register(call, 'pai:c1');
    await register(call, 'mae:c2');
    const { id } = await addDependent(call, 'pai:c1');
    expect((await call('POST', `/dependents/${id}/player-id`, 'mae:c2', { playerId: '200009' })).status).toBe(403);
    const me = (await call('POST', `/dependents/${id}/player-id`, 'pai:c1', { playerId: '200009' })).body as MeResponse;
    expect(me.dependents[0]?.playerId).toBe('200009');
    expect(await call('POST', `/dependents/${id}/player-id`, 'pai:c1', { playerId: '200010' })).toMatchObject({
      status: 409, body: { error: 'player_id_set' },
    });
  });

  it('ADM vê de quem o jogador é dependente (lista e detalhe)', async () => {
    const { call } = await withEvent();
    await register(call, 'pai:c1');
    const { id } = await addDependent(call, 'pai:c1', '200001');
    const rows = (await call('POST', '/players/search', 'adm:a1:admin', { query: '200001' })).body as { id: string; guardian: string | null; email: string | null }[];
    expect(rows).toEqual([expect.objectContaining({ id, guardian: 'Ana', email: null })]);
    expect((await call('GET', `/players/${id}`, 'adm:a1:admin')).body).toMatchObject({ guardian: 'Ana' });
    const own = (await call('POST', '/players/search', 'adm:a1:admin', { query: 'pai@' })).body as { guardian: string | null }[];
    expect(own[0]?.guardian).toBeNull();
  });
});
