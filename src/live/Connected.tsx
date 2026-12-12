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
  const [deckName, nickname] = useState(''),
    [bracket, power] = useState<Bracket>(2),
    [decks, setDecks] = useState<api.Deck[]>([]),
    [deck, select] = useState<api.Deck>();
  const [area, setArea] = useState<api.Area>(),
    [areas, choices] = useState<api.Area[]>([]),
    [search, query] = useState('');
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
    warn(e instanceof LiveError ? e.message : 'Unable to complete this action. Please retry.');
  }
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    warn('');
    try {
      await fn();
    } catch (e) {
      err(e);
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
  async function load() {
    try {
      const p = await api.getProfile();
      edit(p);
      const items = (await api.listDecks()).decks;
      setDecks(items);
      select(items[0]);
      open(items.length ? 'Stores' : 'Decks');
    } catch (e) {
      if (e instanceof LiveError && e.code === 'ineligible') {
        open('Profile');
        return;
      }
      throw e;
    }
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
    setDecks([]);
    select(undefined);
    setName('');
    setCode('');
    setEmail('');
    attest(false);
    nickname('');
    query('');
    open('Welcome');
    await signOut();
  }
  useEffect(() => {
    const app = AppState.addEventListener('change', (a) => show(a === 'active'));
    const net = NetInfo.addEventListener((n) => connect(!!n.isConnected));
    return () => {
      app.remove();
      net();
    };
  }, []);
  useEffect(() => {
    if (!visibility) return;
    const timer = setTimeout(() => until(null), Math.max(0, visibility - Date.now()));
    return () => clearTimeout(timer);
  }, [visibility]);
  useEffect(() => {
    let valid = true,
      loading = false;
    async function pull() {
      if (!profile || !active || !online || loading) return;
      loading = true;
      try {
        const now = Date.now();
        if (page === 'Stores' && !area) {
          const list = await api.listAreas(search);
          if (valid) choices(list.areas);
        }
        if (page === 'Stores' && area) {
          const [v, g, p] = await Promise.all([
            api.listVenues(area.id),
            api.nearby(area.id, now, now + 24 * hour),
            rpc<Nearby[]>('fs_presence', { area: area.id }),
          ]);
          if (valid) {
            stores(v.venues);
            setGames(g.pods);
            players(p.filter((x) => x.player !== profile.id));
          }
        }
        if (page === 'My plans') {
          const result = await api.myPlans(now, now + 60 * 24 * hour);
          if (valid) setPlans(result.plans);
        }
      } catch (e) {
        if (valid) {
          setGames([]);
          players([]);
          stores([]);
          setPlans([]);
          err(e);
        }
      } finally {
        loading = false;
      }
    }
    players([]);
    stores([]);
    setGames([]);
    setPlans([]);
    choices([]);
    const first = setTimeout(() => void pull(), area ? 0 : 300);
    const timer = setInterval(() => void pull(), 10000);
    return () => {
      valid = false;
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [page, profile, area, search, active, online, counter]);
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
          {profile ? <Tool icon={RefreshCw} onPress={update} label="Refresh" /> : <View />}
        </View>
        {!online && (
          <Text style={[s.muted, { color: c.gold }]}>Offline. Reconnect to use your account.</Text>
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
              disabled={!adult || busy || !online}
              onPress={() =>
                void run(async () => {
                  if (await currentUser()) await load();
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
            <Action title="Sign out" kind="soft" disabled={busy} onPress={() => void run(exit)} />
          </>
        )}
        {profile && page === 'Decks' && (
          <>
            <Text style={s.title}>Choose a deck</Text>
            {decks.map((x) => (
              <Row
                key={x.id}
                title={x.name}
                detail={'Bracket ' + x.bracket + (deck?.id === x.id ? ' · Selected' : '')}
                onPress={() => {
                  select(x);
                  open('Stores');
                }}
              />
            ))}
            <Field
              value={deckName}
              onChangeText={nickname}
              placeholder="New deck nickname"
              maxLength={60}
            />
            <View style={s.wrap}>
              {([1, 2, 3, 4, 5] as const).map((n) => (
                <Chip key={n} title={String(n)} active={bracket === n} onPress={() => power(n)} />
              ))}
            </View>
            {button(
              'Save and select',
              async () => {
                const saved = await api.putDeck({
                  request: requestId(),
                  expected: 0,
                  name: deckName,
                  bracket,
                });
                select(saved);
                setDecks([...decks, saved]);
                nickname('');
                open('Stores');
              },
              !deckName.trim(),
            )}
          </>
        )}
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
              onPress={() => setArea(undefined)}
            />
            <Text style={s.muted}>
              {deck ? deck.name + ' · Bracket ' + deck.bracket : 'Select a deck'} ·{' '}
              {labels[profile.style]} · Next 24 hours
            </Text>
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
            {venues.map((v) => (
              <View style={s.box} key={v.id}>
                <Text style={s.h}>{v.name}</Text>
                <Text style={s.muted}>{v.address}</Text>
                {games
                  .filter(
                    (g) =>
                      g.venue.id === v.id && g.style === profile.style && g.bracket === deck?.bracket,
                  )
                  .map((g) => (
                    <Row
                      key={g.id}
                      title={dateTime(Date.parse(g.start))}
                      detail={g.open + ' open · ' + levelLabels[g.level] + ' · ' + labels[g.style]}
                      onPress={() => visit(g)}
                    />
                  ))}
                {host?.id === v.id ? (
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
                        visit({ id: result.id, venue: v, start: new Date(startsAt).toISOString() });
                      },
                      !deck,
                    )}
                  </>
                ) : (
                  <Action kind="soft" title="Host here" disabled={!deck} onPress={() => setHost(v)} />
                )}
              </View>
            ))}
          </>
        )}
        {profile && page === 'My plans' && (
          <>
            {!plans.length && <Text style={s.muted}>No upcoming plans shown.</Text>}
            {plans.map((p) => (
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
                userId={profile.id}
                deckId={deck.id}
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
