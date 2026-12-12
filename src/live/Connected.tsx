import VenueAtlas from './VenueAtlas';
import DiscoveryFilters from './DiscoveryFilters';
import DeckEditor from './DeckEditor';
import { Library } from './library';
import type { Snapshot } from '../domain/offline';
import { offlineOwner, watchArea } from './client';
import { LanternGuide } from '../ui/Enchantment';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, Text, View, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { ArrowLeft, MapPin, Radio, RefreshCw } from 'lucide-react-native';
import { Action, Chip, Field, Mark, Row, Tool, c, s } from '../ui/kit';
import { startEmail, verifyEmail, currentUser, signOut, LiveError, rpc, requestId } from './client';
import * as api from './catalog';
import {
  styles,
  levels,
  type Style,
  type Level,
  type Bracket,
  type Teaching,
} from '../domain/discovery';
import { labels, levels as levelLabels, dateTime } from '../data/demo';
import LiveTable from './LiveTable';
import LiveGroups from './LiveGroups';

type TableLink = { id: string; venue: api.Venue; start: string };
type Nearby = {
  player: string;
  valid_ms: number;
  name: string;
  bracket: number;
  style: Style;
  level: Level;
  teaching: Teaching;
};
type Page = 'Welcome' | 'Verify' | 'Profile' | 'Decks' | 'Stores' | 'My plans' | 'Groups' | 'Table';
const hour = 3600000;
export default function Connected() {
  const [page, route] = useState<Page>('Welcome'),
    [profile, me] = useState<api.Profile | null>(null);
  const [email, setEmail] = useState(''),
    [code, setCode] = useState(''),
    [adult, attest] = useState(false);
  const [name, setName] = useState(''),
    [level, skill] = useState<Level>('casual'),
    [style, play] = useState<Style>('social'),
    [role, teach] = useState<Teaching>('learner');
  const [snapshot, publish] = useState<Snapshot | null>(null);
  const [library] = useState(() => new Library(publish));
  const [selected, choose] = useState<string>();
  const decks = snapshot?.decks ?? [];
  const deck = decks.find((x) => x.id === selected && !snapshot?.pending[x.id]);
  const select = (item?: api.Deck) => choose(item?.id);
  const [resumeId, resume] = useState<string>();
  const [stale, markStale] = useState(true);
  const [area, setArea] = useState<api.Area>(),
    [areas, choices] = useState<api.Area[]>([]),
    [search, query] = useState('');
  const [directoryAt, updated] = useState(0);
  const [venues, stores] = useState<api.Venue[]>([]),
    [games, setGames] = useState<api.NearbyPod[]>([]),
    [people, players] = useState<Nearby[]>([]);
  const [table, setTable] = useState<TableLink>(),
    [plans, setPlans] = useState<api.Plan[]>([]);
  const [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [active, show] = useState(AppState.currentState === 'active'),
    [online, connect] = useState(false);
  const [host, setHost] = useState<api.Venue>(),
    [delay, starts] = useState(1);
  const [visibility, until] = useState<number | null>(null),
    [counter, refresh] = useState(0);
  const lock = useRef(false);
  const update = () => refresh((x) => x + 1);
  function open(p: Page) {
    warn('');
    route(p);
    setHost(undefined);
  }
  function err(e: unknown) {
    if (
      e instanceof LiveError &&
      (e.code === 'signed_out' || e.code === 'ineligible') &&
      (profile || resumeId)
    ) {
      me(null);
      resume(undefined);
      setPlans([]);
      select(undefined);
      setTable(undefined);
      until(null);
      setArea(undefined);
      attest(false);
      open('Welcome');
      // Reauthentication may restore pending edits. Revoked access may not.
      if (e.code === 'ineligible')
        void library.clear().catch(() => warn('Unlock your device and retry clearing saved data.'));
      else library.close();
    }
    warn(e instanceof LiveError ? e.message : 'Unable to complete this action. Please retry.');
  }
  async function run(fn: () => Promise<void>) {
    if (lock.current) return false;
    lock.current = true;
    wait(true);
    warn('');
    try {
      await fn();
      return true;
    } catch (e) {
      err(e);
      return false;
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function edit(p: api.Profile) {
    me(p);
    setName(p.name);
    play(p.style);
    skill(p.level);
    teach(p.teaching);
  }
  async function sync() {
    try {
      const saved = await library.sync();
      if (!saved.decks.some((x) => x.id === selected))
        select(saved.decks.find((x) => !saved.pending[x.id]));
      return saved;
    } catch (e) {
      if (e instanceof LiveError && (e.code === 'stale_version' || e.code === 'unavailable')) {
        return library.sync();
      }
      throw e;
    }
  }
  async function load(expected?: string) {
    try {
      const p = await api.getProfile();
      if (expected && p.id !== expected) throw new LiveError('signed_out', 'Sign in again to continue.');
      await library.open(p.id);
      edit(p);
      reconnect.current = false;
      resume(undefined);
      open('Decks');
      const saved = await sync();
      open(saved.decks.length && !Object.keys(saved.pending).length ? 'Stores' : 'Decks');
      update();
    } catch (e) {
      if (e instanceof LiveError && e.code === 'ineligible') {
        me(null);
        resume(undefined);
        await library.clear();
        open('Profile');
        return;
      }
      throw e;
    }
  }
  function signOutPrompt() {
    const leave = () => void run(exit);
    if (!Object.keys(snapshot?.pending ?? {}).length) return leave();
    Alert.alert(
      'Discard unsynced edits?',
      'Signing out removes your saved library and unsynced changes from this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Discard and sign out', style: 'destructive', onPress: leave },
      ],
    );
  }
  async function exit() {
    me(null);
    setGames([]);
    players([]);
    setPlans([]);
    until(null);
    setTable(undefined);
    setArea(undefined);
    choices([]);
    resume(undefined);
    select(undefined);
    setName('');
    setCode('');
    setEmail('');
    attest(false);
    query('');
    open('Welcome');
    const [cache, auth] = await Promise.allSettled([library.clear(), signOut()]);
    if (cache.status === 'rejected')
      throw new LiveError('cleanup', 'Could not clear offline data. Unlock your device and retry.');
    if (auth.status === 'rejected') throw auth.reason;
  }
  useEffect(() => {
    const app = AppState.addEventListener('change', (a) => show(a === 'active'));
    const net = NetInfo.addEventListener((n) =>
      connect(n.isConnected === true && n.isInternetReachable !== false),
    );
    return () => {
      app.remove();
      net();
    };
  }, []);
  const reconnect = useRef(false);
  const reconnectAttempt = useRef(false);
  useEffect(() => {
    if (!active || !online) {
      reconnect.current = true;
      return;
    }
    if (busy || lock.current || (!resumeId && !profile)) return;
    if (!reconnect.current && !resumeId) return;
    reconnect.current = false;
    if (resumeId) {
      if (!reconnectAttempt.current) {
        reconnectAttempt.current = true;
        void run(() => load(resumeId));
      }
    } else if (profile) {
      void run(async () => {
        const p = await api.getProfile();
        if (p.id !== profile.id) throw new LiveError('signed_out', 'Sign in again to continue.');
        edit(p);
        await sync();
      });
    }
  }, [active, online, busy, profile, resumeId]);
  useEffect(() => {
    if (!online) reconnectAttempt.current = false;
  }, [online]);
  useEffect(() => {
    if (!active || !snapshot?.plans.length) return;
    const end = Math.min(...snapshot.plans.map((p) => Date.parse(p.end)));
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      const delay = end - Date.now();
      if (delay <= 0) void library.expire().catch(err);
      else timer = setTimeout(schedule, Math.min(2147483647, delay + 1));
    }
    schedule();
    return () => clearTimeout(timer);
  }, [active, snapshot]);
  const canRetry =
    !!snapshot &&
    Object.entries(snapshot.pending).some(([id, x]) =>
      snapshot.decks.some((d) => d.id === id && d.version === x.expected),
    );
  useEffect(() => {
    if (!active || !online || !profile || !canRetry) return;
    const timer = setInterval(() => {
      if (!lock.current) void run(syncOnly);
    }, 30000);
    return () => clearInterval(timer);
  }, [active, online, profile, canRetry, selected]);
  async function syncOnly() {
    await sync();
  }
  useEffect(() => {
    if (!visibility) return;
    const timer = setTimeout(() => until(null), Math.max(0, visibility - Date.now()));
    return () => clearTimeout(timer);
  }, [visibility]);
  useEffect(() => {
    let valid = true,
      loading = false;
    let queued = false;
    let expire: ReturnType<typeof setTimeout> | undefined;
    function previews(rows: Nearby[], begin: number) {
      clearTimeout(expire);
      if (!valid) return;
      const elapsed = performance.now() - begin;
      const current = rows.filter(
        (x) => Number.isInteger(x.valid_ms) && x.valid_ms <= 15000 && x.valid_ms > elapsed,
      );
      players(current);
      if (current.length) {
        const earliest = Math.min(...current.map((x) => x.valid_ms));
        expire = setTimeout(() => previews(current, begin), Math.ceil(earliest - elapsed));
      }
    }
    async function pull() {
      if (!valid || !profile || !active || !online) return;
      if (loading) {
        queued = true;
        return;
      }
      loading = true;
      try {
        const now = Date.now();
        if (page === 'Stores' && !area) {
          const list = await api.allAreas(search);
          if (valid) choices(list);
        }
        if (page === 'Stores' && area) {
          const begin = performance.now();
          const [v, g, p] = await Promise.all([
            api.allVenues(area.id),
            api.allNearby(area.id, now, now + 168 * hour),
            rpc<Nearby[]>('fs_presence', { area: area.id }),
          ]);
          if (valid) {
            stores(v);
            setGames(g);
            updated(now);
            previews(
              p.filter((x) => x.player !== profile.id),
              begin,
            );
          }
        }
      } catch (e) {
        if (valid) {
          setGames([]);
          players([]);
          stores([]);
          updated(0);
          clearTimeout(expire);
          err(e);
        }
      } finally {
        loading = false;
        if (queued && valid) {
          queued = false;
          void pull();
        }
      }
    }
    players([]);
    stores([]);
    updated(0);
    setGames([]);
    choices([]);
    if (!profile || !active || !online || page !== 'Stores') return;
    const unsubscribe = area ? watchArea(area.id, () => void pull()) : undefined;
    const first = setTimeout(() => void pull(), area ? 0 : 300);
    const timer = setInterval(() => void pull(), 10000);
    return () => {
      valid = false;
      clearInterval(timer);
      clearTimeout(expire);
      unsubscribe?.();
      clearTimeout(first);
    };
  }, [page, profile, area, search, active, online, counter]);
  useEffect(() => {
    markStale(true);
    setPlans([]);
    if (!profile || !online || !active) return;
    let valid = true,
      fetching = false;
    async function read() {
      if (fetching) return;
      fetching = true;
      try {
        const rows = await library.refreshPlans();
        if (valid && rows) {
          setPlans(rows.sort((a, b) => Date.parse(a.start) - Date.parse(b.start)));
          markStale(false);
        }
      } catch (e) {
        if (valid) {
          markStale(true);
          err(e);
        }
      } finally {
        fetching = false;
      }
    }
    void read();
    const timer = setInterval(() => void read(), page === 'My plans' ? 10000 : 60000);
    return () => {
      valid = false;
      clearInterval(timer);
    };
  }, [profile, online, active, counter, page]);
  const offline = !!snapshot && (!!profile || !!resumeId) && (!online || !!resumeId);
  const savedPlans = (
    <>
      <Text style={s.muted}>
        {snapshot?.plansAt
          ? 'Saved ' + new Date(snapshot.plansAt).toLocaleString() + '. Reconnect to check for changes.'
          : 'No saved plans yet.'}
      </Text>
      {!!snapshot?.plansAt && !snapshot.plans.length && (
        <Text style={s.body}>No confirmed plans saved.</Text>
      )}
      {snapshot?.plans
        .filter((p) => Date.parse(p.end) > Date.now())
        .map((p) => (
          <View key={p.id} style={s.box}>
            <Text style={s.h}>{p.venue}</Text>
            <Text style={s.body}>
              {dateTime(Date.parse(p.start))} · {p.address}
            </Text>
          </View>
        ))}
    </>
  );
  const editor = (
    <>
      {offline && !!snapshot?.decksAt && (
        <Text style={s.muted}>Saved {new Date(snapshot.decksAt).toLocaleString()}</Text>
      )}
      <DeckEditor
        decks={decks}
        selected={selected}
        pending={snapshot?.pending ?? {}}
        busy={busy}
        online={!offline && online}
        onSelect={(x) => {
          select(x);
          if (!offline) open('Stores');
        }}
        onDiscard={(id) =>
          void run(async () => {
            await library.discard(id);
          })
        }
        onSave={(name, bracket, current) =>
          run(async () => {
            if (current) {
              await library.edit(current, name, bracket);
              if (!offline && online) await sync();
            } else if (!offline && online) {
              const saved = await api.putDeck({ request: requestId(), expected: 0, name, bracket });
              await sync();
              select(saved);
              open('Stores');
            }
          })
        }
      />
    </>
  );
  const button = (title: string, fn: () => Promise<void>, disabled = false) => (
    <Action title={title} disabled={busy || disabled || !online} onPress={() => void run(fn)} />
  );
  function visit(game: TableLink) {
    setTable(game);
    open('Table');
  }
  async function visibilityChange(start: boolean) {
    const expiry = await rpc<string | null>(
      'fs_set_presence',
      start && deck && profile && area
        ? {
            area: area.id,
            deck: deck.id,
            request: requestId(),
            game_style: profile.style,
            skill: profile.level,
            teaching_role: profile.teaching,
          }
        : { area: null, request: requestId() },
    );
    until(expiry ? Date.parse(expiry) : null);
    update();
  }
  function protect(person: string, action: 'hide' | 'block' | 'report') {
    void run(async () => {
      await rpc('fs_safety', {
        person,
        action,
        request: requestId(),
        reason_text: action === 'report' ? 'Review requested by player' : null,
      });
      players([]);
      update();
      warn(action === 'report' ? 'Report received.' : 'Safety choice saved.');
    });
  }
  if (!active)
    return (
      <View style={s.section}>
        <Mark />
      </View>
    );
  if (offline)
    return (
      <ScrollView key={page} contentContainerStyle={s.section} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>Saved on this device</Text>
        <Text style={s.muted}>Live actions require a connection.</Text>
        {!!error && (
          <Text accessibilityRole="alert" style={s.body}>
            {error}
          </Text>
        )}
        <View style={s.wrap}>
          {(['My plans', 'Decks'] as const).map((tab) => (
            <Chip
              key={tab}
              title={tab}
              active={tab === 'Decks' ? page === 'Decks' : page !== 'Decks'}
              onPress={() => open(tab)}
            />
          ))}
        </View>
        {page === 'Decks' ? editor : savedPlans}
        {online && resumeId && (
          <Action title="Reconnect" disabled={busy} onPress={() => void run(() => load(resumeId))} />
        )}
        <Action title="Sign out" kind="soft" disabled={busy} onPress={signOutPrompt} />
      </ScrollView>
    );
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        key={page}
        contentContainerStyle={[s.section, { paddingBottom: 70 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.split}>
          <Mark />
          <Text style={s.h}>Fourth Seat</Text>
          {profile ? (
            <Tool
              icon={RefreshCw}
              onPress={() => {
                update();
                void run(syncOnly);
              }}
              label="Refresh"
            />
          ) : (
            <View />
          )}
        </View>
        {!online && (
          <Text style={[s.muted, { color: c.gold }]}>
            Offline. Resume a saved session to see your library.
          </Text>
        )}
        {error !== '' && (
          <Text accessibilityRole="alert" style={[s.body, { color: c.gold }]}>
            {error}
          </Text>
        )}
        {busy && <Text style={s.muted}>Working…</Text>}
        {page === 'Welcome' && (
          <>
            <LanternGuide />
            <Text style={s.title}>Find your table.</Text>
            <Text style={s.muted}>
              Sign in to meet adults at public game venues. Location sharing starts off.
            </Text>
            <Chip
              title={adult ? '✓ I’m 18 or older' : 'I’m 18 or older'}
              active={adult}
              onPress={() => attest(!adult)}
            />
            <Field
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
            />
            {button(
              'Send sign-in code',
              async () => {
                await startEmail(email);
                open('Verify');
              },
              !adult || !email.includes('@'),
            )}
            <Action
              kind="soft"
              title="Resume saved session"
              disabled={!adult || busy}
              onPress={() =>
                void run(async () => {
                  if (!online) {
                    const id = await offlineOwner();
                    if (!id) throw new LiveError('signed_out', 'Reconnect to sign in again.');
                    await library.open(id, true);
                    reconnectAttempt.current = false;
                    resume(id);
                    open('My plans');
                  } else if (await currentUser()) await load();
                  else warn('Sign in with your email to continue.');
                })
              }
            />
            <Text style={s.muted}>
              Independent fan project. Wizards of the Coast does not sponsor or endorse it.
            </Text>
          </>
        )}
        {page === 'Verify' && (
          <>
            <Text style={s.title}>Check your email</Text>
            <Field
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              placeholder="One-time code"
              autoComplete="one-time-code"
            />
            {button(
              'Verify',
              async () => {
                await verifyEmail(email, code);
                setCode('');
                await load();
              },
              !code.trim(),
            )}
            <Action title="Change email" kind="bare" onPress={() => open('Welcome')} />
          </>
        )}
        {profile && page !== 'Decks' && !!Object.keys(snapshot?.pending ?? {}).length && (
          <Action kind="soft" title="Review unsynced deck edits" onPress={() => open('Decks')} />
        )}
        {profile && page !== 'Table' && (
          <View style={s.wrap}>
            {(['Stores', 'My plans', 'Decks', 'Groups', 'Profile'] as Page[]).map((tab) => (
              <Chip title={tab} key={tab} active={page === tab} onPress={() => open(tab)} />
            ))}
          </View>
        )}
        {page === 'Profile' && (
          <>
            <Text style={s.title}>Your profile</Text>
            <Field placeholder="Display name" maxLength={40} value={name} onChangeText={setName} />
            <Text style={s.h}>Experience</Text>
            <View style={s.wrap}>
              {levels.map((l) => (
                <Chip key={l} title={levelLabels[l]} active={l === level} onPress={() => skill(l)} />
              ))}
            </View>
            <Text style={s.h}>Game style</Text>
            <View style={s.wrap}>
              {styles.map((l) => (
                <Chip key={l} title={labels[l]} active={l === style} onPress={() => play(l)} />
              ))}
            </View>
            {style === 'teaching' && (
              <View style={s.wrap}>
                {(['learner', 'teacher'] as Teaching[]).map((r) => (
                  <Chip
                    key={r}
                    title={r === 'teacher' ? 'I can teach' : 'Teach me'}
                    active={role === r}
                    onPress={() => teach(r)}
                  />
                ))}
              </View>
            )}
            {button(
              'Save profile',
              async () => {
                await api.putProfile({
                  adult,
                  request: requestId(),
                  expected: profile?.version ?? 0,
                  policy: 'v1',
                  name,
                  level,
                  style,
                  teaching: role,
                  rangeKm: profile?.rangeKm ?? 10,
                  favorites: profile?.favorites ?? [],
                });
                await load();
              },
              !name.trim(),
            )}
            {profile?.choices.map((x, i) => (
              <Action
                key={i}
                kind="soft"
                title={(x.action === 'block' ? 'Unblock player' : 'Restore hidden item') + ' ' + (i + 1)}
                onPress={() =>
                  void run(async () => {
                    await rpc('fs_safety', {
                      action: x.action === 'block' ? 'unblock' : 'restore',
                      request: requestId(),
                      ...('person' in x ? { person: x.person } : { game: x.game }),
                    });
                    edit(await api.getProfile());
                  })
                }
              />
            ))}
            <Action title="Sign out" kind="soft" disabled={busy} onPress={signOutPrompt} />
          </>
        )}
        {profile && page === 'Decks' && editor}
        {profile && page === 'Stores' && !area && (
          <>
            <Text style={s.title}>Choose a public area</Text>
            <Field placeholder="Search by area" value={search} onChangeText={query} />
            {areas.map((a) => (
              <Row
                key={a.id}
                icon={MapPin}
                title={a.label}
                detail={a.region}
                onPress={() => setArea(a)}
              />
            ))}
            {!areas.length && (
              <Text style={s.muted}>
                No participating areas shown. Only verified public venues are listed.
              </Text>
            )}
          </>
        )}
        {profile && page === 'Stores' && area && (
          <>
            <Row
              title={area.label}
              detail="Change area"
              icon={MapPin}
              onPress={() => {
                setHost(undefined);
                setArea(undefined);
              }}
            />
            {deck ? (
              <>
                <Row
                  title={deck.name + ' · Bracket ' + deck.bracket}
                  detail={labels[profile.style] + ' · Change deck'}
                  onPress={() => open('Decks')}
                />
                <DiscoveryFilters
                  profile={profile}
                  venues={venues}
                  busy={busy}
                  onSave={(rangeKm, favorites) =>
                    run(async () => {
                      const next = await api.putProfile({
                        request: requestId(),
                        expected: profile.version,
                        adult,
                        policy: profile.policy,
                        name: profile.name,
                        level: profile.level,
                        style: profile.style,
                        teaching: profile.teaching,
                        rangeKm,
                        favorites,
                      });
                      me(next);
                    })
                  }
                />
                {directoryAt ? (
                  <VenueAtlas
                    key={area.id}
                    area={area}
                    venues={venues}
                    games={games}
                    profile={profile}
                    deck={deck}
                    asOf={directoryAt}
                    visit={visit}
                    host={(v) =>
                      host?.id === v.id ? (
                        <>
                          <View style={s.wrap}>
                            {[1, 2, 4, 8].map((n) => (
                              <Chip
                                key={n}
                                active={n === delay}
                                title={'In ' + n + 'h'}
                                onPress={() => starts(n)}
                              />
                            ))}
                          </View>
                          {button(
                            'Create table and hold a seat',
                            async () => {
                              if (!deck) return;
                              const startsAt = Date.now() + delay * hour;
                              const result = await api.createPod({
                                request: requestId(),
                                venue: v.id,
                                deck: deck.id,
                                style: profile.style,
                                level: profile.level,
                                teaching: profile.teaching,
                                startsAt,
                                endsAt: startsAt + 3 * hour,
                              });
                              visit({
                                id: result.id,
                                venue: v,
                                start: new Date(startsAt).toISOString(),
                              });
                            },
                            !deck,
                          )}
                        </>
                      ) : (
                        <Action
                          kind="soft"
                          title="Host here"
                          disabled={!deck}
                          onPress={() => setHost(v)}
                        />
                      )
                    }
                  />
                ) : (
                  <Text style={s.muted}>
                    {error
                      ? 'Could not load public venues. Refresh to retry.'
                      : 'Checking public venues…'}
                  </Text>
                )}
              </>
            ) : (
              <Action title="Choose a deck" onPress={() => open('Decks')} />
            )}
            <Text style={s.h}>Players in this area</Text>
            {visibility ? (
              <Text style={s.body}>Visible until {dateTime(visibility)}</Text>
            ) : (
              <Text style={s.muted}>
                Sharing is optional. Only share your area and game preferences.
              </Text>
            )}
            {!visibility && button('Show me here for two hours', () => visibilityChange(true), !deck)}
            <Action
              kind="soft"
              icon={Radio}
              title="Stop all visibility"
              disabled={busy || !online}
              onPress={() => void run(() => visibilityChange(false))}
            />
            {people.map((person) => (
              <View style={s.box} key={person.player}>
                <Text style={s.h}>{person.name}</Text>
                <Text style={s.muted}>
                  {labels[person.style]} · Bracket {person.bracket}
                </Text>
                <View style={s.wrap}>
                  {(['hide', 'block', 'report'] as const).map((a) => (
                    <Chip
                      title={a}
                      key={a}
                      onPress={() =>
                        Alert.alert(
                          a + ' ' + person.name + '?',
                          'Apply this safety action to this profile.',
                          [
                            { text: 'Cancel' },
                            { text: 'Continue', onPress: () => protect(person.player, a) },
                          ],
                        )
                      }
                    />
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
        {profile && page === 'My plans' && (
          <>
            {stale && savedPlans}
            {!stale && !plans.length && <Text style={s.muted}>No upcoming plans shown.</Text>}
            {!stale &&
              plans.map((p) => (
                <Row
                  key={p.id}
                  title={p.venue.name}
                  detail={dateTime(Date.parse(p.start)) + ' · ' + (p.ready ? 'Ready' : p.state)}
                  onPress={() => visit(p)}
                />
              ))}
          </>
        )}
        {profile &&
          page === 'Groups' &&
          (area ? (
            <LiveGroups area={area.id} />
          ) : (
            <Action title="Choose an area" onPress={() => open('Stores')} />
          ))}
        {profile && page === 'Table' && table && (
          <>
            <Action kind="bare" title="Back to stores" icon={ArrowLeft} onPress={() => open('Stores')} />
            <Text style={s.title}>{table.venue.name}</Text>
            <Text style={s.body}>
              {dateTime(Date.parse(table.start))} · {table.venue.address}
            </Text>
            {deck ? (
              <LiveTable
                id={table.id}
                areaId={table.venue.area}
                userId={profile.id}
                deckId={deck.id}
                changed={update}
                back={() => open('Stores')}
              />
            ) : (
              <Action title="Choose a deck" onPress={() => open('Decks')} />
            )}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
