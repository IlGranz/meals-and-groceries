/// <reference types="node" />
// Layout test for the choice sheet (src/components/SceltaPasto.tsx): at the narrowest phone width,
// every option of every recipe must be on screen at once, whole and readable, with nothing to
// scroll sideways. It runs the real app in Chrome (react-native-web) with the recipes seeded into
// its local copy, opens the sheet from the Pasti screen like a person would, and measures the DOM.
//
// Recipes: tests/fixtures/ricette-foglio.json (exported from the owner's Sheet, kept out of git)
// when present, plus tests/fixtures/ricette-limite.json (made-up limit cases, in git).
import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { formatQta, haScelte, ingredienti, isGruppo, maiuscola, normalizza, pianoVuoto, salseDi, type Ricetta } from '../src/lib/spesa';

/** The narrowest common Android screen, in dp (= CSS px here). */
export const LARGHEZZA_MINIMA = 320;

type Raccolta = { nome: string; ricette: Ricetta[]; salse: Ricetta[] };

/** Quiete's chip tells assistive tech it is picked through accessibilityState, which
 *  react-native-web 0.21 does not turn into aria-selected, and its border is drawn on an inner
 *  layer. What the DOM does show is the check that grows inside a picked chip: it is wider than it
 *  was before anything was picked (`prima`, from `larghezza`). */
const SEGNO = 24;
const larghezza = (c: Locator, nome: string) => c.getByRole('button', { name: nome, exact: true }).evaluate((el: HTMLElement) => el.offsetWidth);
const eScelto = async (c: Locator, nome: string, prima: number) => (await larghezza(c, nome)) - prima > SEGNO / 2;

function raccolte(): Raccolta[] {
  const out: Raccolta[] = [];
  for (const nome of ['ricette-foglio', 'ricette-limite']) {
    const file = path.join(__dirname, 'fixtures', nome + '.json');
    if (!fs.existsSync(file)) continue;
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    out.push({ nome, ricette: d.ricette, salse: d.salse });
  }
  return out;
}

/** The chip labels the sheet should show for a recipe, group by group (as SceltaPasto writes them). */
function attese(r: Ricetta, salse: Ricetta[]): string[][] {
  const gruppi = ingredienti(r)
    .filter(isGruppo)
    .map((g) => g.opzioni.map((o) => maiuscola(o.nome) + (formatQta(o.qta, o.unita) ? ` · ${formatQta(o.qta, o.unita)}` : '')));
  const sl = salseDi(r, salse);
  if (sl.length) gruppi.push([...sl.map((s) => s.nome), 'No, senza salsa']);
  return gruppi;
}

