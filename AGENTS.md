This is an Expo/React Native mobile application (Android). Prioritize mobile-first patterns and performance. The UI is in Italian; code, comments and docs are in English.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Tabs are in `src/app/(tabs)` (Lista, Pasti, Ricette, Altro); `ricetta` is a stack screen.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Rules

- `android/` is generated (Continuous Native Generation). Never edit it by hand — configure native behavior in `app.json` and config plugins (`plugins/`).
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a new development build.
- Prefer recommended Expo modules over third-party libraries. Docs: https://docs.expo.dev/versions/latest/index.md

## Quiete (design)

The design system is `quiete` (github:IlGranz/quiete#v0.5.2), theme `recipes`.

- Every color, space, radius and duration comes from `src/lib/theme.ts` (`C`, `S`, `R`, `D`) or from `useQ()`. No hard-coded values in screens.
- One filled accent element per screen.
- Components Quiete does not ship yet live in `src/components/ui.tsx`, built from Quiete tokens. Reuse them before writing new ones.
- Italian copy: informal "tu", sentence case, buttons start with a verb, no emoji.

## Data

- Screens change only the local copy, through the functions in `src/lib/store.ts`. They never call the Sheet directly. The store keeps the local copy in expo-sqlite, queues changes, sends them in order in the background with retry and backoff, and refreshes on foreground and every minute.
- The Apps Script contract is `apps-script/Codice.gs`. Actions: `salvaStato`, `salvaRicetta`, `eliminaRicetta`, `aggiungiExtra`, `togliExtra`. Every answer returns all the data.
- The phone connects with the `#collega=` link printed by `impostaCodice` and pasted in the app.
- The Claude skill "pasti-e-spesa" writes to the same Sheet, so the Sheet format (tabs and columns) must not change.
- Shopping-list logic (aisles, quantities, the WhatsApp message) is in `src/lib/spesa.ts`.

## Building the APK on this PC (Windows)

The app reaches the phone as a local release APK (`assembleRelease` + `adb install -r`), not Expo Go or EAS. Package: `com.pastiespesa.app`; project folder: `D:\dev\meals-and-groceries`.

The native libraries (Reanimated, Skia) generate paths longer than 260 characters. Windows long paths are enabled, but the default CMake 3.22.1 in the Android SDK ships ninja 1.10, which cannot handle them: the build fails after several minutes in `buildCMakeRelWithDebInfo` with `ninja: error: mkdir(...): No such file or directory`. Use CMake 3.31.6 (ninja 1.12). **Before every build**, especially after a prebuild without `--no-clean` (it deletes `android/local.properties`), write `android/local.properties` with forward slashes (backslashes need escaping in this file):

```properties
sdk.dir=C:/Users/edogr/AppData/Local/Android/Sdk
cmake.dir=C:/Users/edogr/AppData/Local/Android/Sdk/cmake/3.31.6
```

Then build for the phone's CPU only (`arm64-v8a`). Without the flag the C++ of every native library is compiled once per Android CPU type, which is most of the build time:

```bash
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a   # run in the background
adb install -r app/build/outputs/apk/release/app-release.apk
```

### Keeping builds short

1. **Do not rebuild for JavaScript-only changes.** Screens, styles and texts are JavaScript; only native dependencies, `app.json`, icons and permissions need a new APK. Use the development build instead:
   - The **debug** variant is the dev build: a separate app, "Pasti e spesa Dev" (`com.pastiespesa.app.dev`), made by `plugins/with-dev-variant.js`. It installs next to the real app and has its own, empty database. The **release** variant is the real app, unchanged (expo-dev-client is disabled in release builds).
   - Build it only when native code changed: `./gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a`, then `adb install -r app/build/outputs/apk/debug/app-debug.apk`.
   - For JS changes: start Metro (`npx expo start`), run `adb reverse tcp:8081 tcp:8081`, and open the dev app; it loads the JS from Metro and reloads on save.
   - Ship to the real app (release APK) only when the user wants the change on the phone.
2. **Always pass `-PreactNativeArchitectures=arm64-v8a`.** Do not edit `reactNativeArchitectures` in `android/gradle.properties`: that folder is generated.
3. **Always prebuild with `--no-clean`** (see "Fast native rebuilds" below): a plain `npx expo prebuild` deletes `android/` with its caches, and the next build starts from zero. Run it only when `app.json`, icons, resources, permissions or native dependencies changed; `--clean` only after removing a native dependency.
4. **Gradle uses all CPU threads by default**, so the PC is at 100% during a build. If the user is working on the PC meanwhile, add `--max-workers=8`.

The release build is signed with `android/app/debug.keystore` from the Expo template. It must stay the same, or `adb install -r` fails and the app would have to be uninstalled (losing its local data). Back it up before any prebuild and compare afterwards.

### Fast native rebuilds (measured 2026-12-15)

**`npx expo prebuild` cleans by default.** In this Expo CLI (`@expo/cli` 58.1.x, see `build/src/prebuild/index.js`: `clean: !args['--no-clean']`) a plain `npx expo prebuild` deletes and regenerates `android/`, with its Gradle state, `android/app/.cxx` and `local.properties`. Run from a script or an agent (not interactive) it does so without asking; run in a terminal it first asks about uncommitted git changes, which is why a prebuild can sit at 0% CPU (it is waiting for an answer: read it, never rerun it non-interactively). If an earlier delete stopped halfway (`EBUSY`), `android/` is left without its `build.gradle`, manifest or `MainApplication`, and the next prebuild calls it "malformed" and clears it again.

**So always pass `--no-clean`.** After a change to `app.json`, icons, other resources or permissions:

1. No other Gradle, java or clang process running (one build at a time on this PC).
2. Back up `android/app/debug.keystore` (all three apps use the same Expo template key, SHA-1 of the file `c35d81edc0f9465ba2ab611b697d3aa49e012b5c`).
3. `npx expo prebuild --platform android --no-clean` (about 20 s; keeps `android/`, its caches and `local.properties`).
4. Check the keystore is unchanged and `android/local.properties` still points at CMake 3.31.6.
5. `cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a --max-workers=8` in the background, output to a log file.
6. `adb install -r app/build/outputs/apk/release/app-release.apk`.

Use `--clean` only after removing a native dependency. Never run `./gradlew --stop` (it stops every Gradle daemon on the PC, also other apps' builds); close shells sitting in `android/` instead.

Outside the repo (2026-12-15): `%USERPROFILE%\.gradle\gradle.properties` has `org.gradle.caching=true` (Gradle build cache; it survives a regenerated `android/`), Windows' page file is 16-32 GB (with the old ~2 GB one, builds ran out of commit memory and the Gradle daemon or clang crashed), and the PC does not sleep on AC power. Metro ports: 8081 Meals, 8082 Gym, 8083 Health; check the port is free first.

Measured on this PC, `arm64-v8a`, `--max-workers=8`:

- Meals, JS-only change: 57-58 s.
- Gym, icon and version change: prebuild `--no-clean` 18 s + build 2 min 55 s + install = **3 min 17 s**.
- Health, from scratch after `android/` was deleted: 4 min 26 s; with the Gradle build cache 3 min 27 s. After `--no-clean` prebuild with nothing changed: 19 s + 18 s.
- The C++ of Reanimated, Worklets, Skia and expo-modules-core is most of a from-scratch build; CMake tasks are not cacheable, so the build cache saves only about a minute there.
- The first build after a reboot is slower (cold Gradle daemon and Metro cache: Meals took 3 min 45 s for a JS-only change).


## Measuring start-up

`node tools/misura-avvio.js app 5`, phone connected and unlocked. Use it before and after changes that could slow the start.
