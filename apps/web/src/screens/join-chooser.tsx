import type { MeResponse } from '@tom/contracts';
import { useState } from 'preact/hooks';
import type { Api } from '../api.js';
import { joinChoices, type PlayerOnDevice } from '../players.js';
import { bigPrimary, card, muted, textButton, title } from '../ui.js';

const keyOf = (p: PlayerOnDevice) => p.id ?? 'me';

/**
 * QR escaneado por quem tem jogadores na conta: escolhe quem entra no evento. Ninguém vem marcado, para não
 * inscrever quem não veio. Falhas voltam com o nome de quem não entrou.
 */
export const JoinChooser = ({ me, api, code, onDone }: { me: MeResponse; api: Api; code: string; onDone: (error: string | null) => void }) => {
  const players = joinChoices(me);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const toggle = (key: string) => {
    const next = new Set(chosen);
    if (next.has(key)) next.delete(key); else next.add(key);
    setChosen(next);
  };

  const submit = async () => {
    setBusy(true);
    const failures: string[] = [];
    for (const p of players.filter((x) => chosen.has(keyOf(x)))) {
      try {
        const result = await (p.id ? api.dependent(p.id) : api).joinEvent(code);
        if (!result.ok) failures.push(`${p.name}: ${result.error.message}`);
      } catch (e) {
        failures.push(`${p.name}: ${(e as Error).message}`);
      }
    }
    setBusy(false);
    onDone(failures.length ? failures.join(' · ') : null);
  };

  return (
    <section class={card} aria-label="Quem vai jogar">
      <h1 class={title}>Quem vai jogar?</h1>
      <p class={muted}>Marque quem entra no evento agora.</p>
      <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
        <legend class="sr-only">Jogadores</legend>
        {players.map((p) => (
          <label key={keyOf(p)} class="flex items-center gap-3 rounded-lg border border-line p-3 text-lg">
            <input type="checkbox" class="size-5 accent-accent" checked={chosen.has(keyOf(p))} disabled={busy} onChange={() => { toggle(keyOf(p)); }} />
            {p.id ? p.name : `${p.name} (você)`}
          </label>
        ))}
      </fieldset>
      <button type="button" class={bigPrimary} disabled={busy || chosen.size === 0} onClick={() => { void submit(); }}>
        {busy ? 'Inscrevendo…' : 'Inscrever'}
      </button>
      <button type="button" class={textButton} disabled={busy} onClick={() => { onDone(null); }}>Ninguém agora</button>
    </section>
  );
};
