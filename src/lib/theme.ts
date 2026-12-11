// The Quiete tokens as the app reads them. Every color, space, radius, duration and curve on any
// screen comes from here (or from useQ()): no hard-coded values in the screens.
import { qClay, qTokens, type QThemeName } from 'quiete';

/** The app's one Quiete theme, fixed: "recipes" (oat, sage, terracotta). */
export const APP_THEME: QThemeName = 'recipes';

/** The theme's colors, for module-level styles. Same values as useQ().c: the theme never changes. */
export const C = qTokens.themes[APP_THEME];
export const S = qTokens.space;
export const R = qTokens.radius;
export const D = qTokens.duration;

/** Lucide icons: 1.75px stroke, 24px; 20px inside buttons and chips (Quiete, Iconography). */
export const ICON = { stroke: 1.75, size: 24, small: 20 } as const;

/** Minimum touch target (Quiete: 44 × 44, even when the drawn element is smaller). */
export const TOUCH = 44;

/** Clay shadows split for Android: `outer` goes in the style, `inset` in a QClayInset child. */
export const clay = {
  base: qClay(C.shadowClay),
  sm: qClay(C.shadowClaySm),
  pressed: qClay(C.shadowClayPressed),
  accent: qClay(C.shadowClayAccent),
};
