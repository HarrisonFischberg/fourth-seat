import * as SecureStore from 'expo-secure-store';
import { openDatabaseAsync } from 'expo-sqlite';

// Small, synthetic demo snapshots only. Never persist presence, chat or roster data.
// SQLite holds a non-secret installation marker only. iOS keychain items can outlive
// an uninstall, so an item from any other installation must be purged before use.
const options = {
  keychainService: 'fourthseat.demo.v1',
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
const maxBytes = 24 * 1024;
const chunkBytes = 1800;
const maxChunks = Math.ceil(maxBytes / (chunkBytes - 3));

type Slot = { bank: 0 | 1; count: number };
type Index = { installation: string; active: Slot | null; discard: Slot | null };

let installation: string | undefined;
async function installId(): Promise<string> {
  if (installation) return installation;
  const db = await openDatabaseAsync('fourth-seat-installation.db');
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS installation (id INTEGER PRIMARY KEY, marker TEXT NOT NULL);
      INSERT OR IGNORE INTO installation VALUES (1, hex(randomblob(16)));
    `);
    const row = await db.getFirstAsync<{ marker: string }>('SELECT marker FROM installation WHERE id=1');
    if (!row || !/^[0-9A-F]{32}$/.test(row.marker)) throw new Error('Missing installation marker');
    installation = row.marker;
    return installation;
  } finally {
    await db.closeAsync();
  }
}

// The queue is shared across keys so initialization, writes and sign-out deletions
// run in invocation order. A failed operation is reported without poisoning the queue.
let tail = Promise.resolve();
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const result = tail.then(work);
  tail = result.then(
    () => {},
    () => {},
  );
  return result;
}

function chunks(json: string): string[] {
  let chunk = '',
    size = 0,
    total = 0;
  const parts: string[] = [];
  for (const character of json) {
    const cp = character.codePointAt(0)!;
    const width = cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4;
    total += width;
    if (total > maxBytes) throw new RangeError('Saved demo exceeds the 24 KiB limit');
    if (size + width > chunkBytes) {
      parts.push(chunk);
      chunk = '';
      size = 0;
    }
    chunk += character;
    size += width;
  }
  parts.push(chunk);
  return parts;
}

function dataKey(key: string, slot: Slot, i: number) {
  return 'data.' + slot.bank + '.' + i + '.' + key;
}

function validSlot(slot: Slot | null) {
  return (
    slot === null ||
    (slot &&
      (slot.bank === 0 || slot.bank === 1) &&
      Number.isInteger(slot.count) &&
      slot.count > 0 &&
      slot.count <= maxChunks)
  );
}

async function remove(key: string, slot: Slot | null) {
  if (!slot) return;
  for (let i = 0; i < slot.count; i++) {
    await SecureStore.deleteItemAsync(dataKey(key, slot, i), options);
  }
}

function saveIndex(key: string, index: Index) {
  return SecureStore.setItemAsync('index.' + key, JSON.stringify(index), options);
}

async function load(key: string): Promise<Index> {
  if (!/^[A-Za-z0-9._-]{1,96}$/.test(key)) throw new Error('Invalid local key');
  const marker = await installId();
  const empty: Index = { installation: marker, active: null, discard: null };
  const raw = await SecureStore.getItemAsync('index.' + key, options);
  if (raw === null) return empty;
  const index: Index = JSON.parse(raw);
  if (
    !index ||
    !validSlot(index.active) ||
    !validSlot(index.discard) ||
    (index.active && index.active.bank === index.discard?.bank)
  ) {
    throw new Error('Invalid local index');
  }
  // A failed or interrupted write never promotes a partial snapshot.
  if (index.discard) {
    await remove(key, index.discard);
    index.discard = null;
    await saveIndex(key, index);
  }
  if (index.installation !== marker) {
    await remove(key, index.active);
    await SecureStore.deleteItemAsync('index.' + key, options);
    return empty;
  }
  return index;
}

export function readLocal<T>(key: string): Promise<T | null> {
  return enqueue(async () => {
    const { active } = await load(key);
    if (!active) return null;
    let json = '';
    for (let i = 0; i < active.count; i++) {
      const part = await SecureStore.getItemAsync(dataKey(key, active, i), options);
      if (part == null) throw new Error('Incomplete saved snapshot');
      json += part;
    }
    return JSON.parse(json) as T;
  });
}

export async function writeLocal<T>(key: string, value: T): Promise<void> {
  const json = JSON.stringify(value);
  if (json === undefined) throw new Error('Expected a JSON value');
  const parts = chunks(json);
  return enqueue(async () => {
    const index = await load(key);
    const next: Slot = { bank: index.active?.bank === 0 ? 1 : 0, count: parts.length };
    await saveIndex(key, { ...index, discard: next });
    for (const [i, part] of parts.entries()) {
      await SecureStore.setItemAsync(dataKey(key, next, i), part, options);
    }
    await saveIndex(key, { ...index, active: next, discard: index.active });
    if (index.active) {
      await remove(key, index.active);
      await saveIndex(key, { ...index, active: next });
    }
  });
}

export function clearLocal(key: string): Promise<void> {
  return enqueue(async () => {
    const index = await load(key);
    if (index.active) {
      // Persist the tombstone first. If deletion is interrupted, the next load
      // retries cleanup without ever serving the discarded snapshot.
      await saveIndex(key, { ...index, active: null, discard: index.active });
      await remove(key, index.active);
    }
    await SecureStore.deleteItemAsync('index.' + key, options);
  });
}
