import { uuid } from 'expo';
import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { clearLocal, readLocal, writeLocal } from '../data/local';

// One installation-bound key for the signed-in account. Callers supply only
// saved decks, pending deck edits and minimal dated plans. Never cache rosters,
// presence, chat or authorization material in the snapshot.
const database = 'fourth-seat-private-v1.db';
const keySlot = 'fs.live.vault.v1';
type VaultKey = { owner: string; hex: string };

let tail = Promise.resolve();
function serialize<T>(work: () => Promise<T>): Promise<T> {
  const result = tail.then(work);
  tail = result.then(
    () => {},
    () => {},
  );
  // Do not let native diagnostics containing a query or its parameters escape.
  return result.catch(() => {
    throw new Error('Could not access encrypted storage. Unlock this device and retry.');
  });
}

function generateKey(): string {
  // Native UUIDv4 uses SecureRandom on Android and UUID on iOS. Discard
  // the two bytes carrying version/variant bits before taking 32 random bytes.
  let hex = '';
  for (let i = 0; i < 3; i++) {
    const raw = uuid.v4().replace(/-/g, '');
    if (!/^[a-f0-9]{12}4[a-f0-9]{3}[89ab][a-f0-9]{15}$/i.test(raw)) throw new Error();
    hex += raw.slice(0, 12) + raw.slice(14, 16) + raw.slice(18);
  }
  return hex.slice(0, 64);
}

async function erase() {
  // Invalidate the key first. If interrupted, an orphaned encrypted file
  // cannot be reused and is removed before writing a new account's snapshot.
  try {
    await clearLocal(keySlot);
  } finally {
    try {
      await deleteDatabaseAsync(database);
    } catch (err) {
      // Both native implementations throw when the file is already absent.
      if (!(
        err instanceof Error &&
        /database [^\n]*fourth-seat-private-v1\.db'? not found/i.test(err.message)
      )) {
        throw err;
      }
    }
  }
}

async function encrypted<T>(key: VaultKey, work: (db: SQLiteDatabase) => Promise<T>): Promise<T> {
  if (typeof key.hex !== 'string' || !/^[a-f0-9]{64}$/i.test(key.hex)) throw new Error();
  // A dedicated handle avoids cached unkeyed connections and SQLite DevTools.
  const db = await openDatabaseAsync(database, { useNewConnection: true });
  try {
    // The raw-key PRAGMA is not parameterizable. Only the hex material above
    // is interpolated. Stock SQLite ignores unknown PRAGMAs, so verify before
    // reading or creating any application tables.
    await db.execAsync(`PRAGMA key = "x'${key.hex}'";`);
    const status = await db.getFirstAsync<{ cipher_status: string | number }>('PRAGMA cipher_status');
    if (String(status?.cipher_status) !== '1') throw new Error();
    await db.execAsync('PRAGMA temp_store=MEMORY; PRAGMA secure_delete=ON;');
    await db.execAsync(
      'CREATE TABLE IF NOT EXISTS snapshot (slot INTEGER PRIMARY KEY CHECK(slot=1), owner TEXT NOT NULL, payload TEXT NOT NULL);',
    );
    return await work(db);
  } finally {
    await db.closeAsync();
  }
}

export function readVault<T>(owner: string): Promise<T | null> {
  return serialize(async () => {
    if (!owner.trim()) throw new Error();
    const key = await readLocal<VaultKey>(keySlot);
    if (!key || key.owner !== owner) return null;
    return encrypted(key, async (db) => {
      const row = await db.getFirstAsync<{ payload: string }>(
        'SELECT payload FROM snapshot WHERE slot=1 AND owner=?',
        owner,
      );
      return row ? (JSON.parse(row.payload) as T) : null;
    });
  });
}

export async function writeVault<T>(owner: string, data: T): Promise<void> {
  if (!owner.trim()) throw new Error('An active account is required.');
  // Capture the caller's value immediately, before a queued write can mutate it.
  const payload = JSON.stringify(data);
  if (payload === undefined) throw new Error('Expected a saved snapshot.');
  return serialize(async () => {
    let key = await readLocal<VaultKey>(keySlot);
    if (!key || key.owner !== owner) {
      await erase();
      key = { owner, hex: generateKey() };
      await writeLocal(keySlot, key);
    }
    await encrypted(key, async (db) => {
      await db.runAsync(
        'INSERT INTO snapshot(slot,owner,payload) VALUES (1,?,?) ON CONFLICT(slot) DO UPDATE SET owner=excluded.owner, payload=excluded.payload',
        owner,
        payload,
      );
    });
  });
}

export function clearVault(): Promise<void> {
  return serialize(erase);
}
