import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Pressable, Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {
  Ban,
  Check,
  ChevronRight,
  EyeOff,
  Flag,
  RefreshCw,
  Send,
  Shield,
  UserRoundPlus,
  X,
} from 'lucide-react-native';
import { Action, Avatar, Chip, Field, Row, Tool, c, s } from '../ui/kit';
import type { Level, Style, Teaching } from '../domain/discovery';
import { LiveError, rpc, watchArea } from './client';
import PlanShare from '../ui/PlanShare';
import type { SharePlan } from '../domain/sharePlan';
import { requestId } from './requestId';

type Props = {
  areaId: string;
  id: string;
  userId: string;
  deckId: string;
  changed: () => void;
  back: () => void;
};
type Seat = {
  position: number;
  player: string | null;
  name: string | null;
  state: 'open' | 'held' | 'confirmed' | 'unavailable';
  bracket: number | null;
  level: Level | null;
  style: Style | null;
  teaching: Teaching | null;
  holdUntil: string | null;
};
type Roster = { version: number; serverTime: string; organizer: string; ready: boolean; seats: Seat[] };
type Profile = { id: string; level: Level; teaching: Teaching };
type Message = { message_id: string; sender: string; body: string; sent_at: string };
type Snapshot = {
  roster: Roster;
  profile: Profile;
  messages: Message[];
  deadline: number;
  readAt: number;
};
const skill: Record<Level, string> = {
  learning: 'Learning',
  casual: 'Casual',
  experienced: 'Experienced',
  competitive: 'Competitive',
};
const style: Record<Style, string> = {
  social: 'Relaxed & social',
  battlecruiser: 'Battlecruiser',
  focused: 'Focused high power',
  cedh: 'cEDH',
  teaching: 'Teaching',
  precon: 'Precon night',
  theme: 'Theme night',
};
function explain(error: unknown) {
  return error instanceof LiveError
    ? error.message
    : 'Could not verify the latest state. Refresh before trying again.';
}

export default function LiveTable(props: Props) {
  return <Connected key={props.userId + ':' + props.id + ':' + props.deckId} {...props} />;
}

