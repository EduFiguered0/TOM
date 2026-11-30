import type { MeResponse } from '@tom/contracts';
import { describe, expect, it } from 'vitest';
import { joinChoices, needsJoinChooser, playersOf } from '../src/players.js';

const profile = (firstName: string) => ({ firstName, lastName: 'Lima', birthYear: 2016, phone: null, guardianConsent: true });
const dependent = (id: string, firstName: string, playerId: string | null) => ({ id, email: null, profile: profile(firstName), playerId, photo: null, imageConsent: false });
const me = (playerId: string | null, dependents: MeResponse['dependents'] = []) =>
  ({ playerId, photo: 'f1', profile: { ...profile('Carlos'), birthYear: 1985 }, dependents }) as Pick<MeResponse, 'playerId' | 'photo' | 'profile' | 'dependents'>;

describe('jogadores do celular', () => {
  it('a própria conta primeiro (se joga), depois os dependentes com Player ID', () => {
    expect(playersOf(me('100001', [dependent('d1', 'João', '200001'), dependent('d2', 'Maria', null)]))).toEqual([
      { id: null, name: 'Carlos Lima', photo: 'f1' },
      { id: 'd1', name: 'João Lima', photo: null },
    ]);
    expect(playersOf(me(null, [dependent('d1', 'João', '200001')])).map((p) => p.id)).toEqual(['d1']);
  });

  it('QR: só pergunta "Quem vai jogar?" quando há dependente com Player ID', () => {
    expect(needsJoinChooser(me('100001'))).toBe(false);
    expect(needsJoinChooser(me('100001', [dependent('d1', 'João', null)]))).toBe(false);
    expect(needsJoinChooser(me(null, [dependent('d1', 'João', '200001')]))).toBe(true);
    expect(joinChoices(me('100001', [dependent('d1', 'João', '200001')])).map((p) => p.name)).toEqual(['Carlos Lima', 'João Lima']);
  });
});
