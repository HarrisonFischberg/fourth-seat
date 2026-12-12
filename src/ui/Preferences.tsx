import React, { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Layers3,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Store,
  Trash2,
  UsersRound,
  type LucideIcon,
} from 'lucide-react-native';
import {
  brackets,
  clock,
  dateTime,
  labels,
  levels,
  makePod,
  venues,
  type LocalDeck,
  type Preference,
} from '../data/demo';
import type { Demo } from '../data/useDemo';
import { levels as experience, styles as playStyles, type Bracket } from '../domain/discovery';
import { Action, Chip as KitChip, Field, Tool, c, s } from './kit';

function Chip(props: React.ComponentProps<typeof KitChip>) {
  return <KitChip {...props} icon={props.active ? Check : undefined} />;
}

type Page = { d: Demo; done: () => void };
type Draft = { d: Demo; value: Preference; change: (patch: Partial<Preference>) => void };
const quarter = 15 * 60_000;
const hour = 4 * quarter;
const teaching = { learner: 'Teach me', teacher: 'I can teach', either: 'Either role' };
const power = (deck: LocalDeck) => `Bracket ${deck.bracket} · ${brackets[deck.bracket - 1]}`;
const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

function Heading({ title, Icon }: { title: string; Icon?: LucideIcon }) {
  return (
    <View style={[s.row, st.section]}>
      {Icon && <Icon size={20} color={c.iris} />}
      <Text accessibilityRole="header" style={[s.body, st.heading]}>
        {title}
      </Text>
    </View>
  );
}

function DeckChoice({
  item,
  selected,
  select,
}: {
  item: LocalDeck;
  selected: boolean;
  select: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={item.name + ', ' + power(item)}
      onPress={select}
      style={({ pressed }) => [s.row, st.choice, selected && st.chosen, pressed && st.pressed]}
    >
      <View style={[st.badge, { backgroundColor: selected ? c.mint : c.raised }]}>
        <Text style={[s.h, { color: selected ? c.ink : c.iris }]}>{item.bracket}</Text>
      </View>
      <View style={st.flex}>
        <Text style={[s.body, { fontWeight: '700' }]}>{item.name}</Text>
        <Text style={s.muted}>{power(item)}</Text>
      </View>
      {selected && <Check size={21} color={c.mint} />}
    </Pressable>
  );
}

function Intent({ d, value, change }: Draft) {
  return (
    <>
      <Heading title="Deck to bring" Icon={Layers3} />
      <View style={st.group} accessibilityRole="radiogroup">
        {d.data.decks.map((item, i) => (
          <DeckChoice
            key={i}
            item={item}
            selected={value.deck === i}
            select={() => change({ deck: i })}
          />
        ))}
      </View>
      <Heading title="Game style" Icon={UsersRound} />
      <View style={s.wrap}>
        {playStyles.map((style) => (
          <Chip
            key={style}
            title={labels[style]}
            active={value.style === style}
            onPress={() => change({ style })}
          />
        ))}
      </View>
      {value.style === 'battlecruiser' && (
        <Text style={s.muted}>Slower games with big, splashy plays.</Text>
      )}
      {value.style === 'teaching' && (
        <>
          <Heading title="Your role" Icon={BookOpen} />
          <View style={s.wrap}>
            {(['learner', 'teacher', 'either'] as const).map((role) => (
              <Chip
                key={role}
                title={teaching[role]}
                active={value.teaching === role}
                onPress={() => change({ teaching: role })}
              />
            ))}
          </View>
        </>
      )}
      <Heading title="Your experience" />
      <View style={s.wrap}>
        {experience.map((level) => (
          <Chip
            key={level}
            title={levels[level]}
            active={value.level === level}
            onPress={() => change({ level })}
          />
        ))}
      </View>
    </>
  );
}

function Step({
  value,
  prev,
  next,
  decrement,
  increment,
}: {
  value: string;
  prev: string;
  next: string;
  decrement: () => void;
  increment: () => void;
}) {
  return (
    <View style={s.split}>
      <Tool label={prev} icon={ChevronLeft} onPress={decrement} />
      <Text style={[s.body, st.step]} accessibilityLiveRegion="polite">
        {value}
      </Text>
      <Tool label={next} icon={ChevronRight} onPress={increment} />
    </View>
  );
}

