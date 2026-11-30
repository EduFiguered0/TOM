import { displayName, type MeResponse } from '@tom/contracts';

/** Jogador mostrado no celular: a própria conta (`id` null) ou um dependente. */
export interface PlayerOnDevice {
  id: string | null;
  name: string;
  photo: string | null;
}

type Me = Pick<MeResponse, 'playerId' | 'photo' | 'profile' | 'dependents'>;

/** Quem joga por este celular: a própria conta primeiro (se tem Player ID), depois os dependentes com Player ID. */
export const playersOf = (me: Me): PlayerOnDevice[] => [
  ...(me.playerId ? [{ id: null, name: displayName(me.profile), photo: me.photo }] : []),
  ...me.dependents.filter((d) => d.playerId).map((d) => ({ id: d.id, name: displayName(d.profile), photo: d.photo })),
];

/** Quem pode ser inscrito pelo QR (o servidor exige Player ID). */
export const joinChoices = playersOf;

/** Com dependente que pode jogar, o QR pergunta quem vai jogar em vez de inscrever sozinho. */
export const needsJoinChooser = (me: Me): boolean => me.dependents.some((d) => d.playerId);
