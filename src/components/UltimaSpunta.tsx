import { Canvas, Group, Image, LinearGradient, Oval, Path, RoundedRect, Shadow, useImage, type SkImage } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { cancelAnimation, Easing, ReduceMotion, runOnJS, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { COMPLETION_MS, completionFrame, out, type Completion } from '../lib/ultimaSpunta';

// Texture masks from the original “L’ultima spunta” prototype. All coordinates refer to the
// untouched 1024px icon, preserving its materials, soft lighting and proportions.
const BODY = 'M103 572 Q93 483 134 480 Q153 475 163 474 L881 474 Q933 474 934 527 Q940 588 915 597 Q925 719 885 760 Q898 797 865 887 Q856 902 838 909 Q821 974 717 977 Q512 986 319 976 Q216 975 195 910 Q171 906 165 879 Q137 799 149 763 Q114 737 122 595 Q108 589 103 572Z';
const HANDLE = 'M165 471 Q161 374 207 288 C315 48 672 48 795 254 Q855 335 851 471 L755 471 C763 292 620 164 423 215 Q264 254 259 471 Z';
const VEG = 'M164 488 C97 372 148 267 206 285 L295 324 Q312 289 337 293 Q355 295 354 328 Q427 314 460 393 Q490 349 525 372 Q559 258 638 338 Q655 282 693 287 L782 274 Q828 236 838 311 Q899 291 903 354 Q910 421 870 483 Z';
const CARROT = 'M269 463 L272 404 Q279 339 349 327 Q443 312 481 463Z';
const TOMATO = 'M506 465 Q517 418 574 412 L581 387 Q601 395 637 381 L646 408 Q705 417 730 465Z';
const LEAVES = 'M463 392 Q490 349 525 372 Q559 258 638 338 Q655 282 693 287 L739 290 L735 414 L650 415 L640 382 L579 387 L574 412 L502 466Z';
type Frame = SharedValue<ReturnType<typeof completionFrame>>;

function Texture({ image, clip }: { image: SkImage; clip?: string }) {
  return <Group clip={clip}><Image image={image} x={0} y={0} width={1024} height={1024} /></Group>;
}

/** A strip from the actual ingredient continues below its cutout, hidden by the front rim.
 * It moves and rotates WITH the ingredient; at the apex it still overlaps the rim by 35px. */
function Ingredient({ image, frame, kind }: { image: SkImage; frame: Frame; kind: 'carrot' | 'tomato' | 'leaves' }) {
  const cx = kind === 'carrot' ? 375 : kind === 'tomato' ? 616 : 601;
  const width = kind === 'carrot' ? 207 : kind === 'tomato' ? 221 : 230;
  const path = kind === 'carrot' ? CARROT : kind === 'tomato' ? TOMATO : LEAVES;
  const amplitude = kind === 'carrot' ? 70 : kind === 'tomato' ? 51 : 28;
  const transform = useDerivedValue(() => {
    const b = frame.value[kind];
    return [{ translateX: cx + (kind === 'carrot' ? 5 : -3) * b }, { translateY: 463 - amplitude * b },
      { rotate: (kind === 'carrot' ? -.10 : .08) * b }, { translateX: -cx }, { translateY: -463 }];
  });
  const strip = useDerivedValue(() => [{ translateY: 459 }, { scaleY: (amplitude * frame.value[kind] + 39) / 5 }, { translateY: -458 }]);
  return <Group transform={transform}>
    <Group transform={strip} clip={{ x: cx - width / 2, y: 458, width, height: 5 }}>
      <Texture image={image} />
    </Group>
    <Texture image={image} clip={path} />
  </Group>;
}

function Eye({ image, frame, x, y }: { image: SkImage; frame: Frame; x: number; y: number }) {
  const alpha = useDerivedValue(() => frame.value.blink);
  const transform = useDerivedValue(() => [{ translateX: x }, { translateY: y }, { scaleY: 1 - .87 * frame.value.blink }, { translateX: -x }, { translateY: -y }]);
  // Sample a clean cheek from the original icon to close the eye, retaining clay shading.
  const patchTransform = [{ translateX: x - 68 }, { translateY: y - 96 }, { scaleX: 136 / 55 }, { scaleY: 192 / 115 }, { translateX: -(x < 500 ? 245 : 703) }, { translateY: -631 }];
  const ellipse = `M${x - 57} ${y} a57 86 0 1 0 114 0 a57 86 0 1 0 -114 0`;
  return <>
    <Group opacity={alpha} clip={ellipse}><Group transform={patchTransform}><Texture image={image} /></Group></Group>
    <Group transform={transform} clip={ellipse}><Texture image={image} /></Group>
  </>;
}

function PaperPanel({ frame, time, index }: { frame: Frame; time: SharedValue<number>; index: number }) {
  const transform = useDerivedValue(() => {
    const h = frame.value.paperHeight;
    return [{ translateY: -h - 12 + (index ? h : 0) + (index > 1 ? 24 : 0) }, { scaleY: index === 1 ? 1 : h / 24 }];
  });
  const alpha = useDerivedValue(() => index === 1 ? 1 : 1 - frame.value.fold);
  const mark = useDerivedValue(() => [{ translateX: -18 }, { translateY: 12 }, { scale: out(time.value, 145 + 80 * index, 200) }]);
  return <Group transform={transform}>
    <RoundedRect x={-30} y={-.25} width={60} height={24.5} r={index === 1 ? 0 : 4}>
      <LinearGradient start={{ x: 0, y: 0 }} end={{ x: 0, y: 24 }} colors={index === 1 ? ['#ebe4d4', '#fffdf7'] : ['#fffefa', '#f6efe0']} />
    </RoundedRect>
    <Group opacity={alpha}>
      <Path path={`M-8 12 H${index === 1 ? 14 : 19}`} color="#a5a08c" style="stroke" strokeWidth={2.8} strokeCap="round" />
      <Group transform={mark}><Path path="M-5 0 L-1.5 3.8 L5 -4" color="#46603d" style="stroke" strokeWidth={2.7} strokeJoin="round" strokeCap="round" /></Group>
    </Group>
  </Group>;
}

/** Native Skia layers driven by one Reanimated UI-thread clock. No video or WebView. */
export function UltimaSpunta({ event, onDone }: { event: Completion; onDone: () => void }) {
  const image = useImage(require('../../assets/icon-basket-1024.png'));
  const time = useSharedValue(0);
  const frame = useDerivedValue(() => completionFrame(time.value, event));
  useEffect(() => {
    if (!image) return;
    time.set(0);
    time.set(withTiming(COMPLETION_MS, { duration: COMPLETION_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, finished => {
      if (finished) runOnJS(onDone)();
    }));
    return () => cancelAnimation(time);
  }, [event.id, image, onDone, time]);

  // The carry rotation pivots at the TOP of the handle (516, 115), not the body centre.
  const basket = useDerivedValue(() => {
    const f = frame.value;
    return [{ translateX: f.x }, { translateY: f.y - 863 * f.scale }, { rotate: f.sway + .19 * (1 - f.rise) },
      { scale: f.scale }, { translateX: -516 }, { translateY: -115 }];
  });
  const body = useDerivedValue(() => {
    const f = frame.value;
    return [{ translateX: 516 }, { translateY: 978 + f.bodyLag }, { scaleX: 1 + .58 * f.squash },
      { scaleY: 1 - f.squash }, { rotate: -.025 * f.tension }, { translateX: -516 }, { translateY: -978 }];
  });
  const handle = useDerivedValue(() => [{ translateY: frame.value.handleY }, { translateY: 471 },
    { scaleY: 1 + .065 * frame.value.tension }, { translateY: -471 }]);
  const alpha = useDerivedValue(() => frame.value.rise);
  const shadowAlpha = useDerivedValue(() => frame.value.rise * (1 - .72 * frame.value.lift) * (1 - out(time.value, 2990, 650)));
  const shadow = useDerivedValue(() => [{ translateX: event.target.x }, { translateY: event.target.y + 2 }, { scaleX: 1 + .2 * frame.value.lift }]);
  const blur = useDerivedValue(() => 4 + 8 * frame.value.lift);
  const paper = useDerivedValue(() => [{ translateX: frame.value.paperX }, { translateY: frame.value.paperY }, { rotate: frame.value.paperAngle }, { scale: frame.value.paperScale }]);
  const paperAlpha = useDerivedValue(() => frame.value.paperAlpha);
  const paperRect = useDerivedValue(() => ({ rect: { x: -30, y: -frame.value.paperHeight - 12, width: 60, height: 24 + 2 * frame.value.paperHeight }, rx: 5, ry: 5 }));
  const smile = useDerivedValue(() => [{ translateX: 516 }, { translateY: 790 }, { scale: 1 + .06 * frame.value.smile }, { translateX: -516 }, { translateY: -790 }]);

  if (!image) return null;
  return <View testID="ultima-spunta" pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
    <Canvas style={StyleSheet.absoluteFill}>
      <Group transform={shadow} opacity={shadowAlpha}>
        <Oval x={-61} y={-5} width={122} height={10} color="rgba(77,59,25,.15)"><Shadow dx={0} dy={0} blur={blur} color="rgba(77,59,25,.3)" /></Oval>
      </Group>
      <Group transform={basket} opacity={alpha}><Group transform={body}>
        <Texture image={image} clip={VEG} />
        <Ingredient image={image} frame={frame} kind="leaves" />
        <Ingredient image={image} frame={frame} kind="carrot" />
        <Ingredient image={image} frame={frame} kind="tomato" />
      </Group></Group>
      {/* Paper passes in front of the vegetables but behind the handle and front rim. */}
      <Group transform={paper} opacity={paperAlpha}>
        <RoundedRect rect={paperRect} r={5} color="#fffcf6"><Shadow dx={0} dy={5} blur={8} color="rgba(70,49,12,.25)" /></RoundedRect>
        {[0, 1, 2].map(index => <PaperPanel key={index} index={index} frame={frame} time={time} />)}
      </Group>
      <Group transform={basket} opacity={alpha}>
        <Group transform={handle}><Texture image={image} clip={HANDLE} /></Group>
        <Group transform={body}>
          <Texture image={image} clip={BODY} />
          <Eye image={image} frame={frame} x={367} y={735} />
          <Eye image={image} frame={frame} x={655} y={729} />
          <Group transform={smile}><Texture image={image} clip="M440 757 Q516 733 589 757 L592 840 L438 840Z" /></Group>
        </Group>
      </Group>
    </Canvas>
  </View>;
}
