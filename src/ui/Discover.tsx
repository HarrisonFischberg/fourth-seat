import React, { useState } from 'react';
import { Text, View, Pressable, useWindowDimensions } from 'react-native';
import {
  List,
  Map as MapIcon,
  SlidersHorizontal,
  ChevronDown,
  Clock3,
  ArrowRight,
  Radio,
  Plus,
  MapPin,
  Search,
} from 'lucide-react-native';
import CityMap from './CityMap';
import { Action, Avatar, Chip, Mark, Row, Tool, c, s } from './kit';
import type { Demo } from '../data/useDemo';
import { venues, names, clock, labels, dateTime } from '../data/demo';
export type Screen =
  | 'Discover'
  | 'My plans'
  | 'Groups'
  | 'Account'
  | 'Game preferences'
  | 'Decks'
  | 'Host a pod'
  | 'Table'
  | 'Visibility'
  | 'Find an area'
  | 'Privacy';
export type Go = (screen: Screen) => void;

export default function Discover({
  d,
  go,
  v,
  choose,
  open,
  list,
  toggle,
}: {
  d: Demo;
  go: Go;
  v: number;
  choose: (v: number) => void;
  open: (id: string) => void;
  list: boolean;
  toggle: (x: boolean) => void;
}) {
  const { height, width, fontScale } = useWindowDimensions();
  const expanded = width / fontScale < 250;
  const games = d.matches.filter((m) => m.pod.venue === v),
    first = games[0],
    p = first?.pod;
  const [query, search] = useState('');
  const visible = d.visibleUntil > d.now;
  const store = venues[v]!;
  return (
    <>
      <View style={{ gap: 12, paddingHorizontal: 18, paddingTop: 6, paddingBottom: 12 }}>
        <View style={[s.split, expanded && { flexWrap: 'wrap', justifyContent: 'flex-start' }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={store.area + ', find an area or store'}
            onPress={() => go('Find an area')}
            style={({ pressed }) => [
              s.row,
              expanded ? { width: '100%' } : { flex: 1 },
              { minHeight: 50, opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <Mark size={37} />
            <View style={{ flexShrink: 1 }}>
              <Text style={[s.tag, { fontSize: 10, letterSpacing: 1.75 }]}>FOURTH SEAT · DEMO</Text>
              <View style={[s.row, { gap: 5 }]}>
                <Text style={[s.h, { flexShrink: 1 }]}>{store.area}</Text>
                <ChevronDown size={17} color={c.sub} />
              </View>
            </View>
          </Pressable>
          <Tool
            icon={Radio}
            label={visible ? 'Manage visibility' : 'Show me on the map'}
            active={visible}
            onPress={() => go('Visibility')}
          />
          <Tool icon={Plus} label="Host a pod" onPress={() => go('Host a pod')} />
          {expanded && !list && <Chip title="List" icon={List} onPress={() => toggle(true)} />}
        </View>
        {visible && (
          <Text style={s.muted}>
            Visible in the demo · {Math.ceil((d.visibleUntil - d.now) / 60000)} min left
          </Text>
        )}
        <View style={[s.wrap, { gap: 6 }]}>
          <Chip
            compact
            title="Filters"
            icon={SlidersHorizontal}
            onPress={() => go('Game preferences')}
          />
          <Chip compact title={'Bracket ' + d.deck.bracket} active onPress={() => go('Decks')} />
          <Chip
            compact
            title={d.pref.style === 'social' ? 'Social' : labels[d.pref.style]}
            onPress={() => go('Game preferences')}
          />
          <Chip compact title={d.pref.rangeKm + ' km'} onPress={() => go('Game preferences')} />
        </View>
      </View>
      {list ? (
        <View style={s.section}>
          <View style={[s.split, s.wrap]}>
            <Text style={s.h}>Nearby stores</Text>
            <Chip icon={MapIcon} title="Map" onPress={() => toggle(false)} />
          </View>
          <FieldSearch value={query} onChange={search} />
          {venues.map((venue, i) => {
            const matches = d.matches.filter((m) => m.pod.venue === i);
            return (
              (venue.name + ' ' + venue.area).toLowerCase().includes(query.trim().toLowerCase()) && (
                <View key={i} style={s.box}>
                  <Row
                    title={venue.name}
                    detail={venue.area + ' · ' + venue.distance + ' km'}
                    icon={MapPin}
                    onPress={() => {
                      choose(i);
                      toggle(false);
                    }}
                  />
                  {matches.length ? (
                    matches.map(({ pod, openSeats }) => (
                      <Row
                        key={pod.id}
                        title={dateTime(pod.startsAt)}
                        detail={pod.title + ' · ' + openSeats + ' open'}
                        onPress={() => open(pod.id)}
                      />
                    ))
                  ) : (
                    <Text style={s.muted}>No matching tables</Text>
                  )}
                </View>
              )
            );
          })}
          {!venues.some((a) =>
            (a.name + ' ' + a.area).toLowerCase().includes(query.trim().toLowerCase()),
          ) && <Text style={s.muted}>No demo store found. Try Downtown.</Text>}
        </View>
      ) : (
        <>
          <View>
            <CityMap
              selected={v}
              onSelect={choose}
              height={Math.max(195, Math.min(400, height * (fontScale > 1.25 ? 0.27 : 0.345)))}
              venueNames={names}
            />
            {!expanded && (
              <View style={{ position: 'absolute', right: 14, top: 12 }}>
                <Chip title="List" icon={List} onPress={() => toggle(true)} />
              </View>
            )}
          </View>
          <View
            style={{
              marginTop: -14,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              backgroundColor: c.sheet,
              paddingHorizontal: 20,
              paddingBottom: 18,
              gap: 12,
              paddingTop: 17,
            }}
          >
            <View style={[s.split, s.wrap]}>
              <Text style={s.tag}>
                {first
                  ? first.openSeats === 1
                    ? '1 OPEN SEAT'
                    : first.openSeats + ' OPEN SEATS'
                  : 'PUBLIC VENUE'}
              </Text>
              {p && (
                <View style={[s.row, { gap: 6 }]}>
                  <Clock3 color={c.iris} size={16} />
                  <Text style={{ flexShrink: 1, fontWeight: '600', color: c.iris, fontSize: 15 }}>
                    {new Date(p.startsAt).toDateString() === new Date(d.now).toDateString()
                      ? 'Today'
                      : 'Tomorrow'}{' '}
                    · {clock(p.startsAt)}
                  </Text>
                </View>
              )}
            </View>
            <View style={{ gap: 3 }}>
              <Text style={s.title}>{store.name}</Text>
              <Text style={s.muted}>
                {store.address} · {store.distance} km away
              </Text>
            </View>
            {p ? (
              <>
                <View style={[s.row, { flexWrap: 'wrap', gap: 12 }]}>
                  <View style={s.row} accessibilityLabel={p.roster.join(', ')} accessible>
                    {p.roster.map((n, i) => (
                      <View key={n} style={{ marginLeft: i ? -18 : 0 }}>
                        <Avatar name={n} size={39} />
                      </View>
                    ))}
                  </View>
                  <View style={{ flex: 1, minWidth: 136 }}>
                    <Text style={[s.body, { fontWeight: '600' }]}>{p.confirmed} of 4 confirmed</Text>
                    <Text style={[s.muted, { fontSize: 14 }]}>
                      {p.title} · Bracket {p.bracket}
                    </Text>
                  </View>
                </View>
                <Action
                  title="View table"
                  id="view-table"
                  icon={ArrowRight}
                  onPress={() => open(p.id)}
                />
                {games.slice(1).map((m) => (
                  <Row
                    title={dateTime(m.pod.startsAt)}
                    detail={m.pod.title}
                    key={m.pod.id}
                    onPress={() => open(m.pod.id)}
                  />
                ))}
              </>
            ) : (
              <>
                <Text style={s.muted}>
                  No open table here fits your current search. Try another store or start your own.
                </Text>
                <Action title="Change filters" onPress={() => go('Game preferences')} />
                <Action kind="soft" title="Host here" onPress={() => go('Host a pod')} />
              </>
            )}
          </View>
        </>
      )}
    </>
  );
}
import { Field } from './kit';
export function FieldSearch({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  return (
    <Field
      accessibilityLabel="Search stores or areas"
      value={value}
      onChangeText={onChange}
      placeholder="Search stores or areas"
      clearButtonMode="while-editing"
      returnKeyType="search"
    />
  );
}
