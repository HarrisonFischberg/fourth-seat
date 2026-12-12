import { liveConfigured } from './src/live/client';
import Connected from './src/live/Connected';
import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  Settings,
  Text,
  View,
  Alert,
  Share,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  Compass,
  CalendarDays,
  UsersRound,
  UserRound,
  ChevronLeft,
  Check,
  MapPin,
  Radio,
  Layers,
  SlidersHorizontal,
  ShieldCheck,
  Plus,
  ArrowRight,
  CalendarPlus,
  Info,
  LogOut,
  Trash2,
} from 'lucide-react-native';
import { useDemo, type Demo } from './src/data/useDemo';
import { names, venues, dateTime } from './src/data/demo';
import { Action, c, s, Mark, Row, Tool, Avatar } from './src/ui/kit';
import Discover, { FieldSearch, type Screen, type Go } from './src/ui/Discover';
import { Preferences, Decks, Host } from './src/ui/Preferences';
import Groups from './src/ui/Groups';
import Table from './src/ui/Table';
import { LanternGuide, Divider } from './src/ui/Enchantment';

const tabs = [
  ['Discover', Compass],
  ['My plans', CalendarDays],
  ['Groups', UsersRound],
  ['Account', UserRound],
] as const;
const notice =
  'Fourth Seat is an independent, unofficial fan project. Wizards of the Coast does not sponsor or endorse it.';
