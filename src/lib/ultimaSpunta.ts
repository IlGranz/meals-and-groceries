import { daPrendere, type Piano, type Voce } from './spesa';

export const COMPLETION_MS = 4300;
export type Point = { x: number; y: number };
export type Completion = { id: number; from: Point; target: Point; width: number };

/** Only an explicit purchase can celebrate. Basics use the opposite checkbox meaning. */
export function isLastPurchase(voci: Voce[], piano: Piano, voce: Voce) {
  return !voce.base && daPrendere(voce, piano) && voci.filter(v => daPrendere(v, piano)).length === 1;
}

export function progress(t: number, start: number, duration: number) {
  'worklet';
  return Math.max(0, Math.min(1, (t - start) / duration));
}
export function smooth(t: number, start: number, duration: number) {
  'worklet';
  const u = progress(t, start, duration);
  return u * u * (3 - 2 * u);
}
export function out(t: number, start: number, duration: number) {
  'worklet';
  return 1 - (1 - progress(t, start, duration)) ** 3;
}
export function bump(t: number, start: number, duration: number) {
  'worklet';
  return Math.sin(Math.PI * progress(t, start, duration)) ** 2;
}
export function arc(t: number, start: number, duration: number) {
  'worklet';
  const u = progress(t, start, duration);
  return 4 * u * (1 - u);
}

/** Milliseconds since the tap, independent of rendering, scrolling and screen size. */
export function completionFrame(t: number, event: Completion) {
  'worklet';
  const rise = out(t, 160, 440);
  const lift = smooth(t, 2710, 420);
  const leave = progress(t, 2940, 1250);
  const tension = bump(t, 2570, 380);
  const squash = .085 * bump(t, 1200, 260) + .022 * bump(t, 1580, 230);
  const sway = t < 2710 ? 0 : Math.sin((t - 2710) / 235) * .11 * out(t, 2710, 280);
  const x = event.target.x + (event.width - event.target.x + 150) * leave * leave;
  const y = event.target.y + 118 * (1 - rise) - 30 * lift - 55 * leave;
  const open = smooth(t, 115, 270), fold = smooth(t, 780, 300);
  const fly = smooth(out(t, 110, 840), 0, 1);
  return {
    rise, lift, tension, squash, sway, x, y,
    scale: .155 * (.55 + .45 * rise),
    bodyLag: 9 * bump(t, 2710, 330),
    handleY: -24 * tension + 8 * bump(t, 1240, 310),
    carrot: arc(t, 1270, 450), tomato: arc(t, 1330, 354), leaves: arc(t, 1305, 510),
    blink: smooth(t, 1230, 110) * (1 - smooth(t, 2510, 170)),
    smile: bump(t, 1250, 1300),
    paperX: event.from.x + (event.target.x - event.from.x) * fly + 12 * bump(t, 390, 540),
    paperY: event.from.y + (event.target.y - 220 - event.from.y) * smooth(t, 110, 550)
      - 59 * arc(t, 110, 535) + 181 * progress(t, 595, 655) ** 2,
    paperAngle: -.23 * bump(t, 110, 410) + .29 * bump(t, 395, 560) - .1 * bump(t, 770, 400),
    paperScale: (.44 + .56 * open) * (1 - .22 * fold),
    paperHeight: 24 * Math.cos((1 - open) * 1.49 + fold * 1.285),
    paperAlpha: t >= 1250 ? 0 : out(t, 110, 100),
    fold,
  };
}
