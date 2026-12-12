import React from 'react';
import {
  Platform,
  Pressable,
  View,
  Text,
  StyleSheet,
  TextInput,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';

export const c = {
  bg: '#091315',
  sheet: '#101f22',
  raised: '#1b3034',
  line: '#35494a',
  text: '#fff5df',
  sub: '#b3c6c5',
  mint: '#98e5ca',
  ink: '#08251e',
  iris: '#c8bcf2',
  danger: '#ff9da9',
  gold: '#ebc580',
};
export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  split: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: {
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    fontSize: 29,
    fontWeight: '700',
    color: c.text,
    letterSpacing: -0.55,
  },
  h: {
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    fontSize: 21,
    fontWeight: '700',
    color: c.text,
    letterSpacing: -0.25,
  },
  body: { fontSize: 16, color: c.text, lineHeight: 23 },
  muted: { fontSize: 15, color: c.sub, lineHeight: 21 },
  tag: { fontSize: 12, fontWeight: '700', letterSpacing: 1.7, color: c.gold },
  section: { gap: 14, paddingHorizontal: 20, paddingVertical: 18 },
  box: {
    padding: 16,
    gap: 10,
    borderRadius: 18,
    backgroundColor: c.sheet,
    borderWidth: 1,
    borderColor: c.line,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 14,
    backgroundColor: c.raised,
    color: c.text,
    fontSize: 17,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
type Action = {
  title: string;
  onPress: () => void;
  icon?: LucideIcon;
  disabled?: boolean;
  id?: string;
  kind?: 'solid' | 'soft' | 'danger' | 'bare';
  style?: StyleProp<ViewStyle>;
};
export function Action({ title, onPress, icon: Icon, disabled, id, kind = 'solid', style }: Action) {
  const color = disabled
    ? c.sub
    : kind === 'solid'
      ? c.ink
      : kind === 'danger'
        ? c.danger
        : kind === 'bare'
          ? c.mint
          : c.text;
  return (
    <Pressable
      testID={id}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.row,
        {
          justifyContent: 'center',
          minHeight: 52,
          paddingHorizontal: 15,
          paddingVertical: 13,
          borderRadius: 15,
          backgroundColor: disabled
            ? c.raised
            : kind === 'solid'
              ? c.mint
              : kind === 'bare'
                ? 'transparent'
                : c.raised,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      {Icon && <Icon color={color} size={20} />}
      <Text style={{ color, fontSize: 16, fontWeight: '700', flexShrink: 1, textAlign: 'center' }}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Tool({
  label,
  icon: Icon,
  onPress,
  active = false,
}: {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minWidth: 48,
        minHeight: 48,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: active ? c.mint : c.raised,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon color={active ? c.ink : c.text} size={21} />
    </Pressable>
  );
}
export function Chip({ title, onPress, active = false, icon: Icon }: Action & { active?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        s.row,
        {
          minHeight: 48,
          paddingHorizontal: 14,
          paddingVertical: 9,
          gap: 7,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: active ? c.mint : c.line,
          backgroundColor: active ? '#193a39' : c.sheet,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      {Icon && <Icon size={16} color={active ? c.mint : c.sub} />}
      <Text style={{ fontWeight: '600', color: active ? c.mint : c.text, fontSize: 15, flexShrink: 1 }}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Row({
  title,
  detail,
  icon: Icon,
  onPress,
}: {
  title: string;
  detail?: string;
  icon?: LucideIcon;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.row,
        {
          minHeight: 58,
          paddingVertical: 12,
          borderBottomColor: c.line,
          borderBottomWidth: StyleSheet.hairlineWidth,
          opacity: pressed ? 0.65 : 1,
        },
      ]}
    >
      {Icon && <Icon color={c.iris} size={22} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[s.body, { fontWeight: '600' }]}>{title}</Text>
        {detail && <Text style={s.muted}>{detail}</Text>}
      </View>
      <ChevronRight color={c.sub} size={19} />
    </Pressable>
  );
}
export function Field(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={c.sub}
      selectionColor={c.mint}
      {...props}
      style={[s.input, props.style]}
    />
  );
}
export function Mark({ size = 34 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessible={false}>
      <Path d="M1 13L15 3L19 9L8 16L13 27L9 30Z" fill={c.gold} />
      <Path d="M11 9L28 5L29 10L17 13L19 31L14 32Z" fill="#b79a60" />
      <Rect x="20" y="12" width="18" height="25" rx="4" fill={c.mint} />
      <Path d="M29 16Q30 23 36 24Q30 25 29 33Q28 25 22 24Q28 23 29 16Z" fill={c.bg} />
    </Svg>
  );
}
const familiars = [
  'M5 27 Q1 18 10 14 Q10 5 20 10 Q31 5 31 14 Q39 17 35 27 Q20 38 5 27Z',
  'M4 7 Q16 9 20 14 Q26 8 36 7 L32 22 L20 35 L8 23Z',
  'M3 10 Q13 15 20 12 Q28 15 37 10 L33 19 Q35 32 20 34 Q5 32 7 19Z',
  'M20 32 C7 37 9 25 4 15 Q1 4 17 16 L20 20 L23 16 Q39 4 36 15 C31 25 33 37 20 32Z',
];
export function Avatar({ name, size = 38 }: { name: string; size?: number }) {
  const i =
    name === 'You'
      ? 3
      : name === 'Mira'
        ? 0
        : name === 'Jules'
          ? 1
          : name === 'Kai'
            ? 2
            : (name.charCodeAt(0) || 0) % 4;
  const light = [c.mint, c.gold, c.iris, '#efb7a6'][i]!;
  return (
    <View
      accessible={false}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.sheet }}
    >
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Circle
          cx="20"
          cy="20"
          r="18"
          fill={['#14433f', '#513524', '#322943', '#542e38'][i]}
          stroke={light}
          strokeWidth={1}
        />
        <Path d={familiars[i]} fill={light} transform="translate(3 3) scale(.85)" />
        {i === 3 ? (
          <Path d="M20 14L23 22 20 30 17 22Z" fill="#462031" />
        ) : (
          <>
            {[14, 26].map((x) => (
              <Circle key={x} cx={x} cy={i === 0 ? 17 : 20} r={i === 2 ? 4 : 3} fill="#101c20" />
            ))}
            <Path
              d={i === 0 ? 'M14 24 Q20 27 26 24' : 'M18 25 L20 27 22 25Z'}
              stroke="#101c20"
              strokeWidth={1.4}
              fill="none"
            />
          </>
        )}
        <Path d="M20 3 L21 6 24 7 21 8 20 11 19 8 16 7 19 6Z" fill="#FFF6DE" />
      </Svg>
    </View>
  );
}