function Connected({ areaId, id, userId, deckId, changed, back }: Props) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState('');
  const [notice, tell] = useState('');
  const [target, select] = useState<string | null>(null);
  const [reporting, report] = useState(false);
  const [reason, pick] = useState('');
  const [draft, compose] = useState('');
  const [busy, working] = useState(false);
  const [now, tick] = useState(() => performance.now());
  const epoch = useRef(0),
    active = useRef(false),
    reading = useRef(false),
    writing = useRef(false);
  const pendingRead = useRef(false);
  const snapshot = useRef<Snapshot | null>(null);
  const pending = useRef<{ content: string; request: string } | null>(null);
  const clear = useCallback(() => {
    snapshot.current = null;
    setData(null);
    select(null);
    report(false);
    pick('');
    compose('');
    pending.current = null;
  }, []);
  // Never merge messages or roster fragments from different authorizations.
  const refresh = useCallback(async () => {
    if (!active.current || reading.current || writing.current) return;
    const ticket = ++epoch.current;
    reading.current = true;
    const begin = performance.now();
    const timeout = setTimeout(() => {
      if (ticket === epoch.current) {
        ++epoch.current;
        reading.current = false;
        clear();
        setError('The table took too long to load. Try again.');
      }
    }, 12000);
    try {
      const [roster, profile] = await Promise.all([
        rpc<Roster>('fs_roster', { game: id }),
        rpc<Profile>('fs_me'),
      ]);
      if (ticket !== epoch.current) return;
      if (profile.id !== userId || roster.seats.length !== 4)
        throw new LiveError('ineligible', 'Check your account before reopening this table.');
      const own = roster.seats.find((seat) => seat.player === userId);
      const messages = own?.state === 'confirmed' ? await rpc<Message[]>('fs_chat', { game: id }) : [];
      if (ticket !== epoch.current) return;
      if (own?.state !== 'confirmed') {
        compose('');
        pending.current = null;
      }
      const readAt = performance.now();
      if (readAt - begin > 12000) throw new Error('stale');
      // Charging the full round trip against the hold is conservative and ignores device clock skew.
      const deadline = own?.holdUntil
        ? begin + Date.parse(own.holdUntil) - Date.parse(roster.serverTime)
        : 0;
      const next = { roster, profile, messages, deadline, readAt };
      snapshot.current = next;
      setData(next);
      setError('');
      tick(readAt);
      tell((old) =>
        old === 'Checking your hold…'
          ? own?.state === 'held'
            ? ''
            : 'Your hold ended. Check for an open seat.'
          : old,
      );
    } catch (e) {
      if (ticket === epoch.current) {
        clear();
        setError(explain(e));
      }
    } finally {
      clearTimeout(timeout);
      if (ticket === epoch.current) {
        reading.current = false;
        if (pendingRead.current) {
          pendingRead.current = false;
          void refresh();
        }
      }
    }
  }, [clear, id, userId]);
  useEffect(() => {
    let foreground = AppState.currentState === 'active',
      online = false;
    let stop: (() => void) | undefined;
    function update() {
      if (foreground && online) {
        if (!active.current) {
          active.current = true;
          stop = watchArea(areaId, () => {
            if (reading.current) pendingRead.current = true;
            else void refresh();
          });
          setError('');
          void refresh();
        }
      } else {
        stop?.();
        pendingRead.current = false;
        active.current = false;
        ++epoch.current;
        reading.current = false;
        writing.current = false;
        working(false);
        clear();
        tell('');
        setError(foreground ? 'Offline. Connect to verify your seat.' : '');
      }
    }
    const app = AppState.addEventListener('change', (state) => {
      foreground = state === 'active';
      update();
    });
    const network = NetInfo.addEventListener((state) => {
      online = state.isConnected === true && state.isInternetReachable !== false;
      update();
    });
    const timer = setInterval(() => {
      if (!active.current) return;
      const state = snapshot.current;
      const time = performance.now();
      if (!state) return;
      if (state.deadline) tick(time);
      if (time - state.readAt >= 12000) {
        clear();
        setError('Your table needs a fresh connection. Try again.');
      } else if (!writing.current && state.deadline && time >= state.deadline) {
        clear();
        tell('Checking your hold…');
        void refresh();
      } else if (time - state.readAt >= 5000) void refresh();
    }, 1000);
    return () => {
      active.current = false;
      ++epoch.current;
      reading.current = false;
      stop?.();
      pendingRead.current = false;
      network();
      app.remove();
      clearInterval(timer);
    };
  }, [areaId, clear, refresh]);

  async function write(run: (request: string) => Promise<string | void>, existing?: string) {
    if (!active.current || writing.current || !snapshot.current || !data) return;
    if (snapshot.current.roster.version !== data.roster.version) {
      tell('The table changed. Review the latest seats and try again.');
      return;
    }
    const ticket = ++epoch.current;
    reading.current = false;
    writing.current = true;
    working(true);
    tell('');
    const timeout = setTimeout(() => {
      if (ticket !== epoch.current) return;
      ++epoch.current;
      writing.current = false;
      working(false);
      snapshot.current = null;
      setData(null);
      tell('The update timed out. Check the refreshed table before retrying.');
      void refresh();
    }, 12000);
    try {
      const key = existing ?? requestId();
      if (ticket !== epoch.current) return;
      const message = await run(key);
      if (ticket !== epoch.current) return;
      if (message === 'back') {
        active.current = false;
        clear();
        back();
        return;
      }
      if (message) tell(message);
    } catch (e) {
      if (ticket !== epoch.current) return;
      // A lost acknowledgement may follow a successful send. Keep the same
      // message key for a manual retry only after membership is verified again.
      if (e instanceof LiveError && (e.code === 'network' || e.code === 'rate_limited')) {
        snapshot.current = null;
        setData(null);
      } else clear();
      setError(explain(e));
      tell(explain(e));
    } finally {
      clearTimeout(timeout);
      if (ticket === epoch.current) {
        writing.current = false;
        working(false);
        if (active.current) void refresh();
      }
    }
  }
  if (!data)
    return (
      <View style={s.section}>
        <Text accessibilityLiveRegion="polite" style={s.body}>
          {error || 'Checking table access…'}
        </Text>
        {!!error && <Action title="Refresh" icon={RefreshCw} onPress={() => void refresh()} />}
        <Action title="Back" kind="bare" onPress={back} />
      </View>
    );
  const { roster, profile, messages } = data;
  const own = roster.seats.find((seat) => seat.player === userId);
  const host = roster.seats.find((seat) => seat.player === roster.organizer);
  const member = own?.state === 'confirmed';
  const holds = own?.state === 'held';
  const open = roster.seats.some((seat) => seat.state === 'open');
  const selected = roster.seats.find((seat) => target !== null && seat.player === target);
  const block = selected ?? host;
  const seconds = Math.max(0, Math.ceil((data.deadline - now) / 1000));
  const count = roster.seats.filter((seat) => seat.state === 'confirmed').length;
  function seat(action: 'request' | 'confirm' | 'leave') {
    if (action === 'confirm' && (!holds || performance.now() >= data!.deadline)) {
      void refresh();
      return;
    }
    void write(async (request) => {
      await rpc('fs_seat', {
        game: id,
        action,
        expected: roster.version,
        request,
        ...(action === 'request'
          ? {
              deck: deckId,
              game_style: host?.style,
              skill: profile.level,
              teaching_role: profile.teaching,
            }
          : {}),
      });
      if (action !== 'request') changed();
      if (action === 'leave') {
        clear();
        if (roster.organizer === userId) return 'back';
        return 'Your seat is open again.';
      }
    });
  }
  function leave() {
    if (roster.organizer !== userId) {
      seat('leave');
      return;
    }
    Alert.alert('Cancel this game?', 'Leaving as organizer cancels the table for everyone.', [
      { text: 'Keep table', style: 'cancel' },
      { text: 'Cancel game', style: 'destructive', onPress: () => seat('leave') },
    ]);
  }
  function toggle(value: string) {
    select(value === target ? null : value);
    report(false);
    pick('');
    tell('');
  }
  function safety(action: 'hide' | 'report' | 'block') {
    const person = action === 'block' ? block?.player : selected?.player;
    if ((action === 'block' || target !== 'table') && !person) return;
    const submit = () =>
      void write(async (request) => {
        const receipt = await rpc<string>('fs_safety', {
          action,
          request,
          ...(person ? { person } : { game: id }),
          ...(action === 'report' ? { reason_text: reason } : {}),
          acknowledge_leave: action === 'block',
        });
        if (action !== 'report') return 'back';
        report(false);
        pick('');
        select(null);
        return 'Report received · ' + receipt.slice(0, 8);
      });
    if (action === 'block')
      Alert.alert(
        'Block ' + block?.name + '?',
        'You will leave all shared tables and lose access to their chats. Shared games you host will be canceled.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Block and leave', style: 'destructive', onPress: submit },
        ],
      );
    else submit();
  }
  function send() {
    const content = draft.trim();
    if (!content || !member) return;
    void write(
      async (request) => {
        pending.current = { content, request };
        await rpc('fs_send', { game: id, content, request });
        if (pending.current?.request === request) {
          pending.current = null;
          compose('');
        }
      },
      pending.current?.content === content ? pending.current.request : undefined,
    );
  }
  return (
    <View style={s.section}>
      <View style={s.split}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={[s.title, roster.ready && { color: c.mint }]}
          >
            {roster.ready
              ? 'Ready to play'
              : member
                ? 'Seat confirmed'
                : holds
                  ? 'Seat on hold'
                  : 'Table roster'}
          </Text>
          <Text style={s.muted}>
            {count}/4 confirmed
            {host?.style ? ' · ' + style[host.style] + ' · Bracket ' + host.bracket : ''}
          </Text>
        </View>
        <Tool label="Refresh table" icon={RefreshCw} onPress={() => void refresh()} />
      </View>
      {!!notice && (
        <Text style={[s.body, { color: c.gold }]} accessibilityLiveRegion="polite">
          {notice}
        </Text>
      )}
      {holds && (
        <Text style={[s.body, { color: c.gold, fontVariant: ['tabular-nums'] }]}>
          Confirm in {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
        </Text>
      )}
      {!own && (
        <Action
          id="request-seat"
          icon={UserRoundPlus}
          disabled={busy || !deckId || !open || !host?.style}
          title={!open ? 'Table full' : !deckId ? 'Select a deck first' : 'Request seat'}
          onPress={() => seat('request')}
        />
      )}
      {holds && (
        <Action
          id="confirm-seat"
          title="Confirm seat"
          icon={Check}
          disabled={busy || !seconds}
          onPress={() => seat('confirm')}
        />
      )}
      {member && (
        <PlanShare
          key={roster.version}
          disabled={busy}
          load={() => rpc<SharePlan>('fs_share_plan', { game: id })}
        />
      )}
      {own && (
        <Action
          id="leave-seat"
          kind="soft"
          disabled={busy}
          title={roster.organizer === userId ? 'Cancel game' : holds ? 'Release hold' : 'Leave seat'}
          onPress={leave}
        />
      )}
      <View style={[s.box, { gap: 4 }]}>
        {roster.seats.map((seat) => {
          const person = seat.player;
          const interactive = !!person && person !== userId;
          const label =
            person === userId
              ? 'You'
              : (seat.name ?? (seat.state === 'open' ? 'Open seat' : 'Unavailable'));
          return (
            <Pressable
              key={seat.position}
              disabled={!interactive}
              accessibilityRole={interactive ? 'button' : 'text'}
              accessibilityLabel={
                'Seat ' +
                seat.position +
                ', ' +
                label +
                ', ' +
                seat.state +
                (interactive ? '. Profile and safety options' : '')
              }
              onPress={() => person && toggle(person)}
              style={({ pressed }) => [s.row, { minHeight: 56, opacity: pressed ? 0.7 : 1 }]}
            >
              {person ? (
                <Avatar name={label} />
              ) : (
                <View style={{ width: 38, alignItems: 'center' }}>
                  <UserRoundPlus size={21} color={c.sub} />
                </View>
              )}
              <View style={[s.split, { flex: 1, flexWrap: 'wrap', gap: 4 }]}>
                <Text style={[s.body, { fontWeight: '600', flexShrink: 1 }]}>
                  {label}
                  {person === roster.organizer ? ' · Host' : ''}
                </Text>
                <Text
                  style={[
                    s.muted,
                    { color: seat.state === 'confirmed' ? c.mint : c.sub, textTransform: 'capitalize' },
                  ]}
                >
                  {seat.state}
                </Text>
              </View>
              {interactive && <ChevronRight size={18} color={c.iris} />}
            </Pressable>
          );
        })}
      </View>
      {target === 'table' || selected ? (
        <View style={{ gap: 12 }}>
          <View style={s.split}>
            <Text style={[s.h, { flex: 1 }]}>{selected?.name ?? 'Table safety'}</Text>
            <Tool label="Close safety options" icon={X} onPress={() => toggle(target!)} />
          </View>
          {selected?.level && selected.style && (
            <Text style={s.muted}>
              {skill[selected.level]} · {style[selected.style]} · Bracket {selected.bracket}
            </Text>
          )}
          {reporting ? (
            <>
              <Text style={s.body}>Why are you reporting {selected?.name ?? 'this table'}?</Text>
              <View style={s.wrap}>
                {['Harassment', 'Unsafe meetup', 'Spam', 'Other'].map((option) => (
                  <Chip
                    key={option}
                    title={option}
                    active={reason === option}
                    onPress={() => pick(option)}
                  />
                ))}
              </View>
              <Action
                title="Submit report"
                disabled={busy || !reason}
                onPress={() => safety('report')}
              />
              <Action title="Cancel" kind="bare" onPress={() => report(false)} />
            </>
          ) : (
            <>
              <View style={s.wrap}>
                <Action
                  icon={Flag}
                  kind="soft"
                  disabled={busy}
                  title="Report"
                  onPress={() => report(true)}
                />
                <Action
                  icon={EyeOff}
                  kind="soft"
                  disabled={busy || !!own}
                  title="Hide"
                  onPress={() => safety('hide')}
                />
                {block?.player && block.player !== userId && (
                  <Action
                    icon={Ban}
                    kind="danger"
                    disabled={busy}
                    title={'Block ' + (selected ? '' : 'host ') + block.name}
                    onPress={() => safety('block')}
                  />
                )}
              </View>
              {own && (
                <Text style={s.muted}>Leave or release your seat before hiding a table or player.</Text>
              )}
            </>
          )}
        </View>
      ) : (
        <Row title="Table safety" icon={Shield} onPress={() => toggle('table')} />
      )}
      {member && (
        <>
          <Text style={s.h} accessibilityRole="header">
            Pod chat
          </Text>
          <Text style={s.muted}>Only confirmed players can read and send messages.</Text>
          {messages.length === 0 && (
            <Text style={s.muted}>No messages yet. Say hello to the table.</Text>
          )}
          {messages
            .slice()
            .reverse()
            .map((m) => (
              <View key={m.message_id} style={{ gap: 3 }}>
                <Text style={[s.muted, { color: m.sender === userId ? c.mint : c.iris }]}>
                  {m.sender === userId
                    ? 'You'
                    : (roster.seats.find((seat) => seat.player === m.sender)?.name ??
                      'Former player')}{' '}
                  · {new Date(m.sent_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                </Text>
                <Text style={s.body}>{m.body}</Text>
              </View>
            ))}
          <Field
            accessibilityLabel="Pod message"
            placeholder="Message the table"
            value={draft}
            editable={!busy}
            onChangeText={compose}
            returnKeyType="send"
            onSubmitEditing={send}
            maxLength={1000}
          />
          <Action icon={Send} title="Send message" disabled={busy || !draft.trim()} onPress={send} />
        </>
      )}
    </View>
  );
}
