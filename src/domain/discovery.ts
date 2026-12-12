export const levels = ['learning', 'casual', 'experienced', 'competitive'] as const;
export const styles = [
  'social',
  'battlecruiser',
  'focused',
  'cedh',
  'teaching',
  'precon',
  'theme',
] as const;
export type Level = (typeof levels)[number];
export type Style = (typeof styles)[number];
export type Bracket = 1 | 2 | 3 | 4 | 5;
export type Teaching = 'learner' | 'teacher' | 'either';

const labels: Record<Style, string> = {
  social: 'Relaxed & social',
  battlecruiser: 'Battlecruiser',
  focused: 'Focused high power',
  cedh: 'cEDH',
  teaching: 'Teaching',
  precon: 'Precon night',
  theme: 'Theme night',
};

type Game = { level: Level; style: Style; bracket: Bracket };
export type Candidate = Game & {
  id: string;
  venueId: string;
  distanceKm: number;
  startsAt: number;
  endsAt: number;
  confirmed: number;
  held?: number;
  hasTeacher?: boolean;
  blocked?: boolean;
  hidden?: boolean;
  cancelled?: boolean;
};
export type Criteria = Game & {
  from: number;
  to: number;
  rangeKm: number;
  teaching?: Teaching;
  favorites?: readonly string[];
};
export type Match<T extends Candidate> = { pod: T; reasons: string[]; openSeats: number };

// Input is the server-authorized public preview. All windows are half-open in epoch ms.
// Distance refers to the public venue, never another player's location.
export function discover<T extends Candidate>(pods: readonly T[], criteria: Criteria): Match<T>[] {
  const { from, to, rangeKm, style, bracket, level, teaching } = criteria;
  if (
    ![from, to, rangeKm].every(Number.isFinite) ||
    from >= to ||
    rangeKm <= 0 ||
    !styles.includes(style) ||
    !levels.includes(level) ||
    !Number.isInteger(bracket) ||
    bracket < 1 ||
    bracket > 5
  )
    return [];

  const favorites = new Set(criteria.favorites);
  const matches: Match<T>[] = [];
  for (const pod of pods) {
    const held = pod.held ?? 0;
    const openSeats = 4 - pod.confirmed - held;
    if (
      pod.blocked ||
      pod.hidden ||
      pod.cancelled ||
      pod.style !== style ||
      pod.bracket !== bracket ||
      !Number.isInteger(pod.confirmed) ||
      pod.confirmed < 0 ||
      !Number.isInteger(held) ||
      held < 0 ||
      openSeats < 1 ||
      !levels.includes(pod.level) ||
      !Number.isFinite(pod.distanceKm) ||
      pod.distanceKm < 0 ||
      pod.distanceKm > rangeKm ||
      !Number.isFinite(pod.startsAt) ||
      !Number.isFinite(pod.endsAt) ||
      pod.startsAt >= pod.endsAt ||
      pod.startsAt >= to ||
      pod.endsAt <= from
    )
      continue;

    // A learner cannot take the last seat if the table would still lack a teacher.
    const needsTeacher = style === 'teaching' && !pod.hasTeacher;
    if (needsTeacher && openSeats === 1 && teaching !== 'teacher') continue;

    const reasons = [
      'Bracket ' + bracket,
      labels[style],
      'Fits your time',
      pod.distanceKm.toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' km to venue',
      pod.level === level ? 'Same experience' : 'Table level: ' + pod.level,
    ];
    if (favorites.has(pod.venueId)) reasons.push('Preferred store');
    if (style === 'teaching') reasons.push(needsTeacher ? 'Teacher needed' : 'Teacher attending');
    matches.push({ pod, reasons, openSeats });
  }
  return matches.sort(
    ({ pod: a }, { pod: b }) =>
      Number(b.level === level) - Number(a.level === level) ||
      Number(favorites.has(b.venueId)) - Number(favorites.has(a.venueId)) ||
      b.confirmed - a.confirmed ||
      a.startsAt - b.startsAt ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export type Point = { lat: number; lon: number };

export function venueDistanceKm(origin: Point, venue: Point): number {
  for (const p of [origin, venue]) {
    if (!(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180)) throw new RangeError('Invalid point');
  }
  const rad = Math.PI / 180;
  const a =
    Math.sin(((venue.lat - origin.lat) * rad) / 2) ** 2 +
    Math.cos(origin.lat * rad) *
      Math.cos(venue.lat * rad) *
      Math.sin(((venue.lon - origin.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

// Both views consume this same result. Resolve public venues from the approved
// area directory, never from a player's location or an unmatched pod preview.
type PublicStore = Point & { id: string; area: string; name: string };
type Preview = Game & {
  id: string;
  venue: PublicStore;
  start: string;
  end: string;
  open: number;
  confirmed: number;
  hasTeacher: boolean;
};
export function venueResults<V extends PublicStore, P extends Preview>(
  area: string,
  origin: Point,
  venues: readonly V[],
  games: readonly P[],
  criteria: Criteria,
  search = '',
) {
  const query = search.trim().toLowerCase();
  const directory = new Map<string, { venue: V; distanceKm: number }>();
  for (const venue of venues) {
    if (venue.area !== area || !venue.name.toLowerCase().includes(query)) continue;
    const distanceKm = venueDistanceKm(origin, venue);
    if (distanceKm <= criteria.rangeKm) directory.set(venue.id, { venue, distanceKm });
  }
  const candidates = games.flatMap((game) => {
    const store = directory.get(game.venue.id);
    if (
      !store ||
      game.venue.area !== area ||
      store.venue.lat !== game.venue.lat ||
      store.venue.lon !== game.venue.lon
    )
      return [];
    return [
      {
        game,
        id: game.id,
        venueId: store.venue.id,
        distanceKm: store.distanceKm,
        style: game.style,
        bracket: game.bracket,
        level: game.level,
        startsAt: Date.parse(game.start),
        endsAt: Date.parse(game.end),
        confirmed: game.confirmed,
        held: 4 - game.open - game.confirmed,
        hasTeacher: game.hasTeacher,
      },
    ];
  });
  const ranked = discover(candidates, criteria);
  const byStore = new Map<string, typeof ranked>();
  for (const match of ranked) {
    const key = match.pod.venueId;
    if (!byStore.has(key)) byStore.set(key, []);
    byStore.get(key)!.push(match);
  }
  // Map insertion order preserves the highest-ranked game's priority.
  const favorites = new Set(criteria.favorites);
  const unmatched = [...directory.values()]
    .filter((x) => !byStore.has(x.venue.id))
    .sort(
      (a, b) =>
        Number(favorites.has(b.venue.id)) - Number(favorites.has(a.venue.id)) ||
        a.distanceKm - b.distanceKm ||
        a.venue.id.localeCompare(b.venue.id),
    );
  const ordered = [...[...byStore.keys()].map((id) => directory.get(id)!), ...unmatched];
  return ordered.map((store) => {
    const matches = byStore.get(store.venue.id) ?? [];
    return { ...store, matches, openSeats: matches.reduce((n, m) => n + m.openSeats, 0) };
  });
}
