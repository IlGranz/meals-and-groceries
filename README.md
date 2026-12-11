# Pasti e spesa

A personal Android app for meal planning: pick the week's meals, the shopping list builds itself grouped by aisle, and it goes out on WhatsApp with one tap.
The app UI is in Italian; the code and docs are in English.

## What it does

- **Lista**: the shopping list, grouped by aisle (reparto), with items to tick off and a one-tap send on WhatsApp.
- **Pasti**: pick the meals (and sauces) for the week; their ingredients feed the list.
- **Ricette**: your saved recipes and sauces, with a recipe screen to view and edit them.
- **Altro**: settings and the connection to the Google Sheet.

Data lives in your own Google Sheet, read and written through the Apps Script in `apps-script/Codice.gs`, protected by a secret code that stays on the phone.

The app works offline: it keeps a local copy of the data on the phone (expo-sqlite), and every change is queued and sent to the Sheet in order in the background, retrying with backoff when the connection is bad. The app refreshes from the Sheet when it comes to the foreground and every minute while it is open.

## Setup

1. Create a Google Sheet with the tabs `Ricette`, `Salse`, `Extra` and `Stato` (the script creates any that are missing).
2. Follow the steps at the top of `apps-script/Codice.gs` to deploy it as a web app (Execute as: Me, access: Anyone) and put the `/exec` URL in `URL_APP_WEB`.
3. Run `impostaCodice` in the Apps Script editor. It prints a link ending in `#collega=...` in the execution log.
4. Copy that link to the phone, open the app and paste it when it asks to connect. Do not share the link: it carries the secret code.

## Tech stack

- Expo SDK 58, React Native 0.88, TypeScript
- `expo-router` for navigation (file-based, in `src/app`)
- `expo-sqlite` for the local copy
- [Quiete](https://github.com/IlGranz/quiete) design system (`quiete` v0.4.0, theme `recipes`), Manrope font, `lucide-react-native` icons, Reanimated and Skia

## Development

```bash
npm install
npm run lint
npm run typecheck
npx expo run:android      # build and run the development build on a connected device
```

Release APK (local build, no EAS account needed):

```bash
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```

The debug variant is a separate app, "Pasti e spesa Dev" (`com.pastiespesa.app.dev`, made by `plugins/with-dev-variant.js`), that installs next to the real one (`com.pastiespesa.app`) and has its own empty database. Use it with Metro for JavaScript changes:

```bash
npx expo start
adb reverse tcp:8081 tcp:8081
```

Only native changes (dependencies, `app.json`, icons, permissions) need a new APK.

### Building on Windows

React Native's C++ build creates paths longer than 260 characters. Keep the project in a short folder (`D:\dev\meals-and-groceries`), enable Windows long paths (`LongPathsEnabled = 1`) and use CMake 3.31.6 or newer (the SDK default 3.22.1 fails): `sdkmanager "cmake;3.31.6"`. Then write `android/local.properties` with forward slashes (machine-local, not committed):

```properties
sdk.dir=C:/Users/<you>/AppData/Local/Android/Sdk
cmake.dir=C:/Users/<you>/AppData/Local/Android/Sdk/cmake/3.31.6
```

`npx expo prebuild --clean` deletes `android/`, so write this file again after every clean prebuild. Pass `-PreactNativeArchitectures=arm64-v8a` to Gradle to build only for the phone's CPU.

The release build is signed with `android/app/debug.keystore` from the Expo template. It must stay the same, or `adb install -r` fails and the app would have to be uninstalled (losing its local data). Back it up before `prebuild --clean`.

### Icons

`python tools/make-icons.py` regenerates the Android icon and splash PNGs in `assets/` (needs Pillow).

## Measuring start-up

With the phone connected through adb, unlocked and with the screen on:

```bash
node tools/misura-avvio.js app 5    # native app: until the list is on screen and usable
```

Each run force-stops the app first, so every start is cold.

## Design

The look comes from [Quiete](https://github.com/IlGranz/quiete) with the `recipes` theme. Tokens are re-exported in `src/lib/theme.ts`. Components Quiete does not ship yet are built in this repo from Quiete tokens, in `src/components/ui.tsx`, and are candidates to move into Quiete: `Schermo`, `Etichetta`, `Nota`, `RigaSpunta`, `TastoIcona`, `Contatore`, `IconaConNumero`, `Scheletro`, `StatoSync`.

## History

The first version was a PWA served by GitHub Pages; it was replaced by this native app and removed. The same Sheet and Apps Script serve both, so nothing changed on the data side. Cold start on a Galaxy S26 (a flagship, on Wi-Fi, median of 5 runs, December 2026):

| | PWA | Native app |
|---|---|---|
| List on screen and usable | 0.50 s | 0.35 s |
| Fresh data from the Sheet | 6.5 s | 7.2 s |

The list comes from the copy on the phone, so network speed does not delay it; the Sheet time is the Apps Script's own response time.