async function apriScelte(page: Page, rac: Raccolta, r: Ricetta) {
  const dati = normalizza({ ricette: rac.ricette, salse: rac.salse, extra: [], piano: pianoVuoto(), impostazioni: { telefono: '', saluto: '' } });
  const seme = {
    // A made-up connection: the test never reaches a real Sheet.
    collegamento: JSON.stringify({ u: 'https://script.google.com/macros/s/PROVA/exec', c: 'prova' }),
    dati: JSON.stringify(dati),
  };
  await page.addInitScript((s) => {
    (globalThis as unknown as { __SEME_PROVA__: unknown }).__SEME_PROVA__ = s;
  }, seme);
  await page.goto('/pasti');
  // The list draws only the cards near the screen: find the meal with the search field first.
  await page.getByRole('textbox', { name: 'Cerca una ricetta' }).fill(r.nome);
  // The "+" of a meal at zero opens the sheet when the meal has choices or sauces.
  await page.getByRole('button', { name: `Aggiungi ${r.nome}`, exact: true }).click();
  await expect(page.getByTestId('opzioni').first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(800); // the sheet slides in
}

for (const rac of raccolte()) {
  for (const r of rac.ricette) {
    if (!haScelte(r) && !salseDi(r, rac.salse).length) continue;
    test(`${rac.nome}: ${r.nome} mostra tutte le opzioni a ${LARGHEZZA_MINIMA}px`, async ({ page }) => {
      await page.setViewportSize({ width: LARGHEZZA_MINIMA, height: 780 });
      await apriScelte(page, rac, r);
      const larghezza = LARGHEZZA_MINIMA;
      const gruppi = attese(r, rac.salse);
      const contenitori = page.getByTestId('opzioni');
      await expect(contenitori).toHaveCount(gruppi.length);

      const problemi: string[] = [];
      for (let gi = 0; gi < gruppi.length; gi++) {
        const c = contenitori.nth(gi);
        // 1. No sideways overflow: the content is not wider than what the container shows.
        const { contenuto, visibile } = await c.evaluate((el) => ({ contenuto: el.scrollWidth, visibile: el.clientWidth }));
        if (contenuto > visibile + 1) problemi.push(`gruppo ${gi + 1}: contenuto largo ${contenuto}px, visibile ${visibile}px`);

        for (const etichetta of gruppi[gi]) {
          const chip = c.getByRole('button', { name: etichetta, exact: true });
          if ((await chip.count()) !== 1) {
            problemi.push(`"${etichetta}": trovata ${await chip.count()} volte`);
            continue;
          }
          // 2. Every option wholly inside the screen.
          const b = await chip.boundingBox();
          if (!b) {
            problemi.push(`"${etichetta}": non disegnata`);
            continue;
          }
          const sx = Math.round(b.x), dx = Math.round(b.x + b.width);
          if (sx < 0 || dx > larghezza) problemi.push(`"${etichetta}": da ${sx} a ${dx}px, schermo largo ${larghezza}px`);
          // 3. Readable and easy to tap: text not shrunk nor cut, chip as tall as Quiete's chip.
          const t = await chip.evaluate((el) => {
            const testo = Array.from(el.querySelectorAll('div')).find((d) => d.childElementCount === 0 && (d.textContent ?? '').trim().length > 0) ?? el;
            const st = getComputedStyle(testo);
            return { font: parseFloat(st.fontSize), taglio: testo.scrollWidth > testo.clientWidth + 1, ellissi: st.textOverflow === 'ellipsis', testo: testo.textContent };
          });
          if (t.font < 14) problemi.push(`"${etichetta}": testo a ${t.font}px`);
          if (t.taglio || t.ellissi) problemi.push(`"${etichetta}": testo tagliato`);
          // Layout height: the drawn box can be a fraction smaller while the sheet is still settling.
          const alta = await chip.evaluate((el: HTMLElement) => el.offsetHeight);
          if (alta < 40) problemi.push(`"${etichetta}": alta ${alta}px`);
        }
      }
      // SCATTI=<folder> saves a screenshot of each sheet, to look at the result.
      if (process.env.SCATTI) await page.screenshot({ path: path.join(process.env.SCATTI, `${rac.nome}-${r.id}.png`), fullPage: true });
      expect(problemi, problemi.join('\n')).toEqual([]);
    });

    // Picking an option must not make the others jump: no chip changes row, and the picked
    // chip's own check only pushes the ones after it sideways.
    test(`${rac.nome}: ${r.nome} non sposta le opzioni quando ne scegli una`, async ({ page }) => {
      await page.setViewportSize({ width: LARGHEZZA_MINIMA, height: 780 });
      await apriScelte(page, rac, r);
      const gruppi = attese(r, rac.salse);
      const contenitori = page.getByTestId('opzioni');
      const problemi: string[] = [];
      for (let gi = 0; gi < gruppi.length; gi++) {
        const c = contenitori.nth(gi);
        const chip = (e: string) => c.getByRole('button', { name: e, exact: true });
        // Place in the group and layout width (offsetWidth ignores transforms); measured after the
        // puff has settled, so the drawn box is the layout box again.
        const misura = async () => Promise.all(gruppi[gi].map((e) => chip(e).evaluate((el: HTMLElement) => {
          const r = el.getBoundingClientRect();
          const g = (el.closest('[data-testid="opzioni"]') as HTMLElement).getBoundingClientRect();
          return { x: Math.round(r.left - g.left), y: Math.round(r.top - g.top), w: el.offsetWidth };
        })));
        const prima = await misura();
        for (const scelta of gruppi[gi]) {
          await chip(scelta).click();
          await page.waitForTimeout(700); // the drop (dur-slow) and the puff
          const dopo = await misura();
          gruppi[gi].forEach((e, i) => {
            const a = prima[i], b = dopo[i];
            // Quiete's chip draws a check inside the picked chip and takes it away from the one
            // picked before (SEGNO px at most each), so a chip may change width by that, and the
            // chips after them slide by up to two of them. No chip may change row.
            if (Math.abs(a.w - b.w) > SEGNO + 1 || Math.abs(a.y - b.y) > 1 || Math.abs(a.x - b.x) > 2 * SEGNO + 1) {
              problemi.push(`scelto "${scelta}": "${e}" da x ${a.x}, y ${a.y}, largo ${a.w} a x ${b.x}, y ${b.y}, largo ${b.w}`);
            }
          });
        }
      }
      expect(problemi, problemi.join('\n')).toEqual([]);
    });
  }
}

// A refresh from the Sheet while the sheet is open (start-up, coming back to the front, every
// minute) hands new objects for the same recipes: the choices already made must stay.
test('le scelte restano quando arriva un aggiornamento dal Foglio', async ({ page }) => {
  const rac = raccolte().find((x) => x.nome === 'ricette-limite')!;
  const r = rac.ricette.find((x) => attese(x, rac.salse).some((g) => g.length > 1))!;
  const gruppo = attese(r, rac.salse).find((g) => g.length > 1)!;
  const dati = normalizza({ ricette: rac.ricette, salse: rac.salse, extra: [], piano: pianoVuoto(), impostazioni: { telefono: '', saluto: '' } });
  // The made-up Sheet holds its answer until the option has been picked.
  let rilascia = () => {};
  const pronto = new Promise<void>((ok) => { rilascia = ok; });
  let risposte = 0;
  await page.route('**/macros/s/PROVA/exec**', async (route) => {
    await pronto;
    risposte++;
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, dati }) });
  });
  await page.setViewportSize({ width: LARGHEZZA_MINIMA, height: 780 });
  await apriScelte(page, rac, r);
  const c = page.getByTestId('opzioni').filter({ has: page.getByRole('button', { name: gruppo[1], exact: true }) });
  const prima = [await larghezza(c, gruppo[0]), await larghezza(c, gruppo[1])];
  await c.getByRole('button', { name: gruppo[1], exact: true }).click();
  await expect.poll(() => eScelto(c, gruppo[1], prima[1])).toBe(true);
  rilascia();
  await expect.poll(() => risposte, { timeout: 15_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(800);
  expect(await eScelto(c, gruppo[1], prima[1])).toBe(true);
  expect(await eScelto(c, gruppo[0], prima[0])).toBe(false);
});
