import { expect, test, type Page } from '@playwright/test';
import { costruisciLista, normalizza, pianoVuoto } from '../src/lib/spesa';
import { COMPLETION_MS, completionFrame, isLastPurchase } from '../src/lib/ultimaSpunta';

function fixture(count = 3, complete = false) {
  const data = normalizza({ ricette: [], salse: [], piano: pianoVuoto(), impostazioni: { telefono: '', saluto: '' },
    extra: Array.from({ length: count }, (_, i) => ({ id: `test-${i}`, nome: `Prodotto ${String(i).padStart(2, '0')}`, qta: 1, unita: '', reparto: 'Altro', creato: i })) });
  const list = costruisciLista(data);
  list.forEach((v, i) => { if (complete || i < count - 1) data.piano.presi[v.k] = true; });
  return data;
}

async function open(page: Page, count = 3, complete = false) {
  page.on('pageerror', error => console.error(error.message));
  await page.setViewportSize({ width: 390, height: 808 });
  // Expo 58 serves its HTML before Metro's enhanceMiddleware. SQLite's web worker
  // still needs an isolated document; apply the preview server's intended headers here.
  await page.route('http://localhost:8099/**', async route => {
    if (route.request().resourceType() !== 'document') { await route.continue(); return; }
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(),
      'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' } });
  });
  await page.route('https://script.google.com/**', route => route.abort());
  const seed = { collegamento: JSON.stringify({ u: 'https://script.google.com/macros/s/PROVA/exec', c: 'prova' }), dati: JSON.stringify(fixture(count, complete)) };
  await page.addInitScript(s => { (globalThis as unknown as { __SEME_PROVA__: unknown }).__SEME_PROVA__ = s; }, seed);
  await page.goto('/');
  await expect(page.getByRole('checkbox').first()).toBeVisible({ timeout: 30000 });
}

test('only the final purchase is eligible; missing basics still count', () => {
  const data = fixture(), list = costruisciLista(data), last = list[2];
  expect(isLastPurchase(list, data.piano, last)).toBe(true);
  expect(isLastPurchase(list, data.piano, list[0])).toBe(false);
  const basic = { ...last, k: 'sale|', base: true };
  data.piano.servono[basic.k] = true;
  expect(isLastPurchase([...list, basic], data.piano, last)).toBe(false);
  expect(isLastPurchase([basic], data.piano, basic)).toBe(false);
  expect(isLastPurchase([], data.piano, last)).toBe(false);
});

test('V2 timing: stationary catch, staggered apexes, handle tension then ascending carry', () => {
  const event = { id: 1, from: { x: 54, y: 440 }, target: { x: 264, y: 706 }, width: 390 };
  const at = (t: number) => completionFrame(t, event);
  expect(at(110).paperX).toBe(event.from.x);
  expect(at(110).paperY).toBe(event.from.y);
  expect(at(1250).x).toBe(264);
  expect(at(1250).y).toBe(706);
  expect(at(1495).carrot).toBeCloseTo(1);
  expect(at(1507).tomato).toBeCloseTo(1);
  expect(at(2650).tension).toBeGreaterThan(0);
  expect(at(2650).y).toBe(706);
  expect(at(3200).y).toBeLessThan(706);
  expect(at(COMPLETION_MS).x).toBeGreaterThan(390 + 130);
});

test('last check plays once, survives rerenders, finishes and does not replay on navigation', async ({ page }) => {
  await open(page);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.getByRole('checkbox').last().click();
  await expect(page.getByTestId('ultima-spunta')).toBeVisible();
  await expect(page.getByText('Hai preso tutto', { exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Aggiungi un prodotto' }).fill('Da aggiungere dopo');
  await page.waitForTimeout(1400);
  await page.screenshot({ path: 'test-results/ultima-spunta-catch.png' });
  await page.waitForTimeout(1250);
  await page.screenshot({ path: 'test-results/ultima-spunta-lift.png' });
  await expect(page.getByTestId('ultima-spunta')).toHaveCount(0, { timeout: 6000 });
  await page.getByRole('tab', { name: /Pasti/ }).click();
  await page.getByRole('tab', { name: /Lista/ }).click();
  await expect(page.getByTestId('ultima-spunta')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('already completed data never animates on load or reload', async ({ page }) => {
  await open(page, 3, true);
  await expect(page.getByText('Hai preso tutto', { exact: true })).toBeVisible();
  await expect(page.getByTestId('ultima-spunta')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Hai preso tutto', { exact: true })).toBeVisible();
  await expect(page.getByTestId('ultima-spunta')).toHaveCount(0);
});

test('scrolled last row animates; undo cancels; checking again is a new completion', async ({ page }) => {
  await open(page, 24);
  const last = page.getByRole('checkbox').last();
  await last.scrollIntoViewIfNeeded();
  await last.click();
  await expect(page.getByTestId('ultima-spunta')).toBeVisible();
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'test-results/ultima-spunta-scrolled.png' });
  await last.click();
  await expect(page.getByTestId('ultima-spunta')).toHaveCount(0);
  await last.click();
  await expect(page.getByTestId('ultima-spunta')).toBeVisible();
});

test('reduced motion completes the purchase without the overlay', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.getByRole('checkbox').last().click();
  await expect(page.getByText('Hai preso tutto', { exact: true })).toBeVisible();
  await expect(page.getByTestId('ultima-spunta')).toHaveCount(0);
});

test('ordinary checks and removing the final remaining product do not celebrate', async ({ page }) => {
  await open(page);
  await page.getByRole('checkbox').first().click();
  await page.getByRole('checkbox').last().click();
  await expect(page.getByTestId('ultima-spunta')).toHaveCount(0);
  await page.getByRole('button', { name: 'Togli Prodotto 00', exact: true }).click();
  await expect(page.getByText('Hai preso tutto', { exact: true })).toBeVisible();
  await expect(page.getByTestId('ultima-spunta')).toHaveCount(0);
});

test('leaving during the animation cancels it permanently', async ({ page }) => {
  await open(page);
  await page.getByRole('checkbox').last().click();
  await expect(page.getByTestId('ultima-spunta')).toBeVisible();
  await page.getByRole('tab', { name: /Pasti/ }).click();
  await page.getByRole('tab', { name: /Lista/ }).click();
  await expect(page.getByTestId('ultima-spunta')).toHaveCount(0);
});

test('capture paper entry and both vegetable apexes frame by frame', async ({ page }) => {
  await open(page);
  // Real app and renderer; only the browser clock is controlled, with no production test API.
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 200));
  await page.getByRole('checkbox').last().click({ force: true });
  await page.clock.runFor(64);
  await expect(page.getByTestId('ultima-spunta')).toBeVisible();
  let elapsed = 64;
  for (const ms of [110, 300, 900, 1100, 1200, 1450, 1495, 1507, 1540, 1580, 1620, 1660, 2650, 3000, 3500]) {
    await page.clock.runFor(ms - elapsed);
    elapsed = ms;
    await page.screenshot({ path: `test-results/ultima-spunta-frames/${ms}.png` });
  }
  await page.clock.runFor(1000);
  await expect(page.getByTestId('ultima-spunta')).toHaveCount(0);
});