// A zero timestamp is a rolling 24-hour search. -1 stays local to the editor
// so a "now" choice uses the time the player actually submits the form.
function When({
  when,
  now,
  set,
  host = false,
}: {
  when: number;
  now: number;
  set: (time: number) => void;
  host?: boolean;
}) {
  const [custom, showCustom] = useState(when > 0);
  const upcoming = Math.ceil((now + hour) / quarter) * quarter;
  function pick(time: number, edit = false) {
    showCustom(edit);
    set(time);
  }
  function moveDay(days: number) {
    const next = new Date(when);
    next.setDate(next.getDate() + days);
    set(next.getTime());
  }
  return (
    <>
      <Heading title={host ? 'Start time' : 'When can you play?'} Icon={Clock3} />
      <View style={s.wrap}>
        {!host && <Chip title="Next 24 hours" active={when === 0} onPress={() => pick(0)} />}
        <Chip title="Now" active={when === -1} onPress={() => pick(-1)} />
        {sameDay(upcoming, now) && (
          <Chip title="Later today" active={when > 0 && !custom} onPress={() => pick(upcoming)} />
        )}
        <Chip
          title="Set a time"
          active={custom}
          onPress={() => pick(when > 0 ? when : upcoming, true)}
        />
      </View>
      {custom && (
        <View style={s.box}>
          <Step
            value={new Date(when).toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
            prev="Previous day"
            next="Next day"
            decrement={() => moveDay(-1)}
            increment={() => moveDay(1)}
          />
          <Step
            value={clock(when)}
            prev="15 minutes earlier"
            next="15 minutes later"
            decrement={() => set(when - quarter)}
            increment={() => set(when + quarter)}
          />
          <View style={s.wrap}>
            <Action
              title="1 hour earlier"
              icon={Minus}
              kind="soft"
              style={st.flex}
              onPress={() => set(when - hour)}
            />
            <Action
              title="1 hour later"
              icon={Plus}
              kind="soft"
              style={st.flex}
              onPress={() => set(when + hour)}
            />
          </View>
        </View>
      )}
      {when > 0 && when <= now ? (
        <Text accessibilityRole="alert" style={st.warning}>
          That time has passed. Choose a new start.
        </Text>
      ) : (
        <Text style={s.muted}>
          {host
            ? `Three hours · ${when > 0 ? dateTime(when) : 'Start now'} · Local time`
            : when === 0
              ? 'Show games overlapping the next 24 hours.'
              : `Games overlapping ${when > 0 ? dateTime(when) : 'now'} – ${clock((when > 0 ? when : now) + hour)}.`}
        </Text>
      )}
    </>
  );
}

export function Preferences({ d, done }: Page) {
  const [draft, setDraft] = useState(() => ({
    ...d.pref,
    when: d.pref.when > 0 && d.pref.when <= d.now ? -1 : d.pref.when,
  }));
  const change = (patch: Partial<Preference>) => setDraft((old) => ({ ...old, ...patch }));
  const invalid = !d.data.decks[draft.deck] || (draft.when > 0 && draft.when <= d.now);
  function apply(save: boolean) {
    if (invalid) return;
    const next = { ...draft, when: draft.when === -1 ? Date.now() : draft.when };
    d.choose(next);
    // A default must remain usable tomorrow. Never persist an absolute search date.
    if (save) d.update({ pref: { ...next, when: 0 } });
    done();
  }
  return (
    <>
      <Text style={s.muted}>Adjust this search or make these choices your usual setup.</Text>
      <When when={draft.when} now={d.now} set={(when) => change({ when })} />
      <Intent d={d} value={draft} change={change} />
      <Heading title="Travel distance" />
      <View style={s.wrap}>
        {[2, 5, 10, 25, 50, 100].map((rangeKm) => (
          <Chip
            key={rangeKm}
            title={rangeKm + ' km'}
            active={draft.rangeKm === rangeKm}
            onPress={() => change({ rangeKm })}
          />
        ))}
      </View>
      <Heading title="Preferred store" Icon={Store} />
      <Text style={s.muted}>Prefer this store when similar tables are available.</Text>
      <View style={s.wrap}>
        <Chip title="Any store" active={draft.favorite < 0} onPress={() => change({ favorite: -1 })} />
        {venues.map((v, i) => (
          <Chip
            key={i}
            title={v.name}
            active={draft.favorite === i}
            onPress={() => change({ favorite: i })}
          />
        ))}
      </View>
      {draft.favorite >= 0 && (venues[draft.favorite]?.distance ?? 0) > draft.rangeKm && (
        <Text style={[s.muted, { color: c.gold }]}>
          This store is beyond your travel limit. Increase your distance to see it.
        </Text>
      )}
      <Action
        id="apply-preferences"
        title="Apply to this search"
        icon={Check}
        disabled={invalid}
        onPress={() => apply(false)}
      />
      <Action
        title="Apply and save defaults"
        kind="soft"
        icon={Save}
        disabled={invalid}
        onPress={() => apply(true)}
      />
      <Text style={s.muted}>The start time only applies to this search.</Text>
      <Action
        title="Reset to my defaults"
        kind="bare"
        icon={RotateCcw}
        onPress={() => {
          d.choose(d.data.pref);
          done();
        }}
      />
    </>
  );
}

export function Decks({ d, done }: Page) {
  const { decks } = d.data;
  const [editing, edit] = useState<number | null>(null);
  const [draft, setDraft] = useState<LocalDeck>({ name: '', bracket: 2 });
  function start(index: number) {
    setDraft(decks[index] ?? { name: '', bracket: 2 });
    edit(index);
  }
  const name = draft.name.trim();
  const duplicate = decks.some(
    (deck, i) => i !== editing && deck.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
  );
  const valid = !!name && !duplicate && !/[\u0000-\u001f\u007f]/.test(name);
  function save() {
    if (editing === null || !valid) return;
    const next = [...decks];
    next[editing] = { ...draft, name };
    d.update({ decks: next, pending: !d.online });
    edit(null);
  }
  function remove(index: number) {
    const item = decks[index];
    if (!item || decks.length < 2) return;
    Alert.alert(
      'Delete this deck?',
      `Remove “${item.name}” from this device? Confirmed games stay unchanged.`,
      [
        { text: 'Keep deck', style: 'cancel' },
        {
          text: 'Delete deck',
          style: 'destructive',
          onPress: () => {
            // Both pointers index the same collection. Preserve each independently.
            const reindex = (p: Preference) => ({
              ...p,
              deck: p.deck === index ? 0 : p.deck > index ? p.deck - 1 : p.deck,
            });
            d.update({
              decks: decks.filter((_, i) => i !== index),
              pref: reindex(d.data.pref),
              pending: !d.online,
            });
            d.choose(reindex(d.pref));
            edit(null);
          },
        },
      ],
    );
  }
  if (editing !== null) {
    const exists = !!decks[editing];
    return (
      <>
        <Text style={s.h} accessibilityRole="header">
          {exists ? 'Edit deck' : 'New deck'}
        </Text>
        <Text style={st.label}>Deck nickname</Text>
        <Field
          value={draft.name}
          maxLength={80}
          autoCapitalize="words"
          returnKeyType="done"
          placeholder="e.g. Midnight Garden"
          accessibilityLabel="Deck nickname"
          onChangeText={(name) => setDraft((old) => ({ ...old, name }))}
        />
        {duplicate && (
          <Text accessibilityRole="alert" style={st.warning}>
            Choose a different nickname for this deck.
          </Text>
        )}
        <Heading title="Power bracket" Icon={Layers3} />
        <Text style={s.muted}>
          Choose the closest fit. Your table sees the bracket, while the nickname stays private.
        </Text>
        <View accessibilityRole="radiogroup" style={st.group}>
          {brackets.map((title, i) => {
            const bracket = (i + 1) as Bracket;
            const active = draft.bracket === bracket;
            return (
              <Pressable
                key={title}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                accessibilityLabel={`Bracket ${bracket}, ${title}`}
                onPress={() => setDraft((old) => ({ ...old, bracket }))}
                style={({ pressed }) => [s.row, st.choice, active && st.chosen, pressed && st.pressed]}
              >
                <Text style={[s.h, { color: active ? c.mint : c.iris }]}>{bracket}</Text>
                <Text style={[s.body, st.flex]}>{title}</Text>
                {active && <Check color={c.mint} size={20} />}
              </Pressable>
            );
          })}
        </View>
        <Action title="Save deck" id="save-deck" icon={Save} onPress={save} disabled={!valid} />
        <Action title="Cancel" kind="soft" onPress={() => edit(null)} />
        {exists &&
          (decks.length > 1 ? (
            <Action title="Delete deck" icon={Trash2} kind="danger" onPress={() => remove(editing)} />
          ) : (
            <Text style={s.muted}>Add another deck before deleting your only one.</Text>
          ))}
      </>
    );
  }
  return (
    <>
      <Text style={s.muted}>
        Choose the deck you’ll bring to your next game. You can edit your decks offline.
      </Text>
      {decks.map((item, i) => (
        <View key={i} style={s.row}>
          <DeckChoice
            item={item}
            selected={i === d.pref.deck}
            select={() => {
              d.choose({ ...d.pref, deck: i });
              done();
            }}
          />
          <Tool label={`Edit ${item.name}`} icon={Pencil} onPress={() => start(i)} />
        </View>
      ))}
      <Action title="Add deck" id="add-deck" icon={Plus} onPress={() => start(decks.length)} />
      <Text accessibilityLiveRegion="polite" style={s.muted}>
        {d.data.pending ? 'Offline edits are stored on this device.' : 'Demo decks stay on this device.'}
      </Text>
    </>
  );
}

export function Host({ d, venue, open }: { d: Demo; venue: number; open: (id: string) => void }) {
  const [location, select] = useState(venues[venue] ? venue : 0);
  const [draft, setDraft] = useState({ ...d.pref, when: d.pref.when > d.now ? d.pref.when : -1 });
  const change = (patch: Partial<Preference>) => setDraft((old) => ({ ...old, ...patch }));
  const submitting = useRef(false);
  const site = venues[location]!;
  const deck = d.data.decks[draft.deck];
  const expired = draft.when > 0 && draft.when <= d.now;
  function create() {
    const now = Date.now();
    if (submitting.current || !d.online || !d.signed || !deck || (draft.when > 0 && draft.when <= now))
      return;
    submitting.current = true;
    const id = `host-${now}`;
    const pod = makePod(
      id,
      location,
      [],
      draft.when > 0 ? draft.when : now,
      draft.style,
      deck.bracket,
      draft.level,
    );
    pod.hosted = true;
    pod.hasTeacher = draft.style === 'teaching' && draft.teaching === 'teacher';
    // Only the button press below commits the organizer. Other participants
    // are listed in roster, while the current player belongs in joined.
    d.update({ pods: [pod, ...d.data.pods], joined: [...d.data.joined, id] });
    open(id);
  }
  return (
    <>
      <Text style={s.muted}>Pick a public store. Three more players can join your table.</Text>
      <Heading title="Store" Icon={Store} />
      <View style={st.group} accessibilityRole="radiogroup">
        {venues.map((v, i) => (
          <Pressable
            key={i}
            accessibilityRole="radio"
            accessibilityState={{ checked: i === location }}
            onPress={() => select(i)}
            style={({ pressed }) => [
              s.row,
              st.choice,
              i === location && st.chosen,
              pressed && st.pressed,
            ]}
          >
            <View style={st.flex}>
              <Text style={[s.body, { fontWeight: '700' }]}>{v.name}</Text>
              <Text style={s.muted}>
                {v.address} · {v.distance} km
              </Text>
            </View>
            {i === location && <Check color={c.mint} size={21} />}
          </Pressable>
        ))}
      </View>
      <When host when={draft.when} now={d.now} set={(when) => change({ when })} />
      <Intent d={d} value={draft} change={change} />
      <View style={s.box}>
        <Text style={s.h}>{site.name}</Text>
        <Text style={s.body}>{draft.when > 0 ? dateTime(draft.when) : 'Start now'} · 3 hours</Text>
        <Text style={s.muted}>
          {labels[draft.style]} · Bracket {deck?.bracket}
        </Text>
        {draft.style === 'teaching' && draft.teaching !== 'teacher' && (
          <Text style={[s.muted, { color: c.gold }]}>A teacher still needs to join.</Text>
        )}
        <Text style={s.muted}>Only your seat will be confirmed. Each guest decides for themselves.</Text>
      </View>
      {!d.online && (
        <Text accessibilityRole="alert" style={st.warning}>
          Reconnect to host a table.
        </Text>
      )}
      <Action
        title="Create & confirm my seat"
        id="confirm-host"
        icon={Check}
        onPress={create}
        disabled={!d.signed || !d.online || !deck || expired}
      />
    </>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1 },
  section: { marginTop: 6 },
  heading: { fontSize: 21, fontWeight: '700', lineHeight: 27, flexShrink: 1 },
  label: { fontSize: 16, fontWeight: '600', color: c.text },
  choice: {
    flexGrow: 1,
    flexShrink: 1,
    gap: 13,
    padding: 14,
    minHeight: 58,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.sheet,
  },
  chosen: { backgroundColor: '#163537', borderColor: c.mint },
  group: { gap: 8 },
  badge: {
    minWidth: 38,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    padding: 4,
  },
  step: { flex: 1, textAlign: 'center', fontVariant: ['tabular-nums'], fontWeight: '600' },
  warning: { color: c.danger, fontSize: 15, lineHeight: 21 },
  pressed: { opacity: 0.68 },
});
