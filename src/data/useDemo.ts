import { useState, useEffect, useRef } from 'react';
import { AppState, Platform, Settings } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { readLocal, writeLocal, clearLocal } from './local';
import { fixtures, decks, defaultPref, type Preference, type Pod, type LocalDeck } from './demo';
import { discover } from '../domain/discovery';

export type Saved = {
  decks: LocalDeck[];
  pref: Preference;
  pods: Pod[];
  joined: string[];
  hidden: string[];
  blocked: string[];
  rsvps: string[];
  savedAt: number;
  pending: boolean;
  reported: string[];
  played: string[];
};
const key = 'adult-demo-v1';
const fresh = (): Saved => ({
  decks,
  pref: defaultPref,
  pods: fixtures(Date.now()),
  joined: [],
  hidden: [],
  blocked: [],
  rsvps: [],
  reported: [],
  played: [],
  pending: false,
  savedAt: Date.now(),
});
export function useDemo() {
  const [data, set] = useState<Saved>(fresh);
  const [pref, choose] = useState(data.pref);
  const [ready, boot] = useState(false),
    [signed, sign] = useState(false);
  const [now, tick] = useState(Date.now),
    [online, connect] = useState(false);
  const [hold, reserve] = useState<{ id: string; until: number } | null>(null);
  const [visibleUntil, show] = useState(0),
    [problem, warn] = useState('');
  const [messages, say] = useState<Record<string, string[]>>({});
  const live = useRef(false);
  useEffect(() => {
    let open = true;
    (async () => {
      if (__DEV__ && Platform.OS === 'ios' && Settings.get('fixtureReset'))
        await Promise.all([clearLocal(key), clearLocal('weekly-groups-v1')]);
      const state = await readLocal<Saved>(key);
      if (open && state && state.decks.length) {
        const valid = state.pods.filter((p) => p.endsAt > Date.now());
        const next = {
          ...state,
          pods: valid.length ? valid : fixtures(Date.now()),
          joined: state.joined.filter((id) => valid.some((p) => p.id === id)),
        };
        set(next);
        choose(next.pref);
        sign(true);
      }
    })()
      .catch(() => warn('Cannot read the saved demo. You can start again.'))
      .finally(() => {
        if (open) boot(true);
      });
    const net = NetInfo.addEventListener((state) => {
      const connected = state.isConnected === true && state.isInternetReachable !== false;
      connect(connected);
      if (!connected) show(0);
    });
    const timer = setInterval(() => tick(Date.now()), 1000);
    const sub = AppState.addEventListener('change', () => tick(Date.now()));
    return () => {
      open = false;
      net();
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  useEffect(() => {
    if (!ready || !signed) return;
    live.current = true;
    writeLocal(key, data).catch(() => {
      if (live.current) warn('Could not save on this device. Keep the app open and try again.');
    });
  }, [signed, ready, data]);
  useEffect(() => {
    if (hold && hold.until <= now) reserve(null);
  }, [now, hold]);
  useEffect(() => {
    if (online && data.pending) set((d) => ({ ...d, pending: false }));
  }, [online, data.pending]);
  function update(changes: Partial<Saved>) {
    set((old) => ({ ...old, ...changes, savedAt: Date.now() }));
  }
  async function logout() {
    live.current = false;
    sign(false);
    show(0);
    reserve(null);
    say({});
    set(fresh());
    choose(defaultPref);
    try {
      await Promise.all([clearLocal(key), clearLocal('weekly-groups-v1')]);
    } catch {
      warn('Could not erase the local demo. Retry when the device is unlocked.');
    }
  }
  const pods = data.pods.filter(
    (p) =>
      p.endsAt > now &&
      !data.hidden.includes(p.id) &&
      !p.roster.some((n) => data.blocked.includes(n) || data.hidden.includes('profile:' + n)),
  );
  const deck = data.decks[pref.deck] ?? data.decks[0]!;
  const matches = discover(
    pods.filter((p) => !data.joined.includes(p.id)),
    {
      ...pref,
      bracket: deck.bracket,
      favorites: [String(pref.favorite)],
      from: pref.when > 0 ? pref.when : now,
      to: pref.when > 0 ? pref.when + 3600000 : now + 86400000,
    },
  );
  function seat(p: Pod, action: 'request' | 'confirm' | 'leave') {
    if (!online || !signed) return false;
    if (action === 'leave') {
      reserve(null);
      const clean = { ...messages };
      delete clean[p.id];
      say(clean);
      update({
        joined: data.joined.filter((x) => x !== p.id),
        pods: p.hosted ? data.pods.filter((x) => x.id !== p.id) : data.pods,
      });
      return true;
    }
    if (!matches.some((m) => m.pod.id === p.id) || p.endsAt <= Date.now()) return false;
    if (action === 'request') {
      reserve({ id: p.id, until: Date.now() + 300000 });
      return true;
    }
    if (!hold || hold.id !== p.id || hold.until <= Date.now()) return false;
    update({ joined: [...new Set([...data.joined, p.id])] });
    reserve(null);
    return true;
  }
  return {
    ready,
    signed,
    sign,
    logout,
    data,
    update,
    online,
    now,
    hold,
    reserve,
    visibleUntil,
    show,
    problem,
    warn,
    pref,
    choose,
    pods,
    deck,
    matches,
    seat,
    messages,
    say,
  };
}
export type Demo = ReturnType<typeof useDemo>;
