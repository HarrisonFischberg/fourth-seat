import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { CalendarPlus, Check, RefreshCw } from 'lucide-react-native';
import { Action, Chip, Field, Tool, c, s } from '../ui/kit';
import { weeklyOccurrences } from '../domain/calendar';
import { LiveError, requestId, rpc } from './client';

import { getProfile, listVenues, type Venue } from './catalog';

type Person = { player: string; name: string };
type GameNight = {
  series: string;
  title: string;
  organizer: string;
  venue: string;
  zone_name: string;
  occurrence: string;
  local_day: string;
  starts: string;
  ends: string;
  going: boolean;
  attendee_count: number;
  attendees: Person[];
};
type Snapshot = { me: string; venues: Venue[]; nights: GameNight[]; now: number; received: number };
type Mutation = { name: string; args: Record<string, unknown>; message: string };
const week = 7 * 86_400_000;

function when(night: GameNight) {
  const date = new Date(night.starts);
  try {
    return date.toLocaleString(undefined, {
      timeZone: night.zone_name,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    });
  } catch {
    return date.toUTCString();
  }
}

export default function LiveGroups({ area }: { area: string }) {
  return <Calendar key={area} area={area} />;
}

function Calendar({ area }: { area: string }) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [venueId, setVenueId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('19:00');
  const [duration, setDuration] = useState(120);
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(6);
  const [expanded, setExpanded] = useState('');
  const epoch = useRef(0),
    active = useRef(false),
    inFlight = useRef(false);
  const current = useRef<Snapshot | null>(null);
  const writing = useRef(false);
  const lastAttempt = useRef<{ signature: string; key: string } | null>(null);

  const reset = useCallback(() => {
    current.current = null;
    setData(null);
    setExpanded('');
  }, []);

  const refresh = useCallback(async () => {
    if (!active.current || inFlight.current || !area) return;
    const seq = ++epoch.current;
    inFlight.current = true;
    setError('');
    const timeout = setTimeout(() => {
      if (seq !== epoch.current) return;
      ++epoch.current;
      inFlight.current = false;
      reset();
      setError('Game nights took too long to load. Try again.');
    }, 12000);
    try {
      const [profile, first] = await Promise.all([getProfile(), listVenues(area)]);
      if (seq !== epoch.current) return;
      const now = Date.parse(first.serverTime);
      const venues = [...first.venues];
      let page = first.venues;
      while (page.length === 50) {
        const previous = page[49]!.id;
        const more = await listVenues(area, '', previous);
        if (seq !== epoch.current) return;
        page = more.venues;
        if (page.length && page[0]!.id <= previous) throw new Error('Invalid venue cursor');
        venues.push(...page);
      }
      const nights = await rpc<GameNight[]>('fs_groups', {
        area,
        from_time: new Date(now).toISOString(),
        until_time: new Date(now + 8 * week).toISOString(),
      });
      if (seq !== epoch.current) return;
      if (
        !Array.isArray(nights) ||
        nights.some(
          (n) =>
            !n?.occurrence ||
            !n.series ||
            !n.organizer ||
            typeof n.title !== 'string' ||
            !Number.isFinite(Date.parse(n.starts)) ||
            !Number.isFinite(Date.parse(n.ends)) ||
            typeof n.going !== 'boolean' ||
            !Number.isSafeInteger(n.attendee_count) ||
            !Array.isArray(n.attendees) ||
            n.attendees.some((a) => !a?.player || typeof a.name !== 'string') ||
            !venues.some((v) => v.id === n.venue && v.area === area && v.zone === n.zone_name),
        )
      ) {
        throw new Error('Unexpected schedule response');
      }
      const next = { me: profile.id, venues, nights, now, received: performance.now() };
      current.current = next;
      setData(next);
      setVenueId((old) => (venues.some((v) => v.id === old) ? old : ''));
    } catch (err) {
      if (seq !== epoch.current) return;
      reset();
      setError(
        err instanceof LiveError ? err.message : 'Could not load game nights. Refresh to try again.',
      );
    } finally {
      clearTimeout(timeout);
      if (seq === epoch.current) inFlight.current = false;
    }
  }, [area, reset]);

  useEffect(() => {
    let foreground = AppState.currentState === 'active',
      connected = false;
    function update() {
      const enabled = foreground && connected;
      if (enabled === active.current) return;
      active.current = enabled;
      setOnline(enabled);
      if (enabled) {
        void refresh();
        return;
      }
      ++epoch.current;
      inFlight.current = false;
      writing.current = false;
      setSaving(false);
      setNotice('');
      setError('');
      reset();
    }
    const app = AppState.addEventListener('change', (state) => {
      foreground = state === 'active';
      update();
    });
    const net = NetInfo.addEventListener((state) => {
      connected = state.isConnected === true && state.isInternetReachable !== false;
      update();
    });
    const timer = setInterval(() => {
      if (!active.current || !current.current) return;
      const age = performance.now() - current.current.received;
      if (age >= 35000) reset();
      if (age >= 20000) void refresh();
    }, 1000);
    return () => {
      active.current = false;
      ++epoch.current;
      inFlight.current = false;
      clearInterval(timer);
      net();
      app.remove();
    };
  }, [refresh, reset]);

  async function submit({ name, args, message }: Mutation) {
    if (!active.current || !data || writing.current) return;
    if (data !== current.current) {
      setNotice('The schedule changed. Check the date and try again.');
      return;
    }
    writing.current = true;
    const seq = ++epoch.current;
    inFlight.current = true;
    setSaving(true);
    setNotice('');
    setError('');
    const timeout = setTimeout(() => {
      if (seq !== epoch.current) return;
      ++epoch.current;
      inFlight.current = false;
      writing.current = false;
      setSaving(false);
      reset();
      setNotice('The update timed out. Check the latest dates before retrying.');
      void refresh();
    }, 12000);
    try {
      const signature = JSON.stringify([data.me, name, args]);
      const key = lastAttempt.current?.signature === signature ? lastAttempt.current.key : requestId();
      lastAttempt.current = { signature, key };
      await rpc(name, { ...args, request: key });
      if (seq !== epoch.current) return;
      lastAttempt.current = null;
      setNotice(message);
      if (name === 'fs_create_group') {
        setShowForm(false);
        setTitle('');
        setDate('');
        setSearch('');
      }
    } catch (err) {
      if (seq !== epoch.current) return;
      setNotice(err instanceof LiveError ? err.message : 'Update not verified. Check the latest dates.');
    } finally {
      clearTimeout(timeout);
      if (seq === epoch.current) {
        inFlight.current = false;
        writing.current = false;
        setSaving(false);
        reset();
        void refresh();
      }
    }
  }

  function cancel(night: GameNight, series: boolean) {
    Alert.alert(
      series ? 'End the weekly series?' : 'Cancel this date?',
      night.title +
        ' · ' +
        (series ? 'All future dates' : when(night)) +
        '\nAffected RSVPs and tables will also be canceled. This cannot be undone.',
      [
        { text: 'Keep schedule', style: 'cancel' },
        {
          text: series ? 'End series' : 'Cancel date',
          style: 'destructive',
          onPress: () =>
            void submit({
              name: 'fs_cancel_group',
              args: { series: night.series, occurrence: series ? null : night.occurrence },
              message: series ? 'Future dates canceled.' : 'Date canceled.',
            }),
        },
      ],
    );
  }

  if (!area) return <Text style={s.muted}>Choose an area to see weekly games.</Text>;
  if (!online) return <Text style={s.muted}>Connect to see game nights and manage RSVPs.</Text>;
  if (!data)
    return (
      <View style={{ gap: 10 }}>
        <Text accessibilityLiveRegion="polite" style={s.muted}>
          {error || 'Checking the schedule…'}
        </Text>
        {error ? <Action title="Try again" kind="soft" onPress={() => void refresh()} /> : null}
      </View>
    );

  const venue = data.venues.find((v) => v.id === venueId);
  const needle = search.toLowerCase().trim();
  const visible = data.nights.filter(
    (n) =>
      n.title.toLowerCase().includes(needle) ||
      data.venues
        .find((v) => v.id === n.venue)
        ?.name.toLowerCase()
        .includes(needle),
  );
  function create() {
    if (!venue || !data) return;
    if (!title.trim() || /[\u0000-\u001f]/.test(title)) {
      setNotice('Enter a game night name.');
      return;
    }
    const now = data.now + performance.now() - data.received;
    try {
      const dates = weeklyOccurrences(
        { firstDate: date.trim(), localTime: time.trim(), zone: venue.zone, durationMinutes: duration },
        8,
      );
      if (dates[0]!.startsAt <= now || dates[0]!.startsAt >= now + 8 * week) {
        setNotice('Choose a future start in the next eight weeks.');
        return;
      }
    } catch {
      setNotice('Check the date and 24-hour time. This time must exist at the venue every week.');
      return;
    }
    void submit({
      name: 'fs_create_group',
      args: {
        title: title.trim(),
        venue: venue.id,
        first_day: date.trim(),
        local_start: time.trim(),
        minutes: duration,
      },
      message: 'Weekly game night created. RSVP separately for each date.',
    });
  }

  return (
    <View style={{ gap: 14 }}>
      <View style={s.split}>
        <Text accessibilityRole="header" style={[s.h, { flex: 1 }]}>
          Weekly games
        </Text>
        <Tool label="Refresh game nights" icon={RefreshCw} onPress={() => void refresh()} />
      </View>
      <Text style={s.muted}>
        Next eight weeks in venue time. RSVP for each date, then confirm a seat separately.
      </Text>
      {saving || notice ? (
        <Text accessibilityRole="alert" style={[s.body, { color: c.gold }]}>
          {saving ? 'Updating schedule…' : notice}
        </Text>
      ) : null}
      <Action
        title={showForm ? 'Close editor' : 'Start a weekly game'}
        kind="soft"
        icon={CalendarPlus}
        disabled={saving || !data.venues.length}
        onPress={() => {
          setShowForm(!showForm);
          setNotice('');
        }}
      />
      {showForm ? (
        <View style={s.box}>
          <Text style={s.h}>Public game night</Text>
          <Field
            accessibilityLabel="Game night name"
            value={title}
            placeholder="Game night name"
            maxLength={80}
            editable={!saving}
            onChangeText={setTitle}
          />
          <Text style={s.body}>Choose a public venue</Text>
          <View style={s.wrap}>
            {data.venues.map((v) => (
              <Chip
                key={v.id}
                title={v.name}
                active={v.id === venueId}
                onPress={() => {
                  if (!saving) setVenueId(v.id);
                }}
              />
            ))}
          </View>
          {venue ? (
            <Text style={s.muted}>
              {venue.address} · {venue.zone}
            </Text>
          ) : null}
          <Text style={s.body}>First date and local start time</Text>
          <Field
            value={date}
            onChangeText={setDate}
            maxLength={10}
            editable={!saving}
            placeholder="YYYY-MM-DD"
            accessibilityLabel="First date, year dash month dash day"
            autoCorrect={false}
          />
          <Field
            value={time}
            onChangeText={setTime}
            maxLength={5}
            editable={!saving}
            placeholder="HH:mm"
            accessibilityLabel="Start time, 24 hour hours and minutes"
            autoCorrect={false}
          />
          <Text style={s.body}>Duration</Text>
          <View style={s.wrap}>
            {[60, 90, 120, 180, 240].map((m) => (
              <Chip
                key={m}
                title={m + ' min'}
                active={m === duration}
                onPress={() => {
                  if (!saving) setDuration(m);
                }}
              />
            ))}
          </View>
          <Action title="Publish weekly game" disabled={!venue || saving} onPress={create} />
        </View>
      ) : null}
      {data.nights.length > 6 || search ? (
        <Field
          value={search}
          placeholder="Find a group or venue"
          accessibilityLabel="Find a group or venue"
          onChangeText={(v) => {
            setSearch(v);
            setLimit(6);
          }}
        />
      ) : null}
      {!visible.length ? (
        <Text style={s.muted}>
          {needle
            ? 'No matches. Try a different group or venue.'
            : data.venues.length
              ? 'No dates scheduled here yet. Start a weekly game above.'
              : 'No approved venues here yet. Choose a different area.'}
        </Text>
      ) : null}
      {visible.slice(0, limit).map((night) => {
        const place = data.venues.find((v) => v.id === night.venue);
        const open = expanded === night.occurrence;
        const mine = data.me === night.organizer;
        const dateLabel = when(night);
        return (
          <View key={night.occurrence} style={s.box}>
            <Text style={s.tag}>{dateLabel}</Text>
            <Text accessibilityRole="header" style={s.h}>
              {night.title}
            </Text>
            <Text style={s.body}>{place?.name ?? 'Public venue'}</Text>
            <Text style={s.muted}>
              {night.attendee_count} going{mine ? ' · You host' : ''}
              {night.going ? ' · You’re going' : ''}
            </Text>
            <View style={s.wrap}>
              <Action
                title={night.going ? 'Cancel RSVP' : 'RSVP'}
                kind={night.going ? 'soft' : 'solid'}
                icon={night.going ? Check : undefined}
                disabled={saving}
                onPress={() =>
                  void submit({
                    name: 'fs_rsvp',
                    args: { occurrence: night.occurrence, going: !night.going },
                    message: night.going
                      ? 'RSVP canceled for ' + dateLabel
                      : 'You’re going on ' + dateLabel,
                  })
                }
              />
              <Action
                title={open ? 'Less' : 'Details'}
                kind="bare"
                onPress={() => setExpanded(open ? '' : night.occurrence)}
              />
            </View>
            {open ? (
              <>
                <Text style={s.muted}>
                  {place?.address} · {night.zone_name}
                </Text>
                <Text style={s.body}>
                  {night.attendees.length
                    ? night.attendees.map((a) => a.name).join(', ')
                    : 'No visible RSVPs yet.'}
                </Text>
                {night.attendee_count > night.attendees.length ? (
                  <Text style={s.muted}>
                    Showing the first {night.attendees.length} visible attendees.
                  </Text>
                ) : null}
                {mine ? (
                  <>
                    <Action
                      title="Cancel this date"
                      kind="danger"
                      disabled={saving}
                      onPress={() => cancel(night, false)}
                    />
                    <Action
                      title="End weekly series"
                      kind="danger"
                      disabled={saving}
                      onPress={() => cancel(night, true)}
                    />
                  </>
                ) : null}
              </>
            ) : null}
          </View>
        );
      })}
      {visible.length > limit ? (
        <Action title="More dates" kind="soft" onPress={() => setLimit((n) => n + 6)} />
      ) : null}
      {data.nights.length === 100 ? (
        <Text style={s.muted}>Showing the first 100 dates for this area.</Text>
      ) : null}
    </View>
  );
}
