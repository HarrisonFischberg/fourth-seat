import { levels, styles, type Level, type Style, type Teaching } from '../domain/discovery';
import { LiveError, rpc } from './client';

// Read only the public projection of each RPC and check its shape before use.
// Synthetic IDs and local array offsets are never substituted for missing fields.
function invalid(): never {
  throw new LiveError('invalid_response', 'The service returned incomplete data. Refresh to try again.');
}
type Reader<T> = (raw: unknown) => T;
function object<T>(fields: { [K in keyof T]: Reader<T[K]> }): Reader<T> {
  return (raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) invalid();
    const result = {} as T;
    for (const key in fields) result[key] = fields[key]((raw as Record<string, unknown>)[key]);
    return result;
  };
}
const list =
  <T>(read: Reader<T>): Reader<T[]> =>
  (raw) =>
    Array.isArray(raw) ? raw.map(read) : invalid();
const nullable =
  <T>(read: Reader<T>): Reader<T | null> =>
  (raw) =>
    raw === null ? null : read(raw);
const oneOf =
  <const T extends readonly unknown[]>(options: T): Reader<T[number]> =>
  (raw) =>
    options.includes(raw) ? (raw as T[number]) : invalid();
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : invalid());
const uuid = (value: unknown) =>
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(text(value)) ? text(value) : invalid();
const timestamp = (value: unknown) =>
  Number.isFinite(Date.parse(text(value))) ? text(value) : invalid();
const number = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : invalid();
const coordinate = (limit: number): Reader<number> => (value) => {
  const n = number(value);
  return Math.abs(n) <= limit ? n : invalid();
};
const latitude = coordinate(90);
const longitude = coordinate(180);
const positive = (value: unknown) =>
  Number.isSafeInteger(value) && number(value) > 0 ? number(value) : invalid();
const boolean = (value: unknown) => (typeof value === 'boolean' ? value : invalid());
const bracket = oneOf([1, 2, 3, 4, 5]);
const level = oneOf(levels);
const style = oneOf(styles);
const teaching = oneOf(['learner', 'teacher', 'either']);
const stamp = { serverTime: timestamp };

type Choice = { action: 'block' | 'hide'; person: string } | { action: 'hide'; game: string };
function choice(raw: unknown): Choice {
  if (!raw || typeof raw !== 'object') invalid();
  if ('person' in raw) return object({ action: oneOf(['block', 'hide']), person: uuid })(raw);
  return object({ action: oneOf(['hide']), game: uuid })(raw);
}

const profile = object({
  ...stamp,
  id: uuid,
  name: text,
  version: positive,
  policy: text,
  level,
  style,
  teaching,
  rangeKm: positive,
  favorites: list(uuid),
  choices: list(choice),
});
const deckFields = { id: uuid, name: text, bracket, version: positive };
const deck = object(deckFields);
const areaFields = object({ id: uuid, label: text, region: text });
type Center = { lat: number; lon: number } | { lat: null; lon: null };
const centerFields = object({ lat: nullable(latitude), lon: nullable(longitude) });
function areaInfo(raw: unknown): ReturnType<typeof areaFields> & Center {
  const fields = areaFields(raw);
  const { lat, lon } = centerFields(raw);
  if (lat === null && lon === null) return { ...fields, lat, lon };
  if (lat === null || lon === null) invalid();
  return { ...fields, lat, lon };
}
const venueInfo = object({
  id: uuid,
  name: text,
  area: uuid,
  address: text,
  lat: latitude,
  lon: longitude,
  zone: text,
  provenance: text,
});
const schedule = { id: uuid, venue: venueInfo, start: timestamp, end: timestamp, version: positive };
const pod = object({
  ...schedule,
  level,
  style,
  bracket,
  open: oneOf([1, 2, 3, 4]),
  confirmed: oneOf([0, 1, 2, 3]),
  hasTeacher: boolean,
});
const plan = object({ ...schedule, state: oneOf(['confirmed', 'invited']), ready: boolean });
const seat = object({
  position: oneOf([1, 2, 3, 4]),
  player: nullable(uuid),
  name: nullable(text),
  state: oneOf(['open', 'held', 'confirmed', 'unavailable']),
  bracket: nullable(bracket),
  level: nullable(level),
  style: nullable(style),
  teaching: nullable(teaching),
  holdUntil: nullable(timestamp),
});
const roster = object({
  ...stamp,
  version: positive,
  organizer: uuid,
  ready: boolean,
  seats: list(seat),
});

export type Profile = ReturnType<typeof profile>;
export type Deck = ReturnType<typeof deck>;
export type Area = ReturnType<typeof areaInfo>;
export type Venue = ReturnType<typeof venueInfo>;
export type NearbyPod = ReturnType<typeof pod>;
export type Plan = ReturnType<typeof plan>;
export type Roster = ReturnType<typeof roster>;
export type Seat = ReturnType<typeof seat>;

type Mutation = { request: string; expected: number };
export type ProfileInput = Mutation & {
  adult: boolean;
  policy: string;
  name: string;
  level: Level;
  style: Style;
  teaching: Teaching;
  rangeKm: number;
  favorites: readonly string[];
};
export type DeckInput = Mutation & Pick<Deck, 'name' | 'bracket'> & { id?: string };
export type PodInput = {
  request: string;
  venue: string;
  deck: string;
  style: Style;
  level: Level;
  teaching: Teaching;
  startsAt: number;
  endsAt: number;
  occurrence?: string;
};

