import React, { useMemo, useState } from 'react';
import { Pressable, View, Text } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Rect, Circle, Path, G, Line } from 'react-native-svg';
import {
  List,
  Map as MapIcon,
  MapPin,
  Store,
  Clock3,
  Compass,
  Star,
  ChevronRight,
  Layers,
} from 'lucide-react-native';
import { Action, Chip, Field, Row, c, s } from '../ui/kit';
import { projectAtlas } from '../domain/atlas';
import { venueResults, type Point } from '../domain/discovery';
import type { Venue, NearbyPod, Area, Profile, Deck } from './catalog';
import { labels, dateTime } from '../data/demo';

const height = 288;
const hour = 3600000;
type Result = ReturnType<typeof venueResults<Venue, NearbyPod>>[number];
function Chart({
  rows,
  origin,
  radius,
  selected,
  onPick,
}: {
  rows: Result[];
  origin: Point;
  radius: number;
  selected: string;
  onPick: (ids: string[]) => void;
}) {
  const [width, measure] = useState(0);
  const { cx, cy, pixelsPerKm, pins } = useMemo(
    () =>
      projectAtlas(
        origin,
        rows.map((r) => r.venue),
        width,
        height,
        radius,
      ),
    [rows, origin, width, radius],
  );
  const size = pixelsPerKm * radius;
  const byId = new Map(rows.map((r) => [r.venue.id, r]));
  return (
    <View
      style={{
        height,
        overflow: 'hidden',
        borderRadius: 22,
        backgroundColor: c.sheet,
        borderColor: c.line,
        borderWidth: 1,
      }}
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
    >
      {width > 52 && (
        <>
          <Svg width={width} height={height} accessible={false} pointerEvents="none">
            <Defs>
              <RadialGradient id="glade" cx="50%" cy="50%" rx="64%" ry="65%">
                <Stop offset="0" stopColor="#22504b" />
                <Stop offset="0.58" stopColor="#112e31" />
                <Stop offset="1" stopColor="#0b1b20" />
              </RadialGradient>
            </Defs>
            <Rect width={width} height={height} fill="url(#glade)" />
            <G stroke="#46726b" strokeWidth={0.7} fill="none">
              {[0.25, 0.5, 0.75, 1].map((n) => (
                <Circle
                  key={n}
                  cx={cx}
                  cy={cy}
                  r={size * n}
                  strokeDasharray={n === 1 ? undefined : '3 5'}
                />
              ))}
              {Array.from({ length: 32 }, (_, i) => {
                const theta = (i * Math.PI) / 16;
                const r = i % 4 === 0 ? 0 : size - (i % 2 ? 3 : 7);
                return (
                  <Line
                    key={i}
                    x1={cx + r * Math.sin(theta)}
                    y1={cy + r * Math.cos(theta)}
                    x2={cx + (size + 4) * Math.sin(theta)}
                    y2={cy + (size + 4) * Math.cos(theta)}
                    stroke={i % 4 === 0 ? '#41645e' : '#9d916a'}
                  />
                );
              })}
            </G>
            <Path d={`M${cx} ${cy - 14}l3 11 11 3 -11 3 -3 11 -3 -11 -11 -3 11 -3Z`} fill={c.gold} />
            <Path d="M24 13L30 32 24 27 18 32Z" fill={c.gold} />
          </Svg>
          <Text accessible={false} style={[s.tag, { position: 'absolute', left: 19, top: 34 }]}>
            N
          </Text>
          <Text
            accessible={false}
            style={[s.muted, { position: 'absolute', bottom: 10, left: 14, fontSize: 12 }]}
          >
            {radius} km
          </Text>
          {pins.map((pin) => {
            const cluster = pin.ids.length > 1;
            const active = pin.ids.includes(selected);
            const row = byId.get(pin.ids[0]!)!;
            const count = pin.ids.reduce((n, id) => n + byId.get(id)!.openSeats, 0);
            const color = active ? c.mint : count ? c.gold : c.sub;
            const ink = active ? c.ink : color;
            const title = cluster ? pin.ids.length + ' stores' : row.venue.name;
            return (
              <Pressable
                key={pin.ids[0]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={title + ', ' + count + (count === 1 ? ' open seat' : ' open seats')}
                onPress={() => onPick(pin.ids)}
                style={({ pressed }) => ({
                  position: 'absolute',
                  left: pin.x - 24,
                  top: pin.y - 24,
                  width: 48,
                  height: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <View
                  style={{
                    borderRadius: 24,
                    borderWidth: 2,
                    borderColor: color,
                    backgroundColor: active ? color : c.bg,
                    width: cluster ? 46 : 38,
                    height: cluster ? 46 : 38,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {cluster ? (
                    <>
                      <Layers size={14} color={ink} />
                      <Text
                        style={{ fontSize: 13, fontWeight: '700', color: ink }}
                        maxFontSizeMultiplier={1.2}
                      >
                        {pin.ids.length}
                      </Text>
                    </>
                  ) : (
                    <Store size={19} color={ink} />
                  )}
                </View>
              </Pressable>
            );
          })}
        </>
      )}
    </View>
  );
}
export type VenueAtlasProps = {
  area: Area;
  venues: Venue[];
  games: NearbyPod[];
  profile: Profile;
  deck: Deck;
  asOf: number;
  visit: (game: NearbyPod) => void;
  host: (venue: Venue) => React.ReactNode;
};
export default function VenueAtlas({
  area,
  venues,
  games,
  profile,
  deck,
  asOf,
  visit,
  host,
}: VenueAtlasProps) {
  const [map, setMap] = useState(true);
  const [selected, pick] = useState<string>();
  const [group, groupBy] = useState<string[]>([]);
  const [anchor, setAnchor] = useState<string>();
  const [changing, change] = useState(false);
  const [query, search] = useState('');
  const [hours, choose] = useState(24);
  const [showAll, expand] = useState(false);
  const [limit, more] = useState(12);
  const center = area.lat === null ? undefined : area;
  const chosen = venues.find((v) => v.id === anchor);
  const origin = anchor ? chosen : center;
  const rows = useMemo(
    () =>
      origin
        ? venueResults(
            area.id,
            origin,
            venues,
            games,
            {
              from: asOf,
              to: asOf + hours * hour,
              bracket: deck.bracket,
              style: profile.style,
              level: profile.level,
              teaching: profile.teaching,
              rangeKm: profile.rangeKm,
              favorites: profile.favorites,
            },
            query,
          )
        : [],
    [origin, area.id, venues, games, profile, deck.bracket, asOf, hours, query],
  );
  const visible = useMemo(
    () => (showAll ? rows : rows.filter((r) => r.matches.length)),
    [rows, showAll],
  );
  const total = visible.reduce((n, row) => n + row.matches.length, 0);
  const active = visible.find((r) => r.venue.id === selected) ?? visible[0];
  const cluster = visible.filter((row) => group.includes(row.venue.id));
  function reset() {
    pick(undefined);
    groupBy([]);
    more(12);
  }
  function chooseOrigin(id?: string) {
    setAnchor(id);
    change(false);
    search('');
    reset();
  }
  function card({ venue, distanceKm, matches }: Result) {
    return (
      <View style={s.box} key={venue.id}>
        <View style={s.row}>
          {profile.favorites.includes(venue.id) && (
            <Star color={c.gold} size={18} accessibilityLabel="Preferred store" />
          )}
          <Text style={[s.h, { flex: 1 }]}>{venue.name}</Text>
        </View>
        <Text style={s.muted}>
          {distanceKm.toFixed(1)} km · {venue.address}
        </Text>
        {!matches.length && <Text style={s.muted}>No matching tables in this time window.</Text>}
        {matches.map(({ pod, openSeats, reasons }) => (
          <Pressable
            accessibilityRole="button"
            key={pod.id}
            onPress={() => visit({ ...pod.game, venue })}
            style={({ pressed }) => ({
              gap: 7,
              borderTopColor: c.line,
              borderTopWidth: 1,
              paddingVertical: 12,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <View style={s.row}>
              <Clock3 size={16} color={c.iris} />
              <Text style={[s.body, { flex: 1, fontWeight: '600' }]}>{dateTime(pod.startsAt)}</Text>
              <ChevronRight color={c.mint} size={22} />
            </View>
            <Text style={[s.body, { color: c.mint, fontWeight: '600' }]}>
              {openSeats} open · {pod.confirmed} of 4 confirmed
            </Text>
            <Text style={s.muted}>{reasons.filter((r) => !r.endsWith('km to venue')).join(' · ')}</Text>
          </Pressable>
        ))}
        {host(venue)}
      </View>
    );
  }
  if (!origin || changing) {
    const options = venues.filter((v) => v.name.toLowerCase().includes(query.trim().toLowerCase()));
    return (
      <>
        <Text style={s.h}>Measure from a public place</Text>
        <Text style={s.muted}>Choose a reference point for distances. Your position stays private.</Text>
        {center && <Action kind="soft" title={area.label + ' center'} onPress={() => chooseOrigin()} />}
        <Field
          accessibilityLabel="Find a starting store"
          placeholder="Find a starting store"
          value={query}
          onChangeText={search}
        />
        {options.slice(0, limit).map((v) => (
          <Row key={v.id} title={v.name} detail={v.address} onPress={() => chooseOrigin(v.id)} />
        ))}
        {options.length > limit && <Action title="More stores" onPress={() => more(limit + 12)} />}
        {!options.length && (
          <Text style={s.muted}>No stores found. Try another name or change area.</Text>
        )}
        {origin && (
          <Action
            kind="bare"
            title="Cancel"
            onPress={() => {
              search('');
              change(false);
            }}
          />
        )}
      </>
    );
  }
  return (
    <>
      <View style={s.wrap}>
        {([1, 6, 24, 168] as const).map((n) => (
          <Chip
            compact
            title={n === 168 ? '7 days' : n + 'h'}
            active={n === hours}
            key={n}
            onPress={() => {
              choose(n);
              reset();
            }}
          />
        ))}
      </View>
      <View style={[s.split, s.wrap]}>
        <Text accessibilityRole="header" style={s.h}>
          {total} {total === 1 ? 'table' : 'tables'} · {visible.length}{' '}
          {visible.length === 1 ? 'store' : 'stores'}
        </Text>
        <Chip
          icon={map ? List : MapIcon}
          title={map ? 'List' : 'Map'}
          onPress={() => {
            setMap(!map);
            groupBy([]);
          }}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Change distance origin"
        style={[s.row, { minHeight: 48 }]}
        onPress={() => {
          change(true);
          search('');
        }}
      >
        <Compass size={20} color={c.gold} />
        <Text style={[s.muted, { flex: 1 }]}>
          {profile.rangeKm} km from {chosen?.name ?? area.label + ' center'} · Next{' '}
          {hours === 168 ? '7 days' : hours + 'h'}
        </Text>
        <ChevronRight size={18} color={c.sub} />
      </Pressable>
      {!!visible.length && map && (
        <>
          <Chart
            rows={visible}
            origin={origin}
            radius={profile.rangeKm}
            selected={active!.venue.id}
            onPick={(ids) => {
              groupBy(ids);
              pick(ids[0]);
            }}
          />
          {cluster.length > 1 && (
            <View style={s.box}>
              <Text style={s.h}>Choose a nearby store</Text>
              {cluster.slice(0, limit).map((r) => (
                <Row
                  icon={MapPin}
                  key={r.venue.id}
                  title={r.venue.name}
                  detail={r.openSeats + (r.openSeats === 1 ? ' open seat' : ' open seats')}
                  onPress={() => {
                    pick(r.venue.id);
                    groupBy([]);
                  }}
                />
              ))}
              {cluster.length > limit && (
                <Action title="More nearby stores" kind="soft" onPress={() => more(limit + 12)} />
              )}
            </View>
          )}
        </>
      )}
      {!visible.length && (
        <Text style={s.body}>
          No {showAll ? 'stores' : 'matching tables'} in range. Try a different time, deck or starting
          point.
        </Text>
      )}
      {map && active && cluster.length <= 1 && card(active)}
      {!map && visible.slice(0, limit).map(card)}
      {!map && visible.length > limit && (
        <Action title="Show more stores" kind="soft" onPress={() => more(limit + 12)} />
      )}
      <Chip
        title={showAll ? 'Show matches only' : 'Include stores without matches'}
        active={showAll}
        onPress={() => {
          expand(!showAll);
          reset();
        }}
      />
      <Text style={s.muted}>Updated {new Date(asOf).toLocaleTimeString()} · Public venues only</Text>
    </>
  );
}
