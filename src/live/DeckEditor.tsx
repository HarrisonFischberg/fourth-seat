import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Check, ChevronRight, Pencil, Plus, Save } from 'lucide-react-native';
import { Action, Chip, Field, c, s } from '../ui/kit';
import type { Bracket } from '../domain/discovery';
import type * as api from './catalog';

type Draft = { name: string; bracket: Bracket; expected: number; request: string };
type Props = {
  decks: api.Deck[];
  selected?: string;
  pending: Record<string, Draft>;
  busy: boolean;
  online: boolean;
  onSelect: (deck: api.Deck) => void;
  onSave: (name: string, bracket: Bracket, deck?: api.Deck) => Promise<boolean>;
  onDiscard: (id: string) => void;
};
const ranks = ['Exhibition', 'Core', 'Upgraded', 'Optimized', 'cEDH'];
const describe = (value: Pick<Draft, 'name' | 'bracket'>) => value.name + ' · Bracket ' + value.bracket;

export default function DeckEditor({
  decks,
  selected,
  pending,
  busy,
  online,
  onSelect,
  onSave,
  onDiscard,
}: Props) {
  const [edit, setEdit] = useState<{ name: string; bracket: Bracket; source?: api.Deck } | null>(() =>
    !decks.length && online ? { name: '', bracket: 2 } : null,
  );
  const current = edit?.source && decks.find((deck) => deck.id === edit.source?.id);
  const missing = !!edit?.source && !current;
  const changed = current && edit?.source?.version !== current.version;
  const removed = Object.entries(pending).filter(([id]) => !decks.some((deck) => deck.id === id));
  function discard(id: string) {
    Alert.alert('Discard this draft?', 'This removes your unsynced changes from this device.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          if (edit?.source?.id === id) setEdit(null);
          onDiscard(id);
        },
      },
    ]);
  }

  return (
    <>
      <Text style={s.title} accessibilityRole="header">
        Choose a deck
      </Text>
      {!online && (
        <Text style={[s.muted, { color: c.gold }]}>
          Offline · Edit a saved deck now. Changes sync when you reconnect. New decks require a
          connection.
        </Text>
      )}
      {decks.map((deck) => {
        const draft = pending[deck.id];
        const conflict = draft && draft.expected !== deck.version;
        const active = selected === deck.id;
        const editing = edit?.source?.id === deck.id;
        return (
          <View key={deck.id} style={[s.box, active && { borderColor: c.mint }]}>
            <View style={s.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active, disabled: busy || !!draft }}
                disabled={busy || !!draft}
                onPress={() => onSelect(deck)}
                style={({ pressed }) => [s.row, { flex: 1, minHeight: 52, opacity: pressed ? 0.7 : 1 }]}
              >
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[s.body, { fontWeight: '700' }]}>{deck.name}</Text>
                  <Text style={s.muted}>
                    Bracket {deck.bracket} · {ranks[deck.bracket - 1]}
                    {active ? ' · Selected' : ''}
                  </Text>
                </View>
                {!draft &&
                  (active ? (
                    <Check size={19} color={c.mint} />
                  ) : (
                    <ChevronRight size={19} color={c.sub} />
                  ))}
              </Pressable>
              {!conflict && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={'Edit ' + deck.name}
                  disabled={busy}
                  accessibilityState={{ disabled: busy, expanded: editing }}
                  onPress={() =>
                    setEdit(
                      editing
                        ? null
                        : {
                            source: deck,
                            name: draft?.name ?? deck.name,
                            bracket: draft?.bracket ?? deck.bracket,
                          },
                    )
                  }
                  style={({ pressed }) => ({
                    minWidth: 48,
                    minHeight: 48,
                    borderRadius: 24,
                    backgroundColor: c.raised,
                    justifyContent: 'center',
                    alignItems: 'center',
                    opacity: pressed ? 0.65 : 1,
                  })}
                >
                  <Pencil size={19} color={c.mint} />
                </Pressable>
              )}
            </View>
            {draft && (
              <>
                <Text style={[s.body, { color: c.gold }]} accessibilityLiveRegion="polite">
                  {conflict ? 'Changed on another device' : 'Waiting to sync'}
                </Text>
                <Text style={s.muted}>Your draft · {describe(draft)}</Text>
                {conflict && (
                  <>
                    <Text style={s.muted}>Saved version · {describe(deck)}</Text>
                    <Action
                      title="Replace saved version with my draft"
                      disabled={busy || !online}
                      onPress={() => onSave(draft.name, draft.bracket, deck)}
                    />
                  </>
                )}
                <Action
                  kind="soft"
                  title={conflict ? 'Keep saved version' : 'Discard draft'}
                  disabled={busy}
                  onPress={() => discard(deck.id)}
                />
              </>
            )}
          </View>
        );
      })}
      {removed.map(([id, draft]) => (
        <View key={id} style={s.box}>
          <Text style={[s.body, { color: c.gold }]}>
            {online ? 'Deck deleted elsewhere' : 'Deck unavailable offline'}
          </Text>
          <Text style={s.muted} selectable>
            Your draft · {describe(draft)}
          </Text>
          <Text style={s.muted}>This draft will not recreate the deck.</Text>
          <Action kind="soft" title="Discard draft" disabled={busy} onPress={() => discard(id)} />
        </View>
      ))}
      {!edit ? (
        <Action
          icon={Plus}
          title="New deck"
          disabled={busy || !online}
          onPress={() => setEdit({ name: '', bracket: 2 })}
        />
      ) : (
        <>
          <Text accessibilityRole="header" style={s.h}>
            {edit.source ? 'Edit deck' : 'New deck'}
          </Text>
          {missing && (
            <Text style={[s.muted, { color: c.gold }]}>
              This deck is no longer available. Copy your nickname before closing.
            </Text>
          )}
          {changed && (
            <Text style={[s.muted, { color: c.gold }]}>
              The saved deck changed. Review it before replacing · {describe(current)}
            </Text>
          )}
          <Field
            value={edit.name}
            placeholder="Deck nickname"
            accessibilityLabel="Deck nickname"
            editable={!busy}
            maxLength={80}
            onChangeText={(name) => setEdit({ ...edit, name })}
            returnKeyType="done"
          />
          <Text style={s.body}>
            Bracket {edit.bracket} · {ranks[edit.bracket - 1]}
          </Text>
          <View style={s.wrap}>
            {([1, 2, 3, 4, 5] as const).map((bracket) => (
              <Chip
                key={bracket}
                title={String(bracket)}
                active={edit.bracket === bracket}
                onPress={() => {
                  if (!busy) setEdit({ ...edit, bracket });
                }}
              />
            ))}
          </View>
          <Action
            icon={Save}
            title={
              !online
                ? 'Save offline edit'
                : changed
                  ? 'Replace saved version'
                  : edit.source
                    ? 'Save changes'
                    : 'Save and select'
            }
            disabled={busy || !edit.name.trim() || missing || (!online && (!current || changed))}
            onPress={() => {
              if (busy || missing || (!online && (!current || changed)) || !edit.name.trim()) return;
              void onSave(edit.name.trim(), edit.bracket, current).then((saved) => {
                if (saved) setEdit(null);
              });
            }}
          />
          <Action kind="bare" title="Cancel" disabled={busy} onPress={() => setEdit(null)} />
        </>
      )}
    </>
  );
}
