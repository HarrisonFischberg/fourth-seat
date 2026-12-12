import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { CalendarDays, Check, ChevronRight, MapPin, Plus, Repeat2, X } from 'lucide-react-native';
import type { Demo } from '../data/useDemo';
import { readLocal, writeLocal } from '../data/local';
import { labels, makePod, venues } from '../data/demo';
import { weeklyOccurrences } from '../domain/calendar';
import { Action, Avatar, Chip, Field, Tool, c, s } from './kit';

const key = 'weekly-groups-v1';
const zone = 'America/Denver'; // All three demo venues use Mountain Time.
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
type Series = { id: string; name: string; venue: number; day: number; time: string; canceled: string[] };
const clubs: Series[] = [
  { id: 'lantern', name: 'Friday Night Crew', venue: 0, day: 5, time: '19:00', canceled: [] },
  { id: 'loft', name: 'Sunday Social', venue: 1, day: 0, time: '14:00', canceled: [] },
];
const calendar = new Intl.DateTimeFormat('en-US', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const shortDate = new Intl.DateTimeFormat('en-US', { timeZone: zone, month: 'short', day: 'numeric' });
const hour = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' });
const timeOfDay = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  hour: 'numeric',
  minute: '2-digit',
});
const localHour = (time: string) => timeOfDay.format(new Date('2000-01-01T' + time + ':00Z'));
function datesFor(group: Series, today: string) {
  const date = new Date(today + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + ((group.day - date.getUTCDay() + 7) % 7));
  return weeklyOccurrences(
    { firstDate: date.toISOString().slice(0, 10), zone, localTime: group.time, durationMinutes: 180 },
    9,
  );
}

