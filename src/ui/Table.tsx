import React, { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import {
  Ban,
  CalendarDays,
  Check,
  Clock3,
  EyeOff,
  Flag,
  MapPin,
  MessageCircle,
  Send,
  Share2,
  Shield,
  UserRoundPlus,
  X,
} from 'lucide-react-native';
import type { Demo } from '../data/useDemo';
import { brackets, clock, dateTime, labels, levels, venues } from '../data/demo';
import { attestPlay } from '../domain/attendance';
import { Action, Avatar, Chip, Field, Row, Tool, c, s } from './kit';

type Props = { d: Demo; id: string; back: () => void; prefs: () => void };
export default function Table(props: Props) {
  // Never keep a draft, share preview or safety target across different pods.
  return <Details key={props.id} {...props} />;
}

function Details({ d, id, back, prefs }: Props) {
  const [target, inspect] = useState<string | null>(null);
  const [reporting, report] = useState(false);
  const [reason, pick] = useState('');
  const [receipt, acknowledge] = useState('');
  const [draft, compose] = useState('');
  const [preview, review] = useState(false);
  const [notice, notify] = useState('');
  const { data, online } = d;
  const pod = d.pods.find((item) => item.id === id);
  if (!pod || pod.roster.some((name) => data.hidden.includes('profile:' + name))) {
    return (
      <View style={{ gap: 16 }}>
        <Text style={s.h}>Table unavailable</Text>
        <Text style={s.muted}>This game may have ended, or a safety setting may have changed.</Text>
        <Action title="Go back" onPress={back} />
      </View>
    );
  }
  const p = pod;
  const venue = venues[p.venue]!;
  const joined = data.joined.includes(id);
  const remaining =
    d.hold?.id === id ? Math.max(0, Math.ceil((Math.min(p.endsAt, d.hold.until) - d.now) / 1000)) : 0;
  const holding = !joined && remaining > 0;
  const match = d.matches.find((m) => m.pod.id === id);
  const count = p.roster.length + (joined ? 1 : 0);
  const ready = count === 4 && (p.style !== 'teaching' || p.hasTeacher);
  const live = online && d.signed;
  const host = p.hosted ? undefined : p.roster[0];
  const player = target && target !== 'table' ? target : undefined;
  const blockTarget = player ?? host;
  const reportLabel = player ? 'Profile ' + player : 'Table ' + id;
  const confirmed = [...p.roster, ...(joined ? ['You'] : [])];
  const plan = [
    'Fourth Seat · Demo plan',
    venue.name + ' · ' + venue.address + ' · ' + venue.area,
    dateTime(p.startsAt) +
      ' – ' +
      clock(p.endsAt) +
      ' (' +
      Intl.DateTimeFormat().resolvedOptions().timeZone +
      ')',
    ['Me', ...p.roster].join(', ') + ' · ' + count + ' of 4 confirmed',
  ].join('\n');
  const saved = data.played.includes(id);
  const messages = d.messages[id] ?? [];

  function toggle(value: string) {
    inspect(value === target ? null : value);
    report(false);
    pick('');
    acknowledge('');
  }
  function act(action: 'request' | 'confirm' | 'leave') {
    notify('');
    if (!d.seat(p, action)) {
      notify('This seat changed. Check the table and try again.');
      return;
    }
    if (action === 'leave') {
      compose('');
      review(false);
      inspect(null);
      if (p.hosted) back();
    }
  }
  function leave() {
    if (!p.hosted) {
      act('leave');
      return;
    }
    Alert.alert('Cancel your game?', 'This removes your hosted table from this demo.', [
      { text: 'Keep game', style: 'cancel' },
      { text: 'Cancel game', style: 'destructive', onPress: () => act('leave') },
    ]);
  }
  function hide() {
    const value = player ? 'profile:' + player : id;
    if (holding) d.reserve(null);
    d.update({ hidden: [...new Set([...data.hidden, value])] });
    back();
  }
  function block(name: string) {
    const conflicts = data.pods.filter((item) => item.roster.includes(name)).map((item) => item.id);
    const keep = (key: string) => !conflicts.includes(key);
    const leaving = data.joined.filter((key) => !keep(key)).length;
    function apply() {
      if (d.hold && !keep(d.hold.id)) d.reserve(null);
      d.say(Object.fromEntries(Object.entries(d.messages).filter(([key]) => keep(key))));
      d.update({
        blocked: [...new Set([...data.blocked, name])],
        joined: data.joined.filter(keep),
        rsvps: data.rsvps.filter(keep),
      });
      back();
    }
    if (!leaving) {
      apply();
      return;
    }
    Alert.alert(
      'Block ' + name + ' and leave?',
      'You will leave ' +
        leaving +
        ' shared ' +
        (leaving === 1 ? 'table' : 'tables') +
        ' and lose access to their chats. Your seats may be filled.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Block and leave', style: 'destructive', onPress: apply },
      ],
    );
  }
  function submit() {
    if (!reason || !live) return;
    const record = reportLabel + ' · ' + reason;
    const index = data.reported.indexOf(record);
    if (index === -1) d.update({ reported: [...data.reported, record] });
    acknowledge(
      'Demo receipt #' +
        String(index === -1 ? data.reported.length + 1 : index + 1).padStart(3, '0') +
        ' · ' +
        reason +
        '. Saved on this device only. No moderator was contacted.',
    );
    report(false);
    pick('');
  }
  function send() {
    if (!live || !joined || !draft.trim()) return;
    d.say((old) => ({ ...old, [id]: [...(old[id] ?? []), draft.trim()].slice(-100) }));
    compose('');
  }
  function attest() {
    if (!ready || !live || saved || !joined || d.now < p.startsAt) return;
    const result = attestPlay(
      { startsAt: p.startsAt, confirmedIds: confirmed, playedIds: [] },
      'You',
      d.now,
    );
    if (result.pod.playedIds.includes('You')) d.update({ played: [...data.played, id] });
  }
  return (
    <View style={{ gap: 16 }}>
      <View style={st.stack}>
        <Text style={s.title} accessibilityRole="header">
          {p.title}
        </Text>
        <View style={s.row}>
          <CalendarDays size={18} color={c.iris} />
          <Text style={[s.body, st.flex]}>
            {dateTime(p.startsAt)} – {clock(p.endsAt)}
          </Text>
        </View>
        <View style={s.row}>
          <MapPin size={18} color={c.iris} />
          <Text style={[s.body, st.flex]}>
            {venue.name} · {venue.address}
          </Text>
        </View>
        <Text style={s.muted}>
          Bracket {p.bracket} {brackets[p.bracket - 1]} · {levels[p.level]} · Demo
        </Text>
      </View>
      {!live && (
        <Text style={[s.muted, { color: c.gold }]}>
          Offline · Last saved {dateTime(data.savedAt)}. Reconnect to change seats or see the live
          roster.
        </Text>
      )}
      <View style={s.box}>
        <View style={[s.split, { flexWrap: 'wrap' }]}>
          <Text accessibilityLiveRegion="polite" style={[s.h, { color: ready ? c.mint : c.text }]}>
            {!live
              ? 'Saved plan'
              : ready
                ? 'Ready to play'
                : holding
                  ? 'Seat on hold'
                  : joined
                    ? 'Seat confirmed'
                    : 'Take a seat'}
          </Text>
          <Text style={s.muted}>{count}/4 confirmed</Text>
        </View>
        {live && (
          <View style={st.roster}>
            {[0, 1, 2, 3].map((i) => {
              const name = p.roster[i],
                self = i === p.roster.length && (joined || holding);
              const label = name ?? (self ? 'You' : 'Open');
              const state = self && holding ? 'Held' : name || self ? 'Confirmed' : 'Available';
              const content = (
                <>
                  {name || self ? (
                    <Avatar name={name ?? 'You'} size={46} />
                  ) : (
                    <View style={st.vacant}>
                      <UserRoundPlus size={19} color={c.mint} />
                    </View>
                  )}
                  <Text style={[st.seatName, { color: !name && !self ? c.mint : c.text }]}>{label}</Text>
                  {name ? (
                    <Text style={st.seatRole}>{name === host ? 'Host' : 'Player'}</Text>
                  ) : self ? (
                    <Text style={st.seatRole}>{holding ? 'Held' : p.hosted ? 'Host' : 'Seated'}</Text>
                  ) : null}
                </>
              );
              const description =
                'Seat ' +
                (i + 1) +
                ', ' +
                label +
                (name && name === host ? ', organizer' : '') +
                ', ' +
                state;
              return name ? (
                <Pressable
                  key={i}
                  accessibilityLabel={description + '. View profile and safety options'}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: target === name }}
                  onPress={() => toggle(name)}
                  style={({ pressed }) => [
                    st.seat,
                    target === name && st.selected,
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  {content}
                </Pressable>
              ) : (
                <View key={i} accessible accessibilityLabel={description} style={st.seat}>
                  {content}
                </View>
              );
            })}
          </View>
        )}
        {holding && (
          <View style={s.row}>
            <Clock3 size={17} color={c.gold} />
            <Text style={[s.body, st.flex, { fontVariant: ['tabular-nums'], color: c.gold }]}>
              Confirm in {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
            </Text>
          </View>
        )}
        {!joined && match && (
          <Text style={s.muted}>
            {d.deck.name} · {match.reasons.slice(1, 3).join(' · ')}
          </Text>
        )}
        {joined ? (
          <Action
            id="leave-seat"
            title={p.hosted ? 'Cancel hosted game' : 'Leave seat'}
            kind="soft"
            disabled={!live}
            onPress={leave}
          />
        ) : !match ? (
          <>
            <Text style={s.muted}>This table is outside your current game preferences.</Text>
            <Action title="Check preferences" onPress={prefs} />
          </>
        ) : holding ? (
          <Action
            id="confirm-seat"
            title="Confirm seat"
            icon={Check}
            disabled={!live}
            onPress={() => act('confirm')}
          />
        ) : (
          <Action
            id="request-seat"
            title="Request seat"
            icon={UserRoundPlus}
            disabled={!live}
            onPress={() => act('request')}
          />
        )}
        {holding && (
          <Action title="Release hold" kind="bare" disabled={!live} onPress={() => d.reserve(null)} />
        )}
        {notice !== '' && (
          <Text accessibilityRole="alert" style={{ color: c.gold }}>
            {notice}
          </Text>
        )}
      </View>
      {live && (
        <>
          {target === null ? (
            <Row
              icon={Shield}
              title="Table safety"
              detail={host ? 'Report, hide or block the host' : 'Report or hide this table'}
              onPress={() => toggle('table')}
            />
          ) : (
            <View style={st.stack}>
              <View style={s.row}>
                {player ? <Avatar name={player} /> : <Shield color={c.mint} size={24} />}
                <Text style={[s.h, st.flex]}>{player ?? 'Table safety'}</Text>
                <Tool label="Close safety options" icon={X} onPress={() => toggle(target)} />
              </View>
              {player && (
                <Text style={s.muted}>
                  {player === host ? 'Organizer' : 'Player'} · {levels[p.level]} · {labels[p.style]} ·
                  Bracket {p.bracket}
                </Text>
              )}
              {reporting ? (
                <>
                  <Text style={s.body}>Why report {player ?? 'this table'}?</Text>
                  <View style={s.wrap}>
                    {['Harassment', 'Unsafe meetup', 'Spam', 'Other'].map((value) => (
                      <Chip
                        key={value}
                        title={value}
                        active={reason === value}
                        onPress={() => pick(value)}
                      />
                    ))}
                  </View>
                  <Action title="Save demo report" disabled={!reason} onPress={submit} />
                  <Action kind="bare" title="Cancel" onPress={() => report(false)} />
                </>
              ) : (
                <>
                  {receipt !== '' && (
                    <Text accessibilityLiveRegion="polite" style={[s.muted, { color: c.mint }]}>
                      {receipt}
                    </Text>
                  )}
                  <View style={s.wrap}>
                    <Action
                      kind="soft"
                      icon={Flag}
                      title={'Report ' + (player ?? 'table')}
                      onPress={() => report(true)}
                    />
                    <Action
                      kind="soft"
                      icon={EyeOff}
                      title={'Hide ' + (player ?? 'table')}
                      onPress={hide}
                    />
                    {blockTarget && (
                      <Action
                        kind="danger"
                        icon={Ban}
                        title={'Block ' + (player ? '' : 'host ') + blockTarget}
                        onPress={() => block(blockTarget)}
                      />
                    )}
                  </View>
                  <Text style={s.muted}>
                    Hiding removes matching tables from view. It does not cancel your seat.
                  </Text>
                </>
              )}
            </View>
          )}
          {joined && (
            <>
              <Row
                icon={Share2}
                title="Share my plans"
                detail="Preview the public venue, time and players"
                onPress={() => review(!preview)}
              />
              {preview && (
                <View style={s.box}>
                  <Text style={s.body} selectable>
                    {plan}
                  </Text>
                  <Text style={s.muted}>
                    This is a fictional meetup. Copies shared outside the app cannot be recalled.
                  </Text>
                  <Action
                    title="Open share sheet"
                    icon={Share2}
                    onPress={() =>
                      Share.share({ message: plan }).catch(() =>
                        notify('Could not open sharing. Try again.'),
                      )
                    }
                  />
                  <Action kind="bare" title="Close preview" onPress={() => review(false)} />
                </View>
              )}
              <View style={s.row}>
                <MessageCircle size={20} color={c.mint} />
                <Text style={s.h} accessibilityRole="header">
                  Pod chat
                </Text>
              </View>
              <Text style={s.muted}>Demo messages stay on this device for this session.</Text>
              {messages.map((text, i) => (
                <View key={i} style={st.message}>
                  <Text style={s.body}>{text}</Text>
                </View>
              ))}
              <View style={s.row}>
                <Field
                  style={st.flex}
                  value={draft}
                  maxLength={1000}
                  placeholder="Message the table"
                  onChangeText={compose}
                  returnKeyType="send"
                  onSubmitEditing={send}
                  accessibilityLabel="Pod message"
                />
                <Tool label="Send message" icon={Send} active={!!draft.trim()} onPress={send} />
              </View>
              {ready && (
                <>
                  <Text style={s.muted}>
                    {saved
                      ? 'Your demo attendance is saved. All four players must confirm play for the game to count.'
                      : d.now < p.startsAt
                        ? 'Confirm attendance once the game starts.'
                        : 'Did you play together at this table?'}
                  </Text>
                  <Action
                    title={saved ? 'Attendance saved' : 'I played this game'}
                    disabled={saved || d.now < p.startsAt}
                    kind="soft"
                    icon={Check}
                    onPress={attest}
                  />
                </>
              )}
            </>
          )}
        </>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: 8 },
  roster: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 4 },
  seat: {
    flexGrow: 1,
    flexBasis: '21%',
    minWidth: 58,
    alignItems: 'center',
    paddingVertical: 8,
    gap: 3,
    borderRadius: 15,
  },
  seatName: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  seatRole: { color: c.sub, fontSize: 13, textAlign: 'center' },
  selected: { backgroundColor: c.raised },
  vacant: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderStyle: 'dashed',
    borderColor: c.mint,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    backgroundColor: c.raised,
    borderRadius: 15,
    borderBottomRightRadius: 4,
    padding: 12,
    maxWidth: '90%',
    alignSelf: 'flex-end',
  },
});
