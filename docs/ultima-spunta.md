# L’ultima spunta V2

The shopping screen emits a single transient completion event from an explicit final purchase.
Loading, syncing, revisiting, deleting products and rendering completed data do not emit events.
House basics retain their existing inverse checkbox meaning and still count as outstanding when missing.

The row, screen and WhatsApp dock are measured in window coordinates before the store mutation.
The source is the centre of Quiete's current 28px checkbox (the first element in the row), including
the live scroll offset. A measurement timeout still applies the purchase without a celebration.
Undoing a purchase, emptying the list, losing focus, backgrounding, resizing or enabling reduced
motion cancels the scene. The scene does not intercept touches or enter the accessibility tree.

`UltimaSpunta.tsx` uses Skia and Reanimated already installed in the app. It samples the untouched
`assets/icon-basket-1024.png` through separate texture masks, adapted from the earlier local
“Meals-Ultima-Spunta” prototype. There was no existing V1 implementation in the Android screen.
The supplied MP4 and the V2 brief guide the new 4.3-second timeline in `ultimaSpunta.ts`:

- 110–1250ms: three paper panels unfold, show checks, fold and enter the basket.
- Around 1250ms: stationary compression, handle reaction, staggered vegetable jumps and closed eyes.
- 2570ms: handle tension; 2710ms: lift and delayed body response; 2940ms onward: ascending exit right.

Paint order is vegetables, paper, handle, body and facial details. Each moving vegetable includes
a strip of its own original texture extending beneath the front rim, transformed together with
its top. This overlap prevents the horizontal gap at the carrot and tomato apexes.
The carry rotation uses the top of the handle as its pivot, and the ground shadow softens on lift.

## Verification

```powershell
npm run postinstall # supplies CanvasKit for the web test renderer
npx expo lint
npx tsc --noEmit
npx playwright test tests/ultima-spunta.spec.ts
```

The tests run the real screen with a synthetic local database and block the fake Sheet endpoint.
They cover trigger semantics, completed loading/reloading, navigation, undo/recheck, scrolling,
reduced motion, deletion and timeline landmarks. Browser-clock screenshots in
`test-results/ultima-spunta-frames/` allow inspection of paper entry and the vegetable apexes.
The test adds isolation headers to preview HTML because Expo 58 serves it before Metro's custom
middleware; this is only needed for SQLite's browser worker, not Android.

Build the arm64 release APK using the local SDK/CMake instructions in `AGENTS.md`.
Browser checks exercise the same Skia scene but do not establish native Android frame pacing.
