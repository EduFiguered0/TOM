import { describe, expect, it } from 'vitest';
import { canAddDependent, consentText, toCreateDependentRequest } from '../src/screens/dependents-form.js';

const now = new Date('2026-11-30T12:00:00Z');

describe('cadastro de jogador pelo responsável', () => {
  it('texto do consentimento muda com a idade', () => {
    expect(consentText(2016, now)).toBe('Sou o responsável legal por este jogador e autorizo o uso dos dados acima.');
    expect(consentText(1950, now)).toBe('Esta pessoa autorizou que eu cadastre e use os dados dela para os torneios.');
    expect(consentText(2008, now)).toBe('Esta pessoa autorizou que eu cadastre e use os dados dela para os torneios.');
  });

  it('até 6 jogadores por conta', () => {
    expect(canAddDependent(5)).toBe(true);
    expect(canAddDependent(6)).toBe(false);
  });

  it('monta o pedido com e-mail opcional', () => {
    const form = { firstName: ' João ', lastName: 'Lima', birthYear: '2016', phone: '', playerId: ' 200001 ', guardianConsent: true, email: '  ' };
    expect(toCreateDependentRequest(form)).toEqual({
      profile: { firstName: 'João', lastName: 'Lima', birthYear: 2016, phone: null, guardianConsent: true },
      playerId: '200001',
      email: null,
    });
    expect(toCreateDependentRequest({ ...form, email: ' joao@example.com ' }).email).toBe('joao@example.com');
  });
});
