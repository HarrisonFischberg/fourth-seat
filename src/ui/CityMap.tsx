import React, { memo, useRef, useState } from 'react';
import { type GestureResponderEvent, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect, Text as MapText } from 'react-native-svg';
import { Store } from 'lucide-react-native';

type Props = {
  selected: number;
  onSelect: (index: number) => void;
  height?: number;
  venueNames?: readonly string[];
};

// An invented neighborhood. Positions are fractions of this illustration, never GPS samples.
const stores = [
  { x: 0.47, y: 0.52, district: 'Downtown' },
  { x: 0.77, y: 0.27, district: 'River North' },
  { x: 0.2, y: 0.69, district: 'West End' },
];

const colors = {
  land: '#101f27',
  street: '#2b444a',
  avenue: '#51666d',
  underpass: '#0a141b',
  overpass: '#62827e',
  park: '#1c4038',
  trail: '#395854',
  water: '#185567',
  label: '#c4d5ce',
  pin: '#97efd1',
  secondary: '#e4c590',
  ink: '#0f2125',
};

// Batch footprints into three paths per district to limit native SVG node count.
function blocks(seed: number) {
  const tones = ['', '', ''];
  let roads = '';
  for (let x = -120, col = 0; x < 540; col++) {
    const w = [21, 29, 17, 26, 34][(col + seed) % 5]!;
    for (let y = -125, row = 0; y < 405; row++) {
      const h = [13, 19, 14, 12, 22][(row + seed) % 5]!;
      const tone = (col * 7 + row * 13 + seed + ((col * row) % 5)) % 3;
      tones[tone] += `M${x + 1} ${y + 1}h${w - 2}v${h - 2}h-${w - 2}Z`;
      if ((row + col) % 3 !== 0) {
        const mid = x + Math.round(w * (col % 2 ? 0.4 : 0.6));
        roads += `M${mid} ${y + 1}v${h - 2}`;
      }
      y += h;
    }
    x += w;
  }
  return (
    <G>
      <Rect x={-120} y={-125} width={680} height={560} fill={colors.street} />
      {tones.map((path, i) => (
        <Path key={i} d={path} fill={['#142931', '#193038', colors.land][i]} />
      ))}
      <Path d={roads} stroke="#203942" strokeWidth={0.85} />
    </G>
  );
}

const west = blocks(1);
const east = blocks(3);
const river = 'M125 -18 C164 5 151 44 204 58 S272 93 262 123 S322 168 301 200 S242 223 258 285';
const avenue =
  'M-12 50 L84 79 Q101 84 113 101 L146 149 Q151 156 161 155 L249 141 Q267 139 282 129 L418 82 M79 -8 L108 83 Q120 111 145 119 L222 155 Q239 164 244 190 L259 271 M-12 231 L98 207 L153 192 L227 180 L320 172 L415 157 M241 -10 L254 41 L301 143 L355 277 M160 274 L130 170 L103 89 L61 -10';
const express =
  'M-20 173 C41 166 61 123 105 122 S161 101 198 91 S239 90 256 68 S286 13 340 17 S382 12 419 -14 M-20 276 C21 251 76 269 111 244 S149 213 195 218 S280 256 319 219 S352 134 415 126';
const ramps =
  'M318 218 C349 194 327 169 315 172 C298 177 306 194 323 186 Q344 177 350 170 M252 73 Q267 54 250 52 C227 50 229 81 244 72 Q256 66 267 77 M106 122 Q129 123 125 108 Q122 94 110 102 Q99 114 113 118';

function District({ x, y, name }: { x: number; y: number; name: string }) {
  const attrs = { x, y, fontSize: 10, letterSpacing: 1.35, textAnchor: 'middle' } as const;
  return (
    <G>
      <MapText {...attrs} stroke={colors.land} strokeWidth={3.2} strokeLinejoin="round">
        {name}
      </MapText>
      <MapText {...attrs} fill={colors.label} fontWeight="600">
        {name}
      </MapText>
    </G>
  );
}

