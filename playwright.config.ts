// Layout tests that run the real app in Chrome through react-native-web (see tests/).
// Uses the Chrome installed on this PC (channel 'chrome'), so no browser download is needed.
import { defineConfig } from '@playwright/test';

const PORT = 8099;

export default defineConfig({
  testDir: 'tests',
  timeout: 90_000,
  workers: 2,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, channel: 'chrome', headless: true },
  webServer: {
    command: `npx expo start --web --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    // The first web bundle takes a minute or two.
    timeout: 300_000,
  },
});
