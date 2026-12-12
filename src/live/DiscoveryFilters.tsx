import React, { useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronDown, ChevronUp, SlidersHorizontal, Star } from 'lucide-react-native';
import { Action, Field, c, s } from '../ui/kit';
import type * as api from './catalog';

type Props = {
  profile: api.Profile;
  venues: api.Venue[];
  busy: boolean;
  onSave: (rangeKm: number, favorites: string[]) => Promise<boolean>;
};

const pageSize = 5;
const maxFavorites = 100; // fs_put_me validates all areas together.
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export default function DiscoveryFilters(props: Props) {
  return <Filters key={props.profile.id} {...props} />;
}

function Filters({ profile, venues, busy, onSave }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [version, setVersion] = useState(profile.version);
  const [range, setRange] = useState(String(profile.rangeKm));
  const [selected, setSelected] = useState(() => new Set(profile.favorites));
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const lock = useRef(false);
  const disabled = busy || saving;
  const stale = profile.version !== version;
  const km = Number(range.trim());
  const valid = /^\d+$/.test(range.trim()) && km >= 1 && km <= 2_147_483_647;
  const changed =
    km !== profile.rangeKm ||
    selected.size !== profile.favorites.length ||
    profile.favorites.some((id) => !selected.has(id));

  const matches = useMemo(() => {
    if (!expanded) return [];
    const term = normalize(query.trim());
    return venues.filter((v) => !term || normalize(v.name + ' ' + v.address).includes(term));
  }, [expanded, venues, query]);
  const current = Math.min(page, Math.max(0, Math.ceil(matches.length / pageSize) - 1));
  const start = current * pageSize;
  const outside = selected.size - venues.filter((v) => selected.has(v.id)).length;

  function edit() {
    setVersion(profile.version);
    setRange(String(profile.rangeKm));
    // Seed from the full profile so venues outside the current results survive edits.
    setSelected(new Set(profile.favorites));
    setQuery('');
    setPage(0);
    setFailed(false);
    setExpanded(true);
  }

  function toggle(id: string) {
    if (disabled || stale) return;
    setFailed(false);
    setSelected((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else if (next.size < maxFavorites) next.add(id);
      return next;
    });
  }

  async function save() {
    if (disabled || lock.current || stale || !changed || !valid || selected.size > maxFavorites)
      return;
    lock.current = true;
    setSaving(true);
    setFailed(false);
    try {
      if (await onSave(km, [...selected])) setExpanded(false);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  const summary =
    profile.rangeKm +
    ' km · ' +
    profile.favorites.length +
    (profile.favorites.length === 1 ? ' preferred store' : ' preferred stores');
  const Arrow = expanded ? ChevronUp : ChevronDown;
  return (
    <View style={{ gap: 10 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'Travel and stores, ' + summary}
        accessibilityState={{ expanded, disabled }}
        disabled={disabled}
        onPress={() => (expanded ? setExpanded(false) : edit())}
        style={({ pressed }) => [
          s.row,
          {
            minHeight: 52,
            backgroundColor: c.sheet,
            borderRadius: 15,
            paddingHorizontal: 14,
            paddingVertical: 12,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        <SlidersHorizontal color={c.gold} size={19} />
        <Text style={[s.body, { flex: 1 }]}>{summary}</Text>
        <Arrow color={c.sub} size={20} />
      </Pressable>
      {expanded && (
        <View style={s.box}>
          {stale && !saving ? (
            <>
              <Text accessibilityRole="alert" style={[s.body, { color: c.gold }]}>
                Your profile changed. Reload your saved preferences before editing.
              </Text>
              <Action title="Reload preferences" kind="soft" onPress={edit} disabled={busy} />
            </>
          ) : (
            <>
              <Text style={s.h} accessibilityRole="header">
                Travel radius
              </Text>
              <Field
                accessibilityLabel="Travel radius in kilometers"
                keyboardType="number-pad"
                inputMode="numeric"
                value={range}
                editable={!disabled}
                selectTextOnFocus
                onChangeText={(text) => {
                  setRange(text);
                  setFailed(false);
                }}
                placeholder="Kilometers"
              />
              <Text
                accessibilityLiveRegion="polite"
                style={[s.muted, !valid && { color: c.danger }]}
              >
                {valid
                  ? 'Kilometers to a public venue.'
                  : 'Enter a positive whole number of kilometers.'}
              </Text>
              <Text style={s.h} accessibilityRole="header">
                Preferred stores
              </Text>
              <Text style={s.muted} accessibilityLiveRegion="polite">
                {selected.size} of {maxFavorites} selected
                {outside > 0 ? ' · ' + outside + ' saved outside this list' : ''}
              </Text>
              {selected.size >= maxFavorites && (
                <Text style={[s.muted, { color: c.gold }]}>
                  Remove a preferred store before adding another.
                </Text>
              )}
              {!!venues.length && (
                <Field
                  accessibilityLabel="Search this area by store name or address"
                  value={query}
                  onChangeText={(text) => {
                    setQuery(text);
                    setPage(0);
                  }}
                  editable={!disabled}
                  placeholder="Store name or address"
                  returnKeyType="search"
                  autoCorrect={false}
                  clearButtonMode="while-editing"
                />
              )}
              {!matches.length && (
                <Text style={s.muted}>
                  {venues.length
                    ? 'No matches. Try a shorter name or address.'
                    : 'No stores listed in this area.'}
                </Text>
              )}
              {matches.slice(start, start + pageSize).map((venue) => {
                const checked = selected.has(venue.id);
                const unavailable = disabled || (!checked && selected.size >= maxFavorites);
                return (
                  <Pressable
                    key={venue.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked, disabled: unavailable }}
                    accessibilityLabel={venue.name + ', ' + venue.address}
                    disabled={unavailable}
                    onPress={() => toggle(venue.id)}
                    style={({ pressed }) => [
                      s.row,
                      {
                        minHeight: 52,
                        paddingVertical: 8,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Star
                      size={21}
                      color={checked ? c.gold : c.sub}
                      fill={checked ? c.gold : 'none'}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[s.body, { fontWeight: '600' }]}>{venue.name}</Text>
                      <Text style={s.muted}>{venue.address}</Text>
                    </View>
                  </Pressable>
                );
              })}
              {matches.length > pageSize && (
                <>
                  <Text accessibilityLiveRegion="polite" style={s.muted}>
                    Stores {start + 1}–{Math.min(matches.length, start + pageSize)} of{' '}
                    {matches.length}
                  </Text>
                  <View style={s.wrap}>
                    <Action
                      kind="soft"
                      title="Previous"
                      disabled={disabled || !current}
                      onPress={() => setPage(current - 1)}
                    />
                    <Action
                      kind="soft"
                      title="Next"
                      disabled={disabled || start + pageSize >= matches.length}
                      onPress={() => setPage(current + 1)}
                    />
                  </View>
                </>
              )}
              {failed && (
                <Text accessibilityRole="alert" style={[s.body, { color: c.danger }]}>
                  Couldn’t save your preferences. Your edits are still here. Try again.
                </Text>
              )}
              <Action
                title={saving ? 'Saving…' : 'Save preferences'}
                onPress={() => void save()}
                disabled={disabled || !changed || !valid || selected.size > maxFavorites}
              />
            </>
          )}
          <Action
            title="Cancel"
            kind="bare"
            disabled={disabled}
            onPress={() => setExpanded(false)}
          />
        </View>
      )}
    </View>
  );
}
