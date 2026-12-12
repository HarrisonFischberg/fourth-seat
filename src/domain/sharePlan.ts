export type SharePlan = {
  version: number;
  serverTime: string;
  start: string;
  end: string;
  venue: string;
  address: string;
  zone: string;
  players: { position: number; name: string }[];
};

// Keep preview and native share on the same allowlist. Never echo a rejected
// field in errors. A profile that cannot be shared may still attend the game.
const unsafe = /[\p{C}\p{Zl}\p{Zp}]/u;

export function canShareName(name: string): boolean {
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name !== name.trim() ||
    name.length > 80 ||
    Array.from(name).length > 40 ||
    unsafe.test(name)
  )
    return false;
  const text = name.normalize('NFKC');
  // Exclude handles, phone numbers, domains, URLs and opaque IDs. Short numeric
  // suffixes are common in display names. Do not try to redact pieces of a name.
  if (!/^[\p{L}][\p{L}\p{M} ’'\-]*[\p{L}\p{M}]?(?: ?[0-9]{1,2})?$/u.test(text)) return false;
  if (/[’' -]$/u.test(text) || /[a-f0-9]{12,}/i.test(text)) return false;
  if (/^(?:id|uid|uuid|user[ -]?id|player[ -]?id|account[ -]?id)(?:[ -]|\d|$)/i.test(text)) return false;
  return !/^(?:https?|www|mailto|tel|sms)(?: |$)/i.test(text);
}

function invalid(): never {
  throw new RangeError('Check the venue, schedule and selected players before sharing.');
}

function instant(value: string): number {
  // Require a real calendar date and explicit offset. Date.parse alone silently
  // normalizes e.g. February 30 and interprets missing offsets on the device.
  if (
    typeof value !== 'string' ||
    !/^[1-9]\d{3}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?(?:Z|[+-](?:0\d|1[0-3]):[0-5]\d|[+-]14:00)$/.test(
      value,
    )
  )
    invalid();
  const ms = Date.parse(value);
  if (
    !Number.isFinite(ms) ||
    new Date(value.slice(0, 10) + 'T00:00:00Z').toISOString().slice(0, 10) !== value.slice(0, 10)
  )
    invalid();
  return ms;
}

function publicLine(value: string): string {
  if (
    typeof value !== 'string' ||
    value.length > 256 ||
    !value.trim() ||
    unsafe.test(value) ||
    /@|:\/\/|\bwww\.|\b(?:tel|sms|mailto):/i.test(value.normalize('NFKC'))
  )
    invalid();
  return value.trim();
}

function seats(players: SharePlan['players']) {
  if (!Array.isArray(players) || players.length < 1 || players.length > 4) invalid();
  const names = new Map<number, string>();
  for (const p of players) {
    if (
      !p ||
      !Number.isInteger(p.position) ||
      p.position < 1 ||
      p.position > 4 ||
      names.has(p.position) ||
      typeof p.name !== 'string' ||
      !p.name.trim() ||
      p.name.length > 80 ||
      Array.from(p.name).length > 40
    )
      invalid();
    names.set(p.position, p.name);
  }
  return names;
}

// Independent response order must not invalidate an unchanged roster. A version
// change or a change to ANY seat requires a new preview, even for omitted names.
export function samePlan(a: SharePlan, b: SharePlan): boolean {
  if (
    !a ||
    !b ||
    a.version !== b.version ||
    a.start !== b.start ||
    a.end !== b.end ||
    a.venue !== b.venue ||
    a.address !== b.address ||
    a.zone !== b.zone
  )
    return false;
  try {
    const before = seats(a.players),
      after = seats(b.players);
    return before.size === after.size && [...before].every(([i, name]) => after.get(i) === name);
  } catch {
    return false;
  }
}

export function formatPlan(plan: SharePlan, positions: readonly number[], demo = false): string {
  if (
    !plan ||
    !Number.isSafeInteger(plan.version) ||
    plan.version < 1 ||
    !Array.isArray(positions) ||
    positions.length > 4 ||
    typeof demo !== 'boolean'
  )
    invalid();
  const start = instant(plan.start),
    end = instant(plan.end);
  if (end <= start || instant(plan.serverTime) >= end) invalid();
  const names = seats(plan.players);
  const chosen = new Set<number>();
  for (const position of positions) {
    if (!names.has(position) || chosen.has(position) || !canShareName(names.get(position)!)) invalid();
    chosen.add(position);
  }
  const venue = publicLine(plan.venue),
    address = publicLine(plan.address);
  const zone = plan.zone;
  if (
    typeof zone !== 'string' ||
    zone.length > 80 ||
    !/^(?:UTC|GMT|[A-Za-z_]+(?:\/[A-Za-z0-9_+\-]+)+)$/.test(zone)
  )
    invalid();

  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  });
  const first = day.format(start),
    last = day.format(end);
  const lines = [
    demo ? 'Fourth Seat · Fictional demo plan' : 'Fourth Seat · Game plan',
    venue,
    address,
    first +
      '\n' +
      clock.format(start) +
      ' – ' +
      (first === last ? '' : '\n' + last + '\n') +
      clock.format(end),
    'Venue time · ' + zone,
  ];
  if (chosen.size)
    lines.push(
      'Players · ' +
        [...chosen]
          .sort((a, b) => a - b)
          .map((i) => names.get(i))
          .join(', '),
    );
  return lines.join('\n');
}
