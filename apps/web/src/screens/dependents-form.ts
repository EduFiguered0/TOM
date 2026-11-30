import type { CreateDependentRequest } from '@tom/contracts';
import { isMinor, toRegisterRequest, type RegisterForm } from '../flow.js';

/** Mesmo limite do servidor. */
export const MAX_DEPENDENTS = 6;

export const canAddDependent = (count: number): boolean => count < MAX_DEPENDENTS;

/** Menor: responsável legal (LGPD art. 14). Adulto: a própria pessoa autorizou. */
export const consentText = (birthYear: number, now = new Date()): string =>
  isMinor(birthYear, now)
    ? 'Sou o responsável legal por este jogador e autorizo o uso dos dados acima.'
    : 'Esta pessoa autorizou que eu cadastre e use os dados dela para os torneios.';

export interface DependentForm extends RegisterForm {
  email: string;
}

export const toCreateDependentRequest = (form: DependentForm): CreateDependentRequest => ({
  ...toRegisterRequest(form),
  email: form.email.trim() || null,
});
