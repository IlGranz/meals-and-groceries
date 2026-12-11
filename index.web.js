// Web entry (used only to preview and test the app in a desktop browser; the real app is Android).
// - Skia needs CanvasKit loaded before any module that uses it is evaluated.
//   canvaskit.wasm is served from the site root: npm install copies it into public/ (postinstall).
// - src/lib/store.ts reads the expo-sqlite kv-store synchronously at import; on the web the
//   SQLite worker must have finished loading first, so the kv-store database is opened once
//   asynchronously here ('ExpoSQLiteStorage' is the name expo-sqlite's kv-store uses).
// - Manrope: on Android the fonts are built into the app (expo-font config plugin); on the web
//   they are loaded here, under the same family names Quiete uses, so text is measured as on the phone.
// Only then is the Expo Router entry required.
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import * as Font from 'expo-font';
import { openDatabaseAsync } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';

// The warm-up connection is closed again, so it does not keep the database file locked.
const warmUpDatabase = async () => {
  const db = await openDatabaseAsync('ExpoSQLiteStorage');
  await db.closeAsync();
};

const fonts = { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold };

Promise.all([LoadSkiaWeb({ locateFile: (file) => `/${file}` }), warmUpDatabase(), Font.loadAsync(fonts)]).then(() => {
  // Test hook: does nothing unless a test sets globalThis.__SEME_PROVA__ (an object of
  // key -> JSON string) before the page loads, e.g. with Playwright's addInitScript.
  const seed = globalThis.__SEME_PROVA__;
  if (seed && typeof seed === 'object') {
    for (const [key, value] of Object.entries(seed)) {
      Storage.setItemSync(key, value);
    }
  }
  require('expo-router/entry');
});
