import { useEffect, useRef } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { qFont, useQ } from 'quiete';
import { C, S } from '../lib/theme';

/**
 * The sage stamp of a finished aisle ("4/4"), slightly tilted, next to the aisle's label. It is
 * there while every product of the aisle is ticked and goes as soon as one is reopened; the aisle
 * keeps its place. It presses in once (240 ms) when the aisle has just been finished on screen,
 * not when the list opens with it already finished, not with reduced motion, and not when
 * "L'ultima spunta" is playing for the whole list (`quiet`), so there is only one celebration.
 */
export function Timbro({ fatti, totale, quiet }: { fatti: number; totale: number; quiet: boolean }) {
  const { reduce } = useQ();
  const on = totale > 0 && fatti === totale;
  const was = useRef(on);
  const p = useSharedValue(1);
  useEffect(() => {
    const appena = on && !was.current;
    was.current = on;
    if (!appena || reduce || quiet) { p.value = 1; return; }
    p.value = 0;
    p.value = withSequence(
      withTiming(0.65, { duration: 156, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 84, easing: Easing.out(Easing.quad) }),
    );
  }, [on, reduce, quiet, p]);
  const style = useAnimatedStyle(() => {
    // 0 → 0.65 → 1: from tilted 9° and 1.2× through 5° and 0.96× to its place.
    const a = Math.min(1, p.value / 0.65);
    const b = Math.max(0, (p.value - 0.65) / 0.35);
    const scale = p.value < 0.65 ? 1.2 - 0.24 * a : 0.96 + 0.04 * b;
    const rotate = p.value < 0.65 ? -9 + 4 * a : -5;
    return { opacity: Math.min(1, p.value / 0.3), transform: [{ rotate: `${rotate}deg` }, { scale }] };
  });
  if (!on) return null;
  return (
    <View accessible accessibilityLabel={`Reparto completo, ${fatti} su ${totale}`}>
      <Animated.View style={[{ borderWidth: 1.6, borderColor: C.accentInk, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 1, marginRight: S[1] }, style]}>
        <Text maxFontSizeMultiplier={1.3} style={[qFont('800'), { fontSize: 14, lineHeight: 20, letterSpacing: 1, color: C.accentInk, fontVariant: ['tabular-nums'] }]}>
          {fatti}/{totale}
        </Text>
      </Animated.View>
    </View>
  );
}
