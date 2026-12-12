import type { Deck, Plan, DeckInput } from '../live/catalog';
import type { Bracket } from './discovery';

export type Pending = Record<
  string,
  {
    name: string;
    bracket: Bracket;
    expected: number;
    request: string;
  }
>;
type SavedPlan = Pick<Plan, 'id' | 'start' | 'end'> & { venue: string; address: string };
export type Snapshot = {
  owner: string;
  decks: Deck[];
  pending: Pending;
  plans: SavedPlan[];
  plansAt: number;
  decksAt: number;
};

export function emptySnapshot(owner: string): Snapshot {
  if (!owner) throw new Error('Account required');
  return { owner, decks: [], plans: [], pending: {}, plansAt: 0, decksAt: 0 };
}

export function prune(snapshot: Snapshot, owner: string, now: number): Snapshot {
  if (!owner || snapshot.owner !== owner) throw new Error('Different account');
  const plans = snapshot.plans.filter((p) => Date.parse(p.end) > now);
  return plans.length === snapshot.plans.length ? snapshot : { ...snapshot, plans };
}

export function withPlans(snapshot: Snapshot, plans: Plan[], now: number): Snapshot {
  return {
    ...snapshot,
    plansAt: now,
    plans: plans
      .filter((p) => p.state === 'confirmed' && Date.parse(p.end) > now)
      .map(({ id, start, end, venue }) => ({
        id,
        start,
        end,
        venue: venue.name,
        address: venue.address,
      }))
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
  };
}

export function queueEdit(
  snapshot: Snapshot,
  deck: Deck,
  name: string,
  bracket: Bracket,
  request: string,
): Snapshot {
  const label = name.trim();
  if (
    !label ||
    label.length > 80 ||
    /[\x00-\x1f\x7f]/.test(label) ||
    !request ||
    !Number.isInteger(bracket) ||
    bracket < 1 ||
    bracket > 5 ||
    !snapshot.decks.some((d) => d.id === deck.id && d.version === deck.version)
  )
    throw new Error('Invalid edit');
  return {
    ...snapshot,
    pending: {
      ...snapshot.pending,
      [deck.id]: { name: label, bracket, expected: deck.version, request },
    },
  };
}

export function discard(snapshot: Snapshot, id: string): Snapshot {
  const pending = { ...snapshot.pending };
  delete pending[id];
  return { ...snapshot, pending };
}

// Call with a complete, authoritative read. Never recreate a missing deck or
// overwrite a newer version. Retrying a lost response preserves the request ID.
export async function syncEdits(
  snapshot: Snapshot,
  owner: string,
  remote: Deck[],
  put: (change: DeckInput) => Promise<Deck>,
  now: number,
): Promise<Snapshot> {
  const base = prune(snapshot, owner, now);
  const pending = { ...base.pending };
  const decks = remote.map(({ id, name, bracket, version }) => ({ id, name, bracket, version }));
  for (const [id, edit] of Object.entries(pending)) {
    const found = decks.find((d) => d.id === id);
    if (!found) continue;
    const matches = () => found.name === edit.name && found.bracket === edit.bracket;
    if (!matches() && found.version === edit.expected) {
      const saved = await put({ id, ...edit });
      if (saved.id !== id || saved.version <= edit.expected) throw new Error('Unexpected deck response');
      found.name = saved.name;
      found.version = saved.version;
      found.bracket = saved.bracket;
    }
    if (matches()) delete pending[id];
  }
  return { ...base, pending, decks, decksAt: now };
}