export default function Groups({ d, open }: { d: Demo; open: (id: string) => void }) {
  const [mine, setMine] = useState<Series[]>([]);
  const [status, setStatus] = useState<'loading' | 'error' | 'ready' | 'saving'>('loading');
  const [reload, retry] = useState(0);
  const [selected, select] = useState('');
  const [chosen, pick] = useState('');
  const [creating, create] = useState(false);
  const [name, rename] = useState('');
  const [venue, locate] = useState(0);
  const [day, schedule] = useState(5);
  const [time, setTime] = useState('19:00');
  const [error, fail] = useState('');
  useEffect(() => {
    let live = true;
    setStatus('loading');
    readLocal<Series[]>(key)
      .then((value) => {
        if (live) {
          setMine(value ?? []);
          setStatus('ready');
        }
      })
      .catch(() => {
        if (live) setStatus('error');
      });
    return () => {
      live = false;
    };
  }, [reload]);
  const groups = [
    ...mine,
    ...clubs.filter((g) => !d.data.blocked.includes(g.id === 'lantern' ? 'Mira' : 'Ezra')),
  ];
  const group = groups.find((g) => g.id === selected) ?? groups[0];
  const parts = Object.fromEntries(calendar.formatToParts(d.now).map((part) => [part.type, part.value]));
  const today = [parts.year, parts.month, parts.day].join('-');
  const scheduleDates = useMemo(() => (group ? datesFor(group, today) : []), [group, today]);
  const dates = scheduleDates
    .filter((o) => o.endsAt > d.now && !group?.canceled.includes(o.localDate))
    .slice(0, 8);
  const date = dates.find((o) => o.localDate === chosen) ?? dates[0];
  const canWrite = d.online && d.signed && status === 'ready';
  const owned = mine.some((x) => x.id === group?.id);
  const id = 'weekly-' + group?.id + '-' + date?.localDate;
  const going = d.data.rsvps.includes(id);
  const joined = d.data.joined.includes(id);
  const hosts = owned ? [] : group?.id === 'lantern' ? ['Mira', 'Jules', 'Kai'] : ['Ezra', 'Ivy'];
  const attendees = hosts.filter((x) => !d.data.blocked.includes(x));
  const existing = d.data.pods.find((p) => p.id === id);
  const hidden =
    d.data.hidden.includes(id) || (existing?.roster ?? hosts).some((x) => d.data.blocked.includes(x));
  function changeClub(value: string) {
    select(value);
    pick('');
    fail('');
  }
  async function save(next: Series[]) {
    if (!canWrite) return false;
    setStatus('saving');
    fail('');
    try {
      await writeLocal(key, next);
      setMine(next);
      return true;
    } catch {
      fail('Could not save this game night. Please try again.');
      return false;
    } finally {
      setStatus('ready');
    }
  }
  async function add() {
    if (!name.trim() || !canWrite) return;
    const next = {
      id: String(Date.now()),
      name: name.trim(),
      venue,
      day,
      time,
      canceled: [] as string[],
    };
    const first = datesFor(next, today)[0]!;
    if (first.startsAt <= d.now) next.canceled.push(first.localDate);
    if (await save([next, ...mine])) {
      changeClub(next.id);
      rename('');
      create(false);
    }
  }
  function cancel(all: boolean) {
    if (!group || (!all && !date) || !owned || !canWrite) return;
    const title = all ? 'End this weekly series?' : 'Cancel ' + shortDate.format(date!.startsAt) + '?';
    Alert.alert(
      title,
      all
        ? 'All dates and tables for this group will be removed from the demo.'
        : 'Only this date and its table will be removed.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: all ? 'End series' : 'Cancel date',
          style: 'destructive',
          onPress: async () => {
            const next = all
              ? mine.filter((g) => g.id !== group.id)
              : mine.map((g) =>
                  g.id === group.id ? { ...g, canceled: [...g.canceled, date!.localDate] } : g,
                );
            if (!(await save(next))) return;
            const keep = (value: string) =>
              all ? !value.startsWith('weekly-' + group.id + '-') : value !== id;
            if (d.hold && !keep(d.hold.id)) d.reserve(null);
            d.update({
              pods: d.data.pods.filter((p) => keep(p.id)),
              rsvps: d.data.rsvps.filter(keep),
              joined: d.data.joined.filter(keep),
            });
            d.say(Object.fromEntries(Object.entries(d.messages).filter(([k]) => keep(k))));
            changeClub(all ? '' : group.id);
          },
        },
      ],
    );
  }
  function table() {
    if (!group || !date || !canWrite || hidden) return;
    const pod = existing ?? {
      ...makePod(
        id,
        group.venue,
        hosts,
        date.startsAt,
        owned ? d.pref.style : 'social',
        owned ? d.deck.bracket : 2,
        owned ? d.pref.level : 'casual',
      ),
      title: group.name,
      endsAt: date.endsAt,
      hosted: owned,
    };
    if (!existing)
      d.update({ pods: [...d.data.pods, pod], joined: owned ? [...d.data.joined, id] : d.data.joined });
    // Keep the date-specific window in view without silently changing deck or game filters.
    d.choose({ ...d.pref, when: Math.max(d.now, date.startsAt) });
    open(id);
  }
  if (status === 'loading')
    return (
      <View style={s.section}>
        <Text style={s.muted}>Loading game nights…</Text>
      </View>
    );
  if (status === 'error')
    return (
      <View style={s.section}>
        <Text style={s.body}>Could not read saved game nights.</Text>
        <Action title="Try again" onPress={() => retry((x) => x + 1)} />
      </View>
    );
  return (
    <View style={s.section}>
      <View style={s.split}>
        <Text accessibilityRole="header" style={[s.title, { flex: 1 }]}>
          {creating ? 'New game night' : 'Game nights'}
        </Text>
        <Tool
          label={creating ? 'Close new game night' : 'New game night'}
          icon={creating ? X : Plus}
          active={!creating}
          onPress={() => {
            create(!creating);
            fail('');
          }}
        />
      </View>
      {!d.online && (
        <Text accessibilityLiveRegion="polite" style={[s.muted, { color: c.gold }]}>
          Offline · Connect to change plans or open a table.
        </Text>
      )}
      {error !== '' && (
        <Text accessibilityRole="alert" style={{ color: c.danger }}>
          {error}
        </Text>
      )}
      {creating ? (
        <View style={{ gap: 14 }}>
          <Text style={s.muted}>
            Schedule a weekly three-hour game at a public venue. All changes stay in this demo.
          </Text>
          <Field
            accessibilityLabel="Group name"
            placeholder="Group name"
            maxLength={40}
            value={name}
            onChangeText={rename}
            returnKeyType="done"
          />
          <Text style={s.body}>Venue</Text>
          <View style={s.wrap}>
            {venues.map((v, i) => (
              <Chip key={v.name} title={v.name} active={i === venue} onPress={() => locate(i)} />
            ))}
          </View>
          <Text style={s.body}>Repeat every</Text>
          <View style={s.wrap}>
            {days.map((label, i) => (
              <Chip
                key={label}
                title={label.slice(0, 3)}
                active={i === day}
                onPress={() => schedule(i)}
              />
            ))}
          </View>
          <Text style={s.body}>Start time · Mountain Time</Text>
          <View style={s.wrap}>
            {['14:00', '17:00', '18:00', '19:00', '20:00'].map((t) => (
              <Chip key={t} title={localHour(t)} active={time === t} onPress={() => setTime(t)} />
            ))}
          </View>
          <Action
            title={status === 'saving' ? 'Saving…' : 'Create weekly night'}
            icon={Repeat2}
            disabled={!canWrite || !name.trim()}
            onPress={add}
          />
        </View>
      ) : (
        <>
          {group && (
            <View style={{ gap: 12 }}>
              <View style={s.wrap}>
                {groups.map((g) => (
                  <Chip
                    key={g.id}
                    title={g.name}
                    active={g.id === group.id}
                    onPress={() => changeClub(g.id)}
                  />
                ))}
              </View>
              <View style={[s.row, { marginTop: 6 }]}>
                <Repeat2 size={18} color={c.iris} />
                <Text style={[s.body, { fontWeight: '600', flex: 1 }]}>
                  {days[group.day]}s · {localHour(group.time)} MT
                </Text>
              </View>
              <View style={s.row}>
                <MapPin size={18} color={c.sub} />
                <Text style={[s.muted, { flex: 1 }]}>
                  {venues[group.venue]!.name} · {venues[group.venue]!.area}
                </Text>
              </View>
              <ScrollView
                key={group.id}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingVertical: 5 }}
              >
                {dates.map((o) => {
                  const active = date === o;
                  const attending = d.data.rsvps.includes('weekly-' + group.id + '-' + o.localDate);
                  const { month, day: num } = Object.fromEntries(
                    shortDate.formatToParts(o.startsAt).map((part) => [part.type, part.value]),
                  );
                  const color = active ? c.ink : c.text;
                  return (
                    <Pressable
                      key={o.localDate}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={shortDate.format(o.startsAt) + (attending ? ', going' : '')}
                      onPress={() => pick(o.localDate)}
                      style={({ pressed }) => ({
                        minWidth: 66,
                        paddingHorizontal: 12,
                        paddingVertical: 11,
                        alignItems: 'center',
                        borderRadius: 16,
                        backgroundColor: active ? c.mint : c.raised,
                        opacity: pressed ? 0.7 : 1,
                      })}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '600', color }}>{month}</Text>
                      <Text style={{ fontSize: 24, fontWeight: '800', color }}>{num}</Text>
                      <View style={{ height: 16 }}>
                        {attending && <Check size={16} color={color} />}
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {date ? (
                <View style={s.box}>
                  <Text style={s.h}>
                    {shortDate.format(date.startsAt)} · {hour.format(date.startsAt)} MT
                  </Text>
                  <View style={s.row}>
                    <View style={{ flexDirection: 'row' }}>
                      {attendees.map((n, i) => (
                        <View key={n} style={{ marginLeft: i ? -8 : 0 }}>
                          <Avatar name={n} size={34} />
                        </View>
                      ))}
                    </View>
                    <Text style={[s.muted, { flex: 1 }]}>
                      {[...attendees, ...(going ? ['You'] : [])].join(', ') || 'No RSVPs yet'}
                    </Text>
                  </View>
                  <Text style={s.muted}>
                    An RSVP is for this date only. Confirm a seat separately at the table.
                  </Text>
                  <Action
                    icon={going ? Check : CalendarDays}
                    title={going ? 'Going · Cancel RSVP' : 'RSVP for ' + shortDate.format(date.startsAt)}
                    kind={going ? 'soft' : 'solid'}
                    disabled={!canWrite}
                    onPress={() =>
                      d.update({
                        rsvps: going ? d.data.rsvps.filter((x) => x !== id) : [...d.data.rsvps, id],
                      })
                    }
                  />
                  {hidden ? (
                    <Text style={s.muted}>This table is unavailable.</Text>
                  ) : (
                    <>
                      {owned && !existing && (
                        <Text style={s.muted}>
                          {labels[d.pref.style]} · Bracket {d.deck.bracket} · {d.deck.name}
                        </Text>
                      )}
                      <Action
                        kind="soft"
                        title={
                          joined
                            ? 'My table'
                            : owned && !existing
                              ? 'Host and confirm my seat'
                              : 'View table'
                        }
                        icon={ChevronRight}
                        disabled={!canWrite}
                        onPress={table}
                      />
                    </>
                  )}
                </View>
              ) : (
                <Text style={s.muted}>No upcoming dates in the next eight weeks.</Text>
              )}
              {owned && (
                <View style={s.wrap}>
                  {date && (
                    <Action
                      kind="bare"
                      title="Cancel date"
                      disabled={!canWrite}
                      onPress={() => cancel(false)}
                    />
                  )}
                  <Action
                    kind="danger"
                    title="End series"
                    disabled={!canWrite}
                    onPress={() => cancel(true)}
                  />
                </View>
              )}
            </View>
          )}
          {!group && (
            <Text style={s.muted}>No weekly nights to show. Start one at a favorite store.</Text>
          )}
          <Action kind="bare" icon={Plus} title="New game night" onPress={() => create(true)} />
        </>
      )}
    </View>
  );
}
