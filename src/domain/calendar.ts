export type WeeklySchedule = {
  firstDate: string;
  localTime: string;
  zone: string;
  durationMinutes: number;
};
export type Occurrence = { localDate: string; startsAt: number; endsAt: number };
const day = 86_400_000;

// Treat the venue's clock as UTC temporarily. The difference between that
// reading and the real instant gives the UTC offset at the sampled instant.
function clock(format: Intl.DateTimeFormat, instant: number): number {
  const fields: Record<string, number> = {};
  for (const { type, value } of format.formatToParts(instant)) {
    if (type !== 'literal') fields[type] = Number(value);
  }
  return Date.UTC(fields.year!, fields.month! - 1, fields.day!, fields.hour!, fields.minute!);
}

export function weeklyOccurrences(schedule: WeeklySchedule, count: number): Occurrence[] {
  const { firstDate, localTime, zone, durationMinutes } = schedule;
  const first = Date.parse(firstDate + 'T' + localTime + ':00Z');
  if (
    !/^\d{4}-\d\d-\d\d$/.test(firstDate) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(localTime) ||
    !Number.isFinite(first) ||
    new Date(first).toISOString().slice(0, 10) !== firstDate ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes <= 0 ||
    !Number.isSafeInteger(durationMinutes * 60000) ||
    !Number.isInteger(count) ||
    count < 0 ||
    count > 520 ||
    !zone
  )
    throw new RangeError('Invalid weekly schedule');
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return Array.from({ length: count }, (_, week) => {
    const wall = first + week * day * 7;
    const localDate = new Date(wall).toISOString().slice(0, 10);
    // Check both offsets around a transition. Use the earlier instant on a fold.
    // A gap has no valid instant, so ask the organizer for another time.
    const offsets = new Set([wall - day, wall + day].map((t) => clock(format, t) - t));
    const options = [...offsets].map((offset) => wall - offset).filter((t) => clock(format, t) === wall);
    if (!options.length)
      throw new RangeError(localDate + ' ' + localTime + ' does not exist in ' + zone);
    const startsAt = Math.min(...options);
    const endsAt = startsAt + durationMinutes * 60_000;
    if (!Number.isFinite(new Date(endsAt).getTime())) throw new RangeError('Invalid end time');
    return { localDate, startsAt, endsAt };
  });
}

export type Rsvp = { occurrenceId: string; playerId: string };
export function setRsvp(list: readonly Rsvp[], entry: Rsvp, going: boolean): Rsvp[] {
  const remaining = list.filter(
    (r) => r.playerId !== entry.playerId || r.occurrenceId !== entry.occurrenceId,
  );
  if (going) remaining.push({ ...entry });
  return remaining;
}