function times(from: number, to: number) {
  if (
    !Number.isFinite(new Date(from).getTime()) ||
    !Number.isFinite(new Date(to).getTime()) ||
    from >= to
  ) {
    throw new LiveError('invalid_window', 'Choose an end time after the start.');
  }
  return { window_start: new Date(from).toISOString(), window_end: new Date(to).toISOString() };
}

// Every mutation requires the caller's original request ID for safe retries.
// Fetch the next page using the last item's ID when a page has 50 entries.
export async function getProfile(): Promise<Profile> {
  return profile(await rpc('fs_me'));
}
export async function putProfile(input: ProfileInput): Promise<Profile> {
  if (input.adult !== true) throw new LiveError('ineligible', 'You must be at least 18 to join.');
  return profile(
    await rpc('fs_put_me', {
      request: input.request,
      expected: input.expected,
      adult: input.adult,
      policy: input.policy,
      display: input.name.trim(),
      skill: input.level,
      game_style: input.style,
      teaching_role: input.teaching,
      travel_km: input.rangeKm,
      preferred: input.favorites,
    }),
  );
}
export async function listDecks(afterId?: string) {
  return object({ ...stamp, decks: list(deck) })(await rpc('fs_decks', { after_id: afterId ?? null }));
}
export async function putDeck(input: DeckInput) {
  return object({ ...stamp, ...deckFields })(
    await rpc('fs_put_deck', {
      request: input.request,
      expected: input.expected,
      deck: input.id ?? null,
      label: input.name.trim(),
      power: input.bracket,
    }),
  );
}
export async function deleteDeck(input: Mutation & { id: string }) {
  return object({ ...stamp, id: uuid, deleted: oneOf([true]) })(
    await rpc('fs_delete_deck', {
      request: input.request,
      deck: input.id,
      expected: input.expected,
    }),
  );
}
export async function listAreas(search = '', afterId?: string) {
  return object({ ...stamp, areas: list(areaInfo) })(
    await rpc('fs_areas', { search, after_id: afterId ?? null }),
  );
}
export async function listVenues(area: string, search = '', afterId?: string) {
  return object({ ...stamp, venues: list(venueInfo) })(
    await rpc('fs_venues', { area, search, after_id: afterId ?? null }),
  );
}
export async function nearby(area: string, fromMs: number, toMs: number, afterId?: string) {
  return object({ ...stamp, pods: list(pod) })(
    await rpc('fs_nearby', {
      area,
      ...times(fromMs, toMs),
      after_id: afterId ?? null,
    }),
  );
}
export async function createPod(input: PodInput) {
  const { window_start, window_end } = times(input.startsAt, input.endsAt);
  const result = object({ id: uuid, roster })(
    await rpc('fs_create_pod', {
      request: input.request,
      venue: input.venue,
      begins: window_start,
      finishes: window_end,
      deck: input.deck,
      game_style: input.style,
      skill: input.level,
      teaching_role: input.teaching,
      occurrence: input.occurrence ?? null,
    }),
  );
  if (result.roster.seats.length !== 4 || result.roster.seats.some((s, i) => s.position !== i + 1))
    invalid();
  return result;
}
export async function myPlans(fromMs: number, toMs: number, afterId?: string) {
  return object({ ...stamp, plans: list(plan) })(
    await rpc('fs_plans', {
      ...times(fromMs, toMs),
      after_id: afterId ?? null,
    }),
  );
}

// The catalog RPCs use id > after_id ORDER BY id LIMIT 50.
// Only expose complete reads to reconciliation. A failed page must never turn
// decks on later pages into apparent deletions. Keep versions for concurrent edits.
async function collectPages<T extends { id: string }>(
  read: (afterId?: string) => Promise<T[]>,
): Promise<T[]> {
  const pageSize = 50;
  const result: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await read(cursor);
    if (page.length > pageSize) invalid();
    for (const item of page) {
      // Canonical UUID text has fixed-width groups in PostgreSQL byte order.
      const id = item.id.toLowerCase();
      if (cursor !== undefined && id <= cursor) invalid();
      cursor = id;
      result.push(item);
    }
    if (page.length < pageSize) return result;
  }
}

export function allDecks(): Promise<Deck[]> {
  return collectPages(async (afterId) => (await listDecks(afterId)).decks);
}

export function allPlans(fromMs: number, toMs: number): Promise<Plan[]> {
  return collectPages(async (afterId) => (await myPlans(fromMs, toMs, afterId)).plans);
}

export function allAreas(search: string): Promise<Area[]> {
  return collectPages(async (afterId) => (await listAreas(search, afterId)).areas);
}

export function allVenues(area: string): Promise<Venue[]> {
  return collectPages(async (afterId) => (await listVenues(area, '', afterId)).venues);
}

export function allNearby(area: string, fromMs: number, toMs: number): Promise<NearbyPod[]> {
  return collectPages(async (afterId) => (await nearby(area, fromMs, toMs, afterId)).pods);
}