function Welcome({ d }: { d: Demo }) {
  const [adult, confirm] = useState(false);
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <View style={s.section}>
        <View style={s.row}>
          <Mark size={42} />
          <Text style={[s.h, { fontSize: 25 }]}>Fourth Seat</Text>
        </View>
      </View>
      <LanternGuide />
      <View style={[s.section, { gap: 16 }]}>
        <Text style={s.tag}>LOCAL DEMO / 18+</Text>
        <Text style={[s.title, { fontSize: 36 }]}>Find your table.</Text>
        <Text style={s.body}>
          Choose a deck, meet three like-minded players, and save your seat at a local table.
        </Text>
        <Text style={s.muted}>Explore fictional venues and players. Your location stays private.</Text>
        <Pressable
          testID="adult"
          accessibilityRole="checkbox"
          accessibilityState={{ checked: adult }}
          onPress={() => confirm(!adult)}
          style={[s.row, { minHeight: 50 }]}
        >
          <View
            style={{
              height: 26,
              width: 26,
              borderWidth: 1,
              borderColor: adult ? c.mint : c.sub,
              backgroundColor: adult ? c.mint : c.sheet,
              borderRadius: 7,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            {adult && <Check size={19} color={c.ink} />}
          </View>
          <Text style={[s.body, { flex: 1 }]}>I’m 18 or older</Text>
        </Pressable>
        <Action
          title="Enter demo"
          icon={ArrowRight}
          id="enter-demo"
          disabled={!adult}
          onPress={() => d.sign(true)}
        />
        <Divider />
        <Text style={[s.muted, { fontSize: 13, lineHeight: 18, textAlign: 'center' }]}>{notice}</Text>
      </View>
    </ScrollView>
  );
}
function Area({ select }: { select: (v: number) => void }) {
  const [text, set] = useState('');
  const rows = venues
    .map((v, i) => ({ ...v, i }))
    .filter((v) => (v.name + ' ' + v.area).toLowerCase().includes(text.trim().toLowerCase()));
  return (
    <>
      <Text style={s.muted}>Choose a demo neighborhood or public store. Your location stays off.</Text>
      <FieldSearch value={text} onChange={set} />
      {rows.map((v) => (
        <Row key={v.i} icon={MapPin} title={v.area} detail={v.name} onPress={() => select(v.i)} />
      ))}
      {!rows.length && <Text style={s.body}>No results. Try River North.</Text>}
    </>
  );
}
function SettingsPage({ d, go, logout }: { d: Demo; go: Go; logout: () => void }) {
  return (
    <>
      <View style={s.row}>
        <Avatar name="Alex" size={58} />
        <View style={{ flex: 1 }}>
          <Text style={s.h}>Alex</Text>
          <Text style={s.muted}>Adult demo profile</Text>
        </View>
      </View>
      <Row
        title="Decks"
        detail={d.deck.name + ' · Bracket ' + d.deck.bracket}
        icon={Layers}
        onPress={() => go('Decks')}
      />
      <Row title="Game preferences" icon={SlidersHorizontal} onPress={() => go('Game preferences')} />
      <Row
        title="Map visibility"
        icon={Radio}
        detail={d.visibleUntil > d.now ? 'Temporarily visible in demo' : 'Off'}
        onPress={() => go('Visibility')}
      />
      <Row title="Privacy & safety" icon={ShieldCheck} onPress={() => go('Privacy')} />
      <Action title="Sign out & clear demo" kind="soft" icon={LogOut} onPress={logout} />
      <Text style={s.muted}>{notice}</Text>
    </>
  );
}
function Privacy({ d, logout }: { d: Demo; logout: () => void }) {
  const { hidden, blocked, reported, decks, pref } = d.data;
  return (
    <>
      <Text style={s.body}>
        This preview saves your demo choices and plans on this phone. Chat and visibility are temporary.
        No report or message is delivered to another person.
      </Text>
      <Text style={s.h}>Blocked players</Text>
      {blocked.map((n) => (
        <Row
          key={n}
          title={n}
          detail="Unblock"
          onPress={() => d.update({ blocked: blocked.filter((x) => x !== n) })}
        />
      ))}
      {!blocked.length && <Text style={s.muted}>No blocked players</Text>}
      <Text style={s.h}>Hidden</Text>
      {hidden.map((n) => (
        <Row
          key={n}
          title={n.startsWith('profile:') ? n.slice(8) : 'Table ' + n}
          detail="Restore"
          onPress={() => d.update({ hidden: hidden.filter((x) => x !== n) })}
        />
      ))}
      {!hidden.length && <Text style={s.muted}>No hidden items</Text>}
      <Text style={s.h}>Local reports</Text>
      <Text style={s.muted}>{reported.join('\n') || 'No reports'}</Text>
      <Action
        title="Export my demo data"
        kind="soft"
        onPress={() =>
          Alert.alert(
            'Export demo data?',
            'The system share sheet will receive your settings, decks, plans and safety choices.',
            [
              { text: 'Cancel' },
              {
                text: 'Preview',
                onPress: () =>
                  void Share.share({
                    message: JSON.stringify(
                      {
                        decks,
                        pref,
                        hidden,
                        blocked,
                        reported,
                        plans: d.data.joined,
                        rsvps: d.data.rsvps,
                        played: d.data.played,
                      },
                      null,
                      2,
                    ),
                  }).catch(() => d.warn('Sharing unavailable')),
              },
            ],
          )
        }
      />
      <Action kind="danger" icon={Trash2} title="Delete demo profile" onPress={logout} />
    </>
  );
}
function Phone() {
  const { width, fontScale } = useWindowDimensions();
  const pairedTabs = width / fontScale < 250;
  const d = useDemo();
  const [stack, nav] = useState<Screen[]>(['Discover']),
    [v, select] = useState(0),
    [id, setId] = useState('A'),
    [list, toggle] = useState(false);
  const page = stack[stack.length - 1]!;
  const go: Go = (screen) => nav((p) => (p[p.length - 1] === screen ? p : [...p, screen]));
  const back = () => nav((p) => (p.length > 1 ? p.slice(0, -1) : p));
  const open = (pid: string) => {
    setId(pid);
    nav((p) => [...p.filter((n) => n !== 'Host a pod' && n !== 'Table'), 'Table']);
  };
  const choose = (v: number) => {
    select(v);
    toggle(false);
  };
  const logout = () =>
    Alert.alert(
      'Clear local demo?',
      'Deck edits, groups, plans and safety choices will be erased from this phone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear demo',
          style: 'destructive',
          onPress: () => {
            void d.logout();
            nav(['Discover']);
            choose(0);
          },
        },
      ],
    );
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length === 1) return false;
      back();
      return true;
    });
    return () => listener.remove();
  }, [stack]);
  const plans = d.pods
    .filter((p) => d.data.joined.includes(p.id))
    .sort((a, b) => a.startsAt - b.startsAt);
  const visible = d.visibleUntil > d.now;
  if (!d.ready) return <ActivityIndicator style={{ flex: 1 }} color={c.mint} />;
  if (!d.signed) return <Welcome d={d} />;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {d.problem !== '' && (
        <Pressable onPress={() => d.warn('')}>
          <Text
            testID="save-problem"
            accessibilityRole="alert"
            style={[s.muted, { padding: 10, color: c.danger }]}
          >
            {d.problem} · Dismiss
          </Text>
        </Pressable>
      )}
      {!d.online && (
        <Text style={[s.muted, { padding: 10, color: c.gold }]}>
          Offline · Last saved {dateTime(d.data.savedAt)}
        </Text>
      )}
      {page !== 'Discover' && (
        <View style={[s.row, { paddingHorizontal: 18, paddingVertical: 8 }]}>
          {stack.length > 1 && <Tool label="Back" icon={ChevronLeft} onPress={back} />}
          <Text accessibilityRole="header" style={[s.title, { flex: 1 }]}>
            {page}
          </Text>
          <Text style={s.tag}>DEMO</Text>
        </View>
      )}
      <ScrollView
        key={page}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={
          page === 'Discover' ? { flexGrow: 1 } : [s.section, { paddingBottom: 60 }]
        }
      >
        {page === 'Discover' && <Discover {...{ d, go, v, choose, open, list, toggle }} />}
        {page === 'Find an area' && (
          <Area
            select={(n) => {
              choose(n);
              back();
            }}
          />
        )}
        {page === 'Game preferences' && <Preferences d={d} done={back} />}
        {page === 'Decks' && <Decks d={d} done={back} />}
        {page === 'Host a pod' && <Host d={d} venue={v} open={open} />}
        {page === 'Table' && <Table d={d} id={id} back={back} prefs={() => go('Game preferences')} />}
        {page === 'Groups' && <Groups d={d} open={open} />}
        {page === 'Account' && <SettingsPage {...{ d, go, logout }} />}
        {page === 'Privacy' && <Privacy {...{ d, logout }} />}
        {page === 'Visibility' && (
          <>
            <Radio size={46} color={c.mint} />
            <Text style={s.h}>
              {visible
                ? 'Visible for ' + Math.ceil((d.visibleUntil - d.now) / 60000) + ' more min'
                : 'Your location is private'}
            </Text>
            <Text style={s.body}>
              Show a broad area for up to two hours. Other players would see your preferred game and
              bracket. They never get your exact position.
            </Text>
            <Text style={s.muted}>Demo only. No GPS, background tracking or external sharing.</Text>
            <Text style={s.h}>{venues[v]!.area}</Text>
            <Action
              title={visible ? 'Stop showing me' : 'Show me for 2 hours'}
              disabled={!visible && !d.online}
              onPress={() => d.show(visible ? 0 : Date.now() + 7200000)}
            />
          </>
        )}
        {page === 'My plans' && (
          <>
            {d.hold && d.hold.until > d.now && (
              <Row title="Finish confirming" detail="Temporary hold" onPress={() => open(d.hold!.id)} />
            )}
            {plans.length === 0 ? (
              <>
                <CalendarPlus size={42} color={c.iris} />
                <Text style={s.h}>No confirmed games yet</Text>
                <Text style={s.muted}>Your next game will appear here when you confirm a seat.</Text>
                <Action title="Find a game" onPress={() => nav(['Discover'])} />
              </>
            ) : (
              plans.map((p) => (
                <View style={s.box} key={p.id}>
                  <Text style={s.tag}>
                    {p.confirmed === 3 ? 'READY TO PLAY' : 1 + p.confirmed + ' OF 4 CONFIRMED'}
                  </Text>
                  <Text style={s.h}>{names[p.venue]}</Text>
                  <Text style={s.body}>{dateTime(p.startsAt)}</Text>
                  <Text style={s.muted}>{venues[p.venue]!.address}</Text>
                  <Action title="Open table" kind="soft" onPress={() => open(p.id)} />
                </View>
              ))
            )}
            <Action title="Host a pod" kind="soft" icon={Plus} onPress={() => go('Host a pod')} />
          </>
        )}
      </ScrollView>
      {stack.length === 1 && (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            borderTopWidth: 1,
            borderColor: c.line,
            backgroundColor: c.bg,
            paddingTop: 6,
          }}
        >
          {tabs.map(([name, Icon]) => {
            const active = page === name;
            return (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => nav([name])}
                style={({ pressed }) => ({
                  width: pairedTabs ? '50%' : '25%',
                  flexDirection: pairedTabs ? 'row' : 'column',
                  justifyContent: 'center',
                  minHeight: 48,
                  alignItems: 'center',
                  paddingVertical: 7,
                  gap: 5,
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <Icon color={active ? c.mint : c.sub} size={23} strokeWidth={active ? 2.5 : 1.8} />
                <Text
                  style={{
                    fontSize: 12,
                    flexShrink: 1,
                    fontWeight: '600',
                    color: active ? c.mint : c.sub,
                    textAlign: 'center',
                  }}
                >
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
export default function App() {
  const AtlasFixture =
    __DEV__ && !liveConfigured && Platform.OS === 'ios' && Settings.get('atlasFixture')
      ? require('./tests/native/AtlasFixture').default
      : null;
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        {liveConfigured ? (
          <Connected />
        ) : __DEV__ ? (
          AtlasFixture ? (
            <AtlasFixture />
          ) : (
            <Phone />
          )
        ) : (
          <View style={s.section}>
            <Mark />
            <Text style={s.title}>Fourth Seat</Text>
            <Text style={s.body}>The service isn’t configured for this build.</Text>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