const Streets = memo(function Streets() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 400 260" preserveAspectRatio="none">
      <Defs>
        <ClipPath id="eastBank">
          <Path d={`${river} H420 V-18 Z`} />
        </ClipPath>
      </Defs>
      <G transform="rotate(-16 125 134)">{west}</G>
      <G clipPath="url(#eastBank)">
        <G transform="rotate(23 315 120)">{east}</G>
      </G>
      <Path
        fill={colors.park}
        d="M-4 81L31 71L40 101L15 109L20 126L-4 134Z M101 11L138 0L149 41L136 47L140 59L118 66Z M359 42L398 59L388 85L371 79L365 92L343 83Z M161 192L208 184L214 211L167 219Z M301 215L341 231L327 264L272 265Z M25 211L52 203L62 239L35 247Z"
      />
      <Path
        fill="none"
        stroke={colors.trail}
        strokeWidth={1.2}
        d="M0 106 Q12 91 33 86 M116 8Q114 27 133 35T123 62 M351 67Q369 77 383 56 M360 89Q390 69 390 83 M162 199Q186 212 210 196 M305 259Q294 238 335 237 M44 245L49 206"
      />
      <Path d={avenue} fill="none" stroke={colors.avenue} strokeWidth={3.5} />
      <G fill="none">
        <Path d={river} stroke="#0b2027" strokeWidth={25} />
        <Path d={river} stroke="#316368" strokeWidth={20} />
        <Path d={river} stroke={colors.water} strokeWidth={16} />
        <Path d={river} stroke="#216374" strokeWidth={9} />
        <Path
          d="M249 141 Q267 139 282 129 M289 175 L320 172 M246 221 L253 245 M126 5L162 6"
          stroke={colors.underpass}
          strokeWidth={7}
        />
        <Path
          d="M249 141 Q267 139 282 129 M289 175 L320 172 M246 221 L253 245 M126 5L162 6"
          stroke={colors.overpass}
          strokeWidth={3.8}
        />
        <Path d={ramps} stroke={colors.avenue} strokeWidth={2.5} />
        <Path d={express} stroke={colors.underpass} strokeWidth={9} />
        <Path d={express} stroke={colors.overpass} strokeWidth={6} />
        <Path d={express} stroke="#3b5356" strokeWidth={1.3} />
      </G>
      <District x={76} y={97} name="WEST END" />
      <District x={188} y={181} name="DOWNTOWN" />
      <District x={219} y={30} name="RIVER NORTH" />
    </Svg>
  );
});

function VenueMarker({ active }: { active: boolean }) {
  const size = active ? 46 : 35;
  const tint = active ? colors.pin : colors.secondary;
  return (
    <View pointerEvents="none" style={{ width: size, height: size * 1.16 }}>
      <Svg width="100%" height="100%" viewBox="0 0 46 54">
        <Path
          d="M23 52C20 52 2 33 2 23A21 21 0 1 1 44 23C44 33 26 52 23 52Z"
          fill={tint}
          stroke={colors.ink}
          strokeWidth={2.7}
        />
        <Circle cx={23} cy={23} r={16} fill={colors.ink} />
      </Svg>
      <View style={[styles.symbol, { height: size }]}>
        <Store color={tint} size={size * 0.45} strokeWidth={2.35} />
      </View>
    </View>
  );
}

type Camera = { zoom: number; x: number; y: number };
const home: Camera = { zoom: 1, x: 0, y: 0 };
function constrain(zoom: number, x: number, y: number): Camera {
  const bound = (n: number) => Math.max(1 - zoom, Math.min(0, n));
  return { zoom, x: bound(x), y: bound(y) };
}
function spread(event: GestureResponderEvent) {
  const [a, b] = event.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
}

