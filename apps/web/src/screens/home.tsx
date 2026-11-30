import { Fragment } from 'preact';
import type { MeResponse } from '@tom/contracts';
import type { Api } from '../api.js';
import { card, cardWarn, Feedback, muted, textButton, title } from '../ui.js';
import { isMinor } from '../flow.js';
import { playersOf } from '../players.js';
import { DependentsCard } from './dependents.js';
import { JoinChooser } from './join-chooser.js';
import { MyEventCard } from './my-event.js';
import { NameReviewCard } from './name-review.js';
import { AdminChangesCard } from './player-edit.js';
import { PhotoCard } from './photo-card.js';
import { PlayerIdCard } from './player-id.js';
import { RoundCard } from '../round/round-card.js';

interface Props {
  me: MeResponse;
  api: Api;
  onSignOut: () => void;
  /** A conta mudou (ex.: informou o Player ID). */
  onChanged: (me: MeResponse) => void;
  /** Falha ao inscrever pelo QR (inscrições encerradas, juiz do evento...). */
  joinError: string | null;
  /** Resultado do convite de juiz escaneado. */
  notice?: { ok: boolean; text: string } | null;
  /** Muda quando a inscrição pelo QR terminou: o evento do dia recarrega. */
  eventRefresh: number;
  /** O jogador removido pediu para reingressar: o aviso do QR sai. */
  onRejoined?: () => void;
  /** QR escaneado por quem tem jogadores na conta: pergunta quem vai jogar. */
  joinChoice?: string | null;
  /** Fim da escolha; `error` lista quem não entrou. */
  onJoinChosen?: (error: string | null) => void;
}

const ROLE: Record<MeResponse['role'], string> = { player: 'Jogador', admin: 'ADM' };

export const Home = ({ me, api, onSignOut, onChanged, joinError, eventRefresh, onRejoined, notice = null, joinChoice = null, onJoinChosen }: Props) => {
  // Um par de cartões (evento e rodada) por jogador do celular; com mais de um, cada cartão diz o nome.
  const players = me.role === 'player' ? playersOf(me) : [];
  const named = players.length > 1;
  return (
  <>
  {me.adminChanges.length > 0 && <AdminChangesCard me={me} api={api} onSeen={onChanged} />}
  {joinError && <section class={cardWarn}><p class="m-0 font-medium text-error" role="alert">{joinError}</p></section>}
  {notice && <section class={notice.ok ? card : cardWarn}><Feedback message={notice} /></section>}
  {joinChoice && <JoinChooser me={me} api={api} code={joinChoice} onDone={(error) => { onJoinChosen?.(error); }} />}
  {me.role === 'player' && !me.playerId && <MyEventCard api={api} refresh={eventRefresh} onRejoined={onRejoined} />}
  {players.map((p) => {
    const playerApi = p.id ? api.dependent(p.id) : api;
    return (
      <Fragment key={p.id ?? 'me'}>
        <MyEventCard api={playerApi} refresh={eventRefresh} onRejoined={onRejoined} name={named ? p.name : undefined} />
        {/* No salão o que importa é a mesa: a rodada vem primeiro. */}
        <RoundCard api={playerApi} me={{ photo: p.photo, name: p.name }} named={named} />
      </Fragment>
    );
  })}
  <section class={card}>
    <h1 class={title}>Olá, {me.profile.firstName}</h1>
    <p class={muted}>{ROLE[me.role]} · {me.email}</p>
    {!me.nameReviewed && <NameReviewCard me={me} api={api} onSaved={onChanged} />}
    {me.role === 'player' && (me.playerId
      ? <p class="m-0 font-medium text-ok">Player ID {me.playerId}. {me.judging ? 'Você é juiz deste evento.' : 'Você já pode reportar resultados.'}</p>
      : <PlayerIdCard api={api} onSaved={onChanged} />)}
    {me.role === 'player' && <PhotoCard me={me} api={api} onSaved={onChanged} />}
    {me.judge && <p class={muted}>Juiz da equipe. Você não está escalado no evento atual.</p>}
    <button type="button" class={textButton} onClick={onSignOut}>Sair deste dispositivo</button>
  </section>
  {me.role === 'player' && !isMinor(me.profile.birthYear) && <DependentsCard me={me} api={api} onChanged={onChanged} />}
  </>
  );
};
