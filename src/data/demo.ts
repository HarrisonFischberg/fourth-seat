import type { Bracket, Candidate, Style, Level, Teaching } from '../domain/discovery';
export const venues = [
  { name: 'Lantern Games', area: 'Downtown', address: '24 Market St', distance: 1.2 },
  { name: 'The Dice Loft', area: 'River North', address: '17 River Ave', distance: 3.4 },
  { name: 'West End Cards', area: 'West End', address: '9 Park Lane', distance: 5.6 },
] as const;
export const names = venues.map((v) => v.name);
export const labels: Record<Style, string> = {
  social: 'Relaxed & social',
  battlecruiser: 'Battlecruiser',
  focused: 'Focused high power',
  cedh: 'cEDH',
  teaching: 'Teaching',
  precon: 'Precon night',
  theme: 'Theme night',
};
export const levels: Record<Level, string> = {
  learning: 'New / learning',
  casual: 'Casual',
  experienced: 'Experienced',
  competitive: 'Competitive',
};
export const brackets = ['Exhibition', 'Core', 'Upgraded', 'Optimized', 'cEDH'];
export type LocalDeck = { name: string; bracket: Bracket };
export type Preference = {
  style: Style;
  level: Level;
  teaching: Teaching;
  rangeKm: number;
  deck: number;
  favorite: number;
  when: number;
};
export type Pod = Candidate & { venue: number; roster: string[]; title: string; hosted?: boolean };
export const defaultPref: Preference = {
  style: 'social',
  level: 'casual',
  teaching: 'learner',
  rangeKm: 10,
  deck: 0,
  favorite: -1,
  when: 0,
};
export const decks: LocalDeck[] = [
  { name: 'Tidepool', bracket: 2 },
  { name: 'Wild Growth', bracket: 3 },
];
export function makePod(
  id: string,
  venue: number,
  roster: string[],
  startsAt: number,
  style: Style = 'social',
  bracket: Bracket = 2,
  level: Level = 'casual',
): Pod {
  return {
    id,
    venue,
    venueId: String(venue),
    distanceKm: venues[venue]!.distance,
    roster,
    style,
    level,
    bracket,
    title: labels[style],
    confirmed: roster.length,
    hasTeacher: style === 'teaching',
    startsAt,
    endsAt: startsAt + 3 * 3600000,
  };
}
export function fixtures(time: number) {
  const next = Math.ceil((time + 900000) / 900000) * 900000;
  return [
    makePod('A', 0, ['Mira', 'Jules', 'Kai'], next),
    makePod('B', 1, ['Ezra', 'Ivy'], next + 1800000),
    makePod('C', 2, ['Toni', 'Rae', 'Kit'], next + 3600000),
    makePod('D', 1, ['Tala', 'Zane'], next, 'teaching'),
    makePod('E', 0, ['Ali', 'Oli'], next + 3600000, 'social', 3, 'experienced'),
    makePod('F', 2, ['Nia', 'Bea'], next, 'precon'),
  ];
}
export function clock(time: number) {
  return new Date(time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
export function dateTime(time: number) {
  return (
    new Date(time).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) +
    ' · ' +
    clock(time)
  );
}
