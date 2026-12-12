import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Mark, s } from '../../src/ui/kit';
import VenueAtlas from '../../src/live/VenueAtlas';
import DiscoveryFilters from '../../src/live/DiscoveryFilters';
import type { Venue, NearbyPod, Profile } from '../../src/live/catalog';

// Isolated component fixture. No session, device position, network or hosted state.
const area = { id: 'a', label: 'Briar Glen', region: 'Demo', lat: 0, lon: 0 };
const venues: Venue[] = [
  ['Lantern Games', 0.041, -0.043],
  ['Hollow Books', 0.042, -0.042],
  ['Moonlit Cards', -0.056, 0.014],
  ['The Dice Loft', 0.022, 0.069],
  ['Distant Hall', 0.5, 0.31],
].map(([name, lat, lon], i) => ({
  name: String(name),
  lat: Number(lat),
  lon: Number(lon),
  area: 'a',
  id: String(i),
  address: i + 1 + ' Willow Lane',
  zone: 'UTC',
  provenance: 'synthetic',
}));
const asOf = Date.now();
const games: NearbyPod[] = venues.map((venue, i) => ({
  venue,
  id: 'pod-' + i,
  start: new Date(asOf + (i + 1) * 2700000).toISOString(),
  end: new Date(asOf + (i + 6) * 2700000).toISOString(),
  bracket: 2,
  level: 'casual',
  style: 'social',
  open: 1,
  confirmed: 3,
  hasTeacher: false,
  version: 1,
}));
export default function AtlasFixture() {
  const [profile, save] = useState<Profile>({
    id: 'fixture',
    name: 'Aster',
    policy: 'v1',
    version: 1,
    rangeKm: 10,
    favorites: ['0'],
    style: 'social',
    teaching: 'learner',
    level: 'casual',
    choices: [],
    serverTime: new Date(asOf).toISOString(),
  });
  const [table, show] = useState('');
  return (
    <ScrollView contentContainerStyle={s.section} keyboardShouldPersistTaps="handled">
      <View style={s.row}>
        <Mark />
        <Text style={s.tag}>BRIAR GLEN · DEMO</Text>
      </View>
      <DiscoveryFilters
        profile={profile}
        venues={venues}
        busy={false}
        onSave={async (rangeKm, favorites) => {
          save({ ...profile, version: profile.version + 1, rangeKm, favorites });
          return true;
        }}
      />
      <VenueAtlas
        area={area}
        venues={venues}
        games={games}
        asOf={asOf}
        profile={profile}
        deck={{ id: 'demo', bracket: 2, version: 1, name: 'Grove' }}
        visit={(g) => show(g.venue.name)}
        host={() => null}
      />
      {!!table && <Text style={s.body}>{table} selected</Text>}
    </ScrollView>
  );
}
