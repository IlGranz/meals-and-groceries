/// <reference types="node" />
// Unit tests for the shopping-list logic (src/lib/spesa.ts): pure functions, no browser needed.
import { expect, test } from '@playwright/test';
import {
  costruisciLista, formatQta, indovinaReparto, leggiIngredienti, leggiRiga, messaggio, normalizza,
  listaDi, numeroWhatsApp, pianoVuoto, riusa, type Dati, type Ricetta,
} from '../src/lib/spesa';

const vuoti = (extra: Partial<Dati> = {}): Dati => ({ ...normalizza({}), ...extra });
const ricetta = (id: string, nome: string, ingredienti: Ricetta['ingredienti']): Ricetta => ({ id, nome, porzioni: null, note: '', ingredienti });

test('leggiRiga reads quantity, unit and name', () => {
  expect(leggiRiga('2 l latte')).toMatchObject({ nome: 'latte', qta: 2, unita: 'l' });
  expect(leggiRiga('200g di pasta')).toMatchObject({ nome: 'pasta', qta: 200, unita: 'g' });
  expect(leggiRiga('1,5 kg patate')).toMatchObject({ nome: 'patate', qta: 1.5, unita: 'kg' });
  expect(leggiRiga('3 uova')).toMatchObject({ nome: 'uova', qta: 3, unita: '' });
  expect(leggiRiga('limoni')).toMatchObject({ nome: 'limoni', qta: null });
  expect(leggiRiga('2 limoni')).toMatchObject({ nome: 'limoni', qta: 2, unita: '' });
});

test('singular and plural units merge into one line and read right', () => {
  const d = vuoti({ extra: [
    { id: 'a', ...leggiRiga('1 vasetto yogurt'), creato: 1 },
    { id: 'b', ...leggiRiga('2 vasetti yogurt'), creato: 2 },
  ] });
  const lista = costruisciLista(d);
  expect(lista).toHaveLength(1);
  expect(lista[0].q).toBe(3);
  expect(formatQta(1, 'vasetti')).toBe('1 vasetto');
  expect(formatQta(3, 'vasetto')).toBe('3 vasetti');
});

test('a product added by hand keeps its quantity even with a basic-sounding name', () => {
  const d = vuoti({ extra: [{ id: 'a', ...leggiRiga('1 kg farina'), creato: 1 }] });
  const [v] = costruisciLista(d);
  expect(v.base).toBe(false);
  expect(formatQta(v.q, v.u)).toBe('1 kg');
  expect(messaggio([v], d)).toContain('Farina – 1 kg');
});

test('recipe basics stay basics and do not sum', () => {
  const r = ricetta('r1', 'Pollo', [
    { nome: 'petto di pollo', qta: 200, unita: 'g' },
    { nome: 'olio', qta: 1, unita: 'cucchiai' },
  ]);
  const d = vuoti({ ricette: [r], piano: { ...pianoVuoto(), sel: { r1: 2 } } });
  const lista = costruisciLista(d);
  expect(lista.find((v) => v.nome === 'petto di pollo')?.q).toBe(400);
  const olio = lista.find((v) => v.nome === 'olio');
  expect(olio?.base).toBe(true);
  expect(olio?.q).toBeNull();
});

test('ingredients of the same name and unit are added up across meals, kg and g together', () => {
  const a = ricetta('a', 'A', [{ nome: 'patate', qta: 1, unita: 'kg' }]);
  const b = ricetta('b', 'B', [{ nome: 'Patate', qta: 500, unita: 'g' }]);
  const d = vuoti({ ricette: [a, b], piano: { ...pianoVuoto(), sel: { a: 1, b: 1 } } });
  const lista = costruisciLista(d);
  expect(lista).toHaveLength(1);
  expect(formatQta(lista[0].q, lista[0].u)).toBe('1,5 kg');
});

test('the picked alternative and the sauce go on the list', () => {
  const r = ricetta('r', 'Pesce', [{ scelta: 'Pesce', opzioni: [{ nome: 'nasello', qta: 400, unita: 'g' }, { nome: 'merluzzo', qta: 400, unita: 'g' }] }]);
  const sugo = ricetta('s', 'Sugo', [{ nome: 'passata', qta: 1, unita: 'bottiglia' }]);
  const d = vuoti({ ricette: [r], salse: [sugo], piano: { ...pianoVuoto(), sel: { r: 1 }, scelte: { r: { 0: 1 } }, salsaDi: { r: 's' } } });
  const nomi = costruisciLista(d).map((v) => v.nome).sort();
  expect(nomi).toEqual(['merluzzo', 'passata']);
});

