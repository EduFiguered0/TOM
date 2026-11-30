import { displayName, type DependentDto, type MeResponse } from '@tom/contracts';
import { useState } from 'preact/hooks';
import type { Api } from '../api.js';
import { bigPrimary, card, Feedback, ghost, input, label, muted, subtitle, textButton } from '../ui.js';
import { canAddDependent, consentText, MAX_DEPENDENTS, toCreateDependentRequest, type DependentForm } from './dependents-form.js';
import { PhotoCard } from './photo-card.js';

const EMPTY: DependentForm = { firstName: '', lastName: '', birthYear: '', phone: '', playerId: '', guardianConsent: false, email: '' };

type Message = { ok: boolean; text: string } | null;

/** Formulário de um jogador novo; o servidor valida tudo de novo. */
const AddDependent = ({ api, onSaved, onCancel }: { api: Api; onSaved: (me: MeResponse) => void; onCancel: () => void }) => {
  const [form, setForm] = useState<DependentForm>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const year = form.birthYear.length === 4 ? Number(form.birthYear) : null;
  const field = (key: keyof DependentForm) => (e: Event) => {
    const el = e.currentTarget as HTMLInputElement;
    setForm({ ...form, [key]: el.type === 'checkbox' ? el.checked : el.value });
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.createDependent(toCreateDependentRequest(form));
      if (result.ok) onSaved(result.body);
      else setError(result.error.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form class="m-0 flex flex-col gap-3 rounded-xl border border-line p-4" onSubmit={(e) => { void submit(e); }}>
      <b>Novo jogador</b>
      <label class={label}>Nome<input class={input} required maxLength={50} value={form.firstName} onInput={field('firstName')} /></label>
      <label class={label}>Sobrenome<input class={input} required maxLength={50} value={form.lastName} onInput={field('lastName')} /></label>
      <label class={label}>Ano de nascimento<input class={input} inputmode="numeric" maxLength={4} required value={form.birthYear} onInput={field('birthYear')} /></label>
      <label class={label}>Player ID da Pokémon
        <input class={input} inputmode="numeric" aria-describedby="dep-pid-hint" value={form.playerId} onInput={field('playerId')} />
        <span id="dep-pid-hint" class="text-xs">Obrigatório para jogar</span>
      </label>
      <label class={label}>E-mail do jogador (opcional)
        <input class={input} type="email" aria-describedby="dep-email-hint" value={form.email} onInput={field('email')} />
        <span id="dep-email-hint" class="text-xs">Se ele tiver celular um dia, entra pelo Google com este e-mail e a conta vira dele.</span>
      </label>
      {year !== null && (
        <label class="flex items-start gap-3 text-sm text-text">
          <input type="checkbox" class="mt-1 size-4 accent-accent" required checked={form.guardianConsent} onChange={field('guardianConsent')} />
          {consentText(year)}
        </label>
      )}
      <button type="submit" class={bigPrimary} disabled={busy}>{busy ? 'Salvando…' : 'Cadastrar jogador'}</button>
      <button type="button" class={textButton} disabled={busy} onClick={onCancel}>Cancelar</button>
      <Feedback message={error ? { ok: false, text: error } : null} />
    </form>
  );
};

/** Jogador cadastrado sem Player ID: o responsável informa depois (para trocar, só o ADM). */
const DependentPlayerId = ({ dependent, api, onSaved }: { dependent: DependentDto; api: Api; onSaved: (me: MeResponse) => void }) => {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.dependent(dependent.id).claimPlayerId(value.trim());
      if (result.ok) onSaved(result.body);
      else setError(result.error.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form class="m-0 flex flex-col gap-2" onSubmit={(e) => { void submit(e); }}>
      <label class={label}>Player ID de {dependent.profile.firstName} (obrigatório para jogar)
        <input class={input} inputmode="numeric" required value={value} onInput={(e) => { setValue(e.currentTarget.value); }} />
      </label>
      <button type="submit" class={ghost} disabled={busy}>{busy ? 'Salvando…' : 'Salvar Player ID'}</button>
      <Feedback message={error ? { ok: false, text: error } : null} />
    </form>
  );
};

/** Um jogador da conta: dados, foto e remover (com confirmação). */
const DependentItem = ({ dependent, api, onSaved }: { dependent: DependentDto; api: Api; onSaved: (me: MeResponse) => void }) => {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const name = displayName(dependent.profile);

  const remove = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await api.removeDependent(dependent.id);
      if (result.ok) onSaved(result.body);
      else setMessage({ ok: false, text: result.error.message });
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <li class="flex flex-col gap-2 border-t border-line pt-3">
      <div class="flex items-baseline justify-between gap-2">
        <b class="text-lg">{name}</b>
        <span class={muted}>{dependent.playerId ? `Player ID ${dependent.playerId}` : 'sem Player ID'}</span>
      </div>
      {!dependent.playerId && <DependentPlayerId dependent={dependent} api={api} onSaved={onSaved} />}
      <PhotoCard me={dependent} api={api.dependent(dependent.id)} onSaved={onSaved} dependent />
      {confirming ? (
        <div class="flex flex-col gap-2 rounded-xl border border-dashed border-warn p-3">
          <p class="m-0">Remover <b>{name}</b> da sua conta? Os dados dele saem e o Player ID fica livre.</p>
          <button type="button" class={ghost} disabled={busy} onClick={() => { void remove(); }}>{busy ? 'Removendo…' : 'Remover'}</button>
          <button type="button" class={textButton} disabled={busy} onClick={() => { setConfirming(false); }}>Voltar</button>
        </div>
      ) : (
        <button type="button" class={textButton} onClick={() => { setConfirming(true); }}>Remover jogador</button>
      )}
      <Feedback message={message} />
    </li>
  );
};

/** "Meus jogadores": o responsável cadastra filhos (ou outra pessoa sem celular) e joga por eles neste celular. */
export const DependentsCard = ({ me, api, onChanged }: { me: MeResponse; api: Api; onChanged: (me: MeResponse) => void }) => {
  const [adding, setAdding] = useState(false);
  const can = canAddDependent(me.dependents.length);
  return (
    <section class={card} aria-label="Meus jogadores">
      <h2 class={subtitle}>Meus jogadores</h2>
      <p class={muted}>Cadastre quem joga com você e não tem celular (filhos, por exemplo). Você inscreve e reporta por eles aqui.</p>
      {me.dependents.length > 0 && (
        <ul class="m-0 flex list-none flex-col gap-3 p-0">
          {me.dependents.map((d) => <DependentItem key={d.id} dependent={d} api={api} onSaved={onChanged} />)}
        </ul>
      )}
      {adding
        ? <AddDependent api={api} onCancel={() => { setAdding(false); }} onSaved={(next) => { setAdding(false); onChanged(next); }} />
        : can
          ? <button type="button" class={ghost} onClick={() => { setAdding(true); }}>Adicionar jogador</button>
          : <p class={muted}>Limite de {MAX_DEPENDENTS} jogadores por conta.</p>}
    </section>
  );
};
