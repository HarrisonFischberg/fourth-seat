import type { Bracket } from './discovery';

export type DeckFields = { nickname: string; bracket: Bracket };
type Key = { id: string; ownerId: string };
export type Deck = Key & DeckFields & { version: number };
export type DeckChange = Key &
  (
    | { action: 'create'; fields: DeckFields }
    | { action: 'edit'; fields: DeckFields; expectedVersion: number }
    | { action: 'delete'; expectedVersion: number }
  );
export type DeckResult =
  | { status: 'write'; change: DeckChange }
  | { status: 'synced'; deck: Deck | null }
  | { status: 'conflict'; change: DeckChange; remote: Deck }
  | { status: 'deleted'; change: DeckChange };

// Only pass null after an authoritative "absent" response. Offline or failed reads
// must leave the account-scoped outbox untouched. Retry writes with their original ID.
export function reconcileDeck(
  change: DeckChange,
  remote: Deck | null,
  activeOwnerId: string,
): DeckResult {
  if (
    !activeOwnerId ||
    activeOwnerId !== change.ownerId ||
    (remote && (remote.ownerId !== activeOwnerId || remote.id !== change.id))
  ) {
    throw new Error('Deck outside the current account or record');
  }
  if (
    change.action !== 'create' &&
    (!Number.isSafeInteger(change.expectedVersion) || change.expectedVersion < 1)
  ) {
    throw new RangeError('Invalid deck version');
  }
  if (change.action !== 'delete') {
    const { nickname, bracket } = change.fields;
    if (!nickname.trim() || !Number.isInteger(bracket) || bracket < 1 || bracket > 5) {
      throw new RangeError('Choose a deck name and a bracket from 1 to 5');
    }
  }
  if (!remote) {
    if (change.action === 'delete') return { status: 'synced', deck: null };
    if (change.action === 'edit') return { status: 'deleted', change };
    return { status: 'write', change };
  }
  if (
    change.action !== 'delete' &&
    remote.nickname === change.fields.nickname &&
    remote.bracket === change.fields.bracket
  )
    return { status: 'synced', deck: remote };
  if (change.action === 'create' || change.expectedVersion !== remote.version) {
    return { status: 'conflict', change, remote };
  }
  return { status: 'write', change };
}

// Choosing local edits rebases against the *reviewed* version. Another intervening
// change must produce a new conflict instead of allowing an unconditional write.
export function resolveDeckConflict(
  result: Extract<DeckResult, { status: 'conflict' }>,
  choice: 'local' | 'remote',
): DeckResult {
  const { change, remote } = result;
  if (choice === 'remote') return { status: 'synced', deck: remote };
  if (change.action === 'create') throw new Error('Choose a new ID for this deck');
  return { status: 'write', change: { ...change, expectedVersion: remote.version } };
}
