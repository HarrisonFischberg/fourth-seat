import React from 'react';
import { Image, View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Path, Circle } from 'react-native-svg';

export function LanternGuide() {
  return (
    <View
      style={{ width: '100%', aspectRatio: 2, backgroundColor: '#091315' }}
      accessible
      accessibilityRole="image"
      accessibilityLabel="A forest frog carrying a firefly lantern through the mist"
    >
      <Image
        accessible={false}
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
        source={require('../../assets/lantern-guide.png')}
      />
      <Svg
        pointerEvents="none"
        width="100%"
        height="100%"
        style={{ position: 'absolute', top: 0, left: 0 }}
      >
        <Defs>
          <LinearGradient id="fog" x1="0%" x2="0%" y1="0%" y2="100%">
            {[0, 0.16, 0.74, 1].map((offset, i) => (
              <Stop
                key={i}
                offset={offset}
                stopColor="#091315"
                stopOpacity={i === 0 || i === 3 ? 1 : 0}
              />
            ))}
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fog)" />
      </Svg>
    </View>
  );
}
export function Divider() {
  return (
    <Svg width="100%" height={14} viewBox="0 0 320 14" accessible={false}>
      <Path
        d="M15 7H144L150 4 M15 7H144L150 10 M305 7H176L170 4 M305 7H176L170 10"
        stroke="#94764d"
        strokeWidth={0.7}
        fill="none"
      />
      <Path fill="#e8c886" d="M160 0 Q161 6 167 7 Q161 8 160 14 Q159 8 153 7 Q159 6 160 0Z" />
      <Circle cx={149} cy={7} r={1} fill="#e8c886" />
      <Circle cx={171} cy={7} r={1} fill="#e8c886" />
    </Svg>
  );
}