test('two alternative groups without a label get different labels', () => {
  const righe = leggiIngredienti('1 g a | 2 g b\n1 g c | 2 g d\nPesce: 1 g e | 2 g f\nPesce: 1 g g | 2 g h', undefined);
  const etichette = righe.map((r) => ('scelta' in r ? r.scelta : ''));
  expect(etichette).toEqual(['Scegli', 'Scegli 2', 'Pesce', 'Pesce 2']);
});

test('the WhatsApp message lists only what is still to buy, by aisle', () => {
  const d = vuoti({ extra: [
    { id: 'a', ...leggiRiga('2 l latte'), reparto: 'Latticini e uova', creato: 1 },
    { id: 'b', ...leggiRiga('pane'), reparto: 'Pane e cereali', creato: 2 },
  ], impostazioni: { telefono: '', saluto: 'Ciao!' } });
  const lista = costruisciLista(d);
  d.piano.presi[lista.find((v) => v.nome === 'pane')!.k] = true;
  const m = messaggio(lista, d);
  expect(m).toBe('Ciao!\n\n*Latticini e uova*\n• Latte – 2 l');
  d.piano.presi[lista.find((v) => v.nome === 'latte')!.k] = true;
  expect(messaggio(lista, d)).toBe('');
});

test('numeroWhatsApp adds the Italian prefix to a mobile number', () => {
  expect(numeroWhatsApp('333 123 4567')).toBe('393331234567');
  expect(numeroWhatsApp('+39 333 1234567')).toBe('393331234567');
  expect(numeroWhatsApp('0039 333 1234567')).toBe('393331234567');
  expect(numeroWhatsApp('')).toBe('');
});

test('indovinaReparto and normalizza handle odd input', () => {
  expect(indovinaReparto('Petto di pollo')).toBe('Carne e pesce');
  expect(indovinaReparto('zucchine')).toBe('Frutta e verdura');
  expect(indovinaReparto('qualcosa di strano')).toBe('Altro');
  const d = normalizza({ ricette: [null, { id: 'x', nome: 'Z' }, { id: 'y', nome: 'A' }], piano: 'rotto', extra: 5 });
  expect(d.ricette.map((r) => r.id)).toEqual(['y', 'x']);
  expect(d.extra).toEqual([]);
  expect(d.piano).toEqual(pianoVuoto());
});

test('riusa keeps the identity of everything that did not change', () => {
  const prima = normalizza({
    ricette: [{ id: 'a', nome: 'A', ingredienti: [{ nome: 'x', qta: 1, unita: 'g' }] }, { id: 'b', nome: 'B', ingredienti: [] }],
    piano: { sel: { a: 1 } },
  });
  // Same content, other objects, other key order: the very same object comes back.
  const uguale = normalizza(JSON.parse(JSON.stringify({ piano: { sel: { a: 1 } }, ricette: prima.ricette })));
  expect(riusa(prima, uguale)).toBe(prima);
  // Only the plan changed: recipes keep their identity.
  const cambiato = normalizza({ ...JSON.parse(JSON.stringify(prima)), piano: { sel: { a: 2 } } });
  const out = riusa(prima, cambiato);
  expect(out).not.toBe(prima);
  expect(out.ricette).toBe(prima.ricette);
  expect(out.piano.sel).toEqual({ a: 2 });
  // One recipe changed: the other one keeps its identity.
  const ric = JSON.parse(JSON.stringify(prima));
  ric.ricette[0].nome = 'A2';
  const out2 = riusa(prima, normalizza(ric));
  expect(out2.ricette[0]).not.toBe(prima.ricette[0]);
  expect(out2.ricette[1]).toBe(prima.ricette[1]);
});

test('listaDi gives the same list again for the same data', () => {
  const d = vuoti({ extra: [{ id: 'a', ...leggiRiga('2 l latte'), creato: 1 }] });
  expect(listaDi(d)).toBe(listaDi(d));
  expect(listaDi({ ...d })).not.toBe(listaDi(d));
});
