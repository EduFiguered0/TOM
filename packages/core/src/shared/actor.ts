import type { PlayerId } from './player-id.js';

/** Quem executa a ação; vai gravado em cada evento. `onBehalfOf`: conta do responsável que agiu pelo jogador. */
export type Actor =
  | { role: 'player'; accountId: string; playerId: PlayerId; onBehalfOf?: string }
  | { role: 'judge' | 'admin'; accountId: string }
  | { role: 'system'; source: string };

export type Role = Actor['role'];