export default function CityMap({ selected, onSelect, height = 260, venueNames }: Props) {
  const [view, setView] = useState(home);
  const frame = useRef({ width: 0, height });
  const lastTap = useRef(0);
  const dragging = useRef(false);
  const start = useRef({ view, distance: 0 });
  // The companion list may choose a venue outside the current zoomed viewport.
  React.useEffect(() => {
    const venue = stores[selected];
    if (!venue) return;
    setView((current) => {
      if (current.zoom === 1) return current;
      const { width, height: h } = frame.current;
      const x = (current.x + venue.x * current.zoom) * width;
      const y = (current.y + venue.y * current.zoom) * h;
      if (x >= 28 && x <= width - 28 && y >= 29 && y <= h - 29) return current;
      return constrain(current.zoom, 0.5 - venue.x * current.zoom, 0.5 - venue.y * current.zoom);
    });
  }, [selected]);
  const recenter = (zoom: number, x = 0.5, y = 0.5) => {
    const ratio = zoom / view.zoom;
    setView(constrain(zoom, x - (x - view.x) * ratio, y - (y - view.y) * ratio));
  };
  const pan = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (event, g) =>
          g.numberActiveTouches > 1 || (start.current.view.zoom > 1 && Math.hypot(g.dx, g.dy) > 4),
        onPanResponderGrant: (event) => {
          start.current.distance = spread(event);
          dragging.current = true;
          lastTap.current = 0;
        },
        onPanResponderMove: (event, g) => {
          const { view: from, distance } = start.current;
          const now = spread(event);
          if (distance && !now) return;
          const zoom = distance ? Math.min(2.5, Math.max(1, (from.zoom * now) / distance)) : from.zoom;
          const ratio = zoom / from.zoom;
          const { width, height: h } = frame.current;
          setView(
            constrain(
              zoom,
              0.5 - (0.5 - from.x) * ratio + g.dx / width,
              0.5 - (0.5 - from.y) * ratio + g.dy / h,
            ),
          );
        },
      }),
    [],
  );
  return (
    <View
      style={[styles.frame, { height }]}
      onLayout={(e) => {
        frame.current = e.nativeEvent.layout;
      }}
    >
      <View
        style={StyleSheet.absoluteFill}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Illustrated venue map"
        accessibilityHint="Adjust zoom or move across the map. Venue buttons follow."
        accessibilityValue={{ text: `${Math.round(view.zoom * 100)} percent` }}
        accessibilityActions={[
          { name: 'increment', label: 'Zoom in' },
          { name: 'decrement', label: 'Zoom out' },
          { name: 'left', label: 'Pan west' },
          { name: 'right', label: 'Pan east' },
          { name: 'up', label: 'Pan north' },
          { name: 'down', label: 'Pan south' },
          { name: 'reset', label: 'Show all venues' },
        ]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          switch (actionName) {
            case 'increment':
              recenter(Math.min(2.5, view.zoom + 0.5));
              break;
            case 'decrement':
              recenter(Math.max(1, view.zoom - 0.5));
              break;
            case 'reset':
              setView(home);
              break;
            default: {
              const dx = actionName === 'left' ? 0.2 : actionName === 'right' ? -0.2 : 0;
              const dy = actionName === 'up' ? 0.2 : actionName === 'down' ? -0.2 : 0;
              setView(constrain(view.zoom, view.x + dx, view.y + dy));
            }
          }
        }}
        onTouchStart={(event) => {
          if (event.nativeEvent.touches.length === 1) {
            start.current.view = view;
            dragging.current = false;
          }
        }}
        onTouchEnd={(event) => {
          if (event.nativeEvent.touches.length || dragging.current) return;
          const now = Date.now();
          if (now - lastTap.current < 300) {
            const { locationX, locationY } = event.nativeEvent;
            recenter(view.zoom > 1 ? 1 : 1.75, locationX / frame.current.width, locationY / height);
            lastTap.current = 0;
          } else lastTap.current = now;
        }}
        {...pan.panHandlers}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: `${view.x * 100}%`,
            top: `${view.y * 100}%`,
            width: `${view.zoom * 100}%`,
            height: `${view.zoom * 100}%`,
          }}
        >
          <Streets />
        </View>
      </View>
      {stores.map(({ x, y, district }, index) => {
        const active = selected === index;
        const left = (view.x + x * view.zoom) * 100;
        const top = (view.y + y * view.zoom) * 100;
        if (left < 0 || left > 100 || top < 0 || top > 100) return null;
        return (
          <Pressable
            key={district}
            onPress={() => onSelect(index)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${venueNames?.[index] ?? 'Game store'}, ${district}`}
            style={({ pressed }) => [
              styles.pin,
              { left: `${left}%`, top: `${top}%`, opacity: pressed ? 0.7 : 1, zIndex: active ? 2 : 1 },
            ]}
          >
            {active && <View pointerEvents="none" style={styles.halo} />}
            <VenueMarker active={active} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: colors.land },
  pin: {
    position: 'absolute',
    width: 56,
    height: 58,
    marginLeft: -28,
    marginTop: -29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbol: {
    position: 'absolute',
    top: 0,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#97efd117',
    borderWidth: 1,
    borderColor: '#97efd155',
  },
});
