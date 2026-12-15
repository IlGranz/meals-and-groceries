// Shopping-list logic: parsing ingredient lines, guessing the aisle, merging the ingredients of
// the chosen meals into one list and writing the WhatsApp message. Pure functions, ported from
// the first version of the app (a PWA) so the list comes out exactly as before.

export type Ing = {
  nome: string;
  qta: number | null;
  unita: string;
  reparto?: string;
  base?: boolean;
};
export type Gruppo = { scelta: string; opzioni: Ing[] };
export type Riga = Ing | Gruppo;
export type Ricetta = {
  id: string;
  nome: string;
  porzioni: number | null;
  note: string;
  salse?: string[];
  ingredienti: Riga[];
};
export type Extra = Ing & { id: string; creato: number };
export type Piano = {
  sel: Record<string, number>;
  presi: Record<string, boolean>;
  servono: Record<string, boolean>;
  salse: Record<string, number>;
  scelte: Record<string, Record<string, number>>;
  salsaDi: Record<string, string>;
};
export type Impostazioni = { telefono: string; saluto: string };
export type Dati = {
  ricette: Ricetta[];
  salse: Ricetta[];
  extra: Extra[];
  piano: Piano;
  impostazioni: Impostazioni;
};
/** One line of the shopping list, after merging every source of the same product. */
export type Voce = {
  k: string;
  nome: string;
  q: number | null;
  u: string;
  base: boolean;
  rep: string;
  src: string[];
  extra: string[];
};

export const REPARTI = [
  'Frutta e verdura', 'Carne e pesce', 'Latticini e uova', 'Pane e cereali', 'Pasta, riso e legumi',
  'Dispensa', 'Surgelati', 'Bevande', 'Casa e igiene', 'Altro',
] as const;

const GUESS: [number, string][] = [
  [6, 'surgelat'],
  [5, 'scatol passata pelati sottacet'],
  [0, 'zucchin pomodor insalat lattug carot cipoll aglio patat mela mele banan limon aranc frutt verdur spinac broccol peperon melanzan funghi rucola basilico prezzemol zucca finocch sedano avocado fragol kiwi pera pere cetriol cavol scalogn zenzero rosmarino'],
  [1, 'pollo tacchino manzo maiale vitello carne macinat salmone tonno merluzzo nasello platessa branzino pesce gamber prosciutt bresaola salsicc speck pancett hamburger orata'],
  [2, 'latte yogurt mozzarell parmigian grana ricotta formagg burro uova uovo skyr philadelphia panna feta stracchino scamorza albume sottilett'],
  [3, 'pane pancarr biscott cracker grissini piadin tortill avena cornflakes muesli gallette panko pangrattato'],
  [4, 'pasta riso spaghett penne fusilli farro orzo quinoa lenticch ceci fagiol couscous gnocchi'],
  [7, 'acqua birra vino succo caffè caffe'],
  [8, 'detersiv sapone igienic shampoo dentifric scottex spugn sacchett'],
  [5, 'olio aceto sale pepe zucchero farina miele marmellat sugo spezie curry paprika origano cacao lievito brodo dado salsa ketchup senape maionese capperi sesamo sriracha'],
];
const GUESS_WORDS = GUESS.map(([i, w]) => [i, w.split(' ')] as const);

export function indovinaReparto(nome: string): string {
  const n = nome.toLowerCase();
  for (const [i, words] of GUESS_WORDS) for (const w of words) if (n.includes(w)) return REPARTI[i];
  return 'Altro';
}

const BASE_RE = /\b(sale|pepe|olio|paprika|cumino|peperoncino|eritritolo|dolcificante|farina|amido|spezie|origano|cannella|togarashi)\b/i;
export const sembraBase = (nome: string) => BASE_RE.test(nome) || /aglio in polvere/i.test(nome);

const UNITA = 'g|gr|kg|ml|cl|l|lt|pz|pezzi|pezzo|cucchiai|cucchiaio|cucchiaini|cucchiaino|vasetti|vasetto|conf|confezioni|confezione|scatole|scatola|lattine|lattina|fette|fetta|spicchi|spicchio|mazzi|mazzo|bustine|bustina|buste|busta|bottiglie|bottiglia|vaschette|vaschetta';
const RIGA_RE = new RegExp('^\\s*(\\d+(?:[.,]\\d+)?)\\s*(' + UNITA + ')?\\.?\\s+(?:di\\s+|d\')?(.+)$', 'i');
// One spelling per unit, so "1 vasetto" and "2 vasetti" of a product merge into one line.
const ALIAS: Record<string, string> = {
  gr: 'g', lt: 'l', pezzi: 'pz', pezzo: 'pz',
  fetta: 'fette', cucchiaio: 'cucchiai', cucchiaino: 'cucchiaini', vasetto: 'vasetti',
  confezione: 'conf', confezioni: 'conf', scatola: 'scatole', lattina: 'lattine', spicchio: 'spicchi',
  mazzo: 'mazzi', bustina: 'bustine', busta: 'buste', bottiglia: 'bottiglie', vaschetta: 'vaschette',
};
const SINGOLARE: Record<string, string> = {
  fette: 'fetta', cucchiai: 'cucchiaio', cucchiaini: 'cucchiaino', vasetti: 'vasetto', scatole: 'scatola',
  lattine: 'lattina', spicchi: 'spicchio', mazzi: 'mazzo', bustine: 'bustina', buste: 'busta',
  bottiglie: 'bottiglia', vaschette: 'vaschetta',
};
/** The unit as it reads next to a quantity: "1 vasetto", "2 vasetti". */
const unitaPer = (u: string, n: number) => (n === 1 ? SINGOLARE[u] ?? u : u);
export const normUnita = (u: string | null | undefined) => {
  const x = String(u || '').trim().toLowerCase();
  return ALIAS[x] || x;
};

/** "2 l latte" -> { nome: "latte", qta: 2, unita: "l" }. */
export function leggiRiga(riga: string): Ing {
  const m = riga.match(RIGA_RE);
  if (!m) return { nome: riga.trim(), qta: null, unita: '' };
  return { nome: m[3].trim(), qta: Number(m[1].replace(',', '.')), unita: normUnita(m[2]) };
}

export const maiuscola = (s: string) => {
  const t = String(s || '').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const num = (q: number, d = 1) => q.toLocaleString('it-IT', { maximumFractionDigits: d });

/** A quantity for people: 1500 g -> "1,5 kg". */
export function formatQta(q: number | null | undefined, unita: string): string {
  if (q == null || !isFinite(Number(q))) return '';
  let n = Number(q);
  let u = normUnita(unita);
  if (u === 'kg') { n *= 1000; u = 'g'; }
  if (u === 'l') { n *= 1000; u = 'ml'; }
  if (u === 'g' && n >= 1000) return num(n / 1000, 2) + ' kg';
  if (u === 'ml' && n >= 1000) return num(n / 1000, 2) + ' l';
  return num(n) + (u ? ' ' + unitaPer(u, n) : '');
}

const unaRiga = (i: Ing) =>
  (i.qta != null ? num(Number(i.qta)) + ' ' + (i.unita ? unitaPer(normUnita(i.unita), Number(i.qta)) + ' ' : '') : '') + i.nome;
export const isGruppo = (r: Riga): r is Gruppo => Array.isArray((r as Gruppo).opzioni);
/** A recipe line back as text, for the editor: "Pesce: 400 g nasello | 400 g merluzzo". */
export const rigaTesto = (r: Riga) => (isGruppo(r) ? (r.scelta ? r.scelta + ': ' : '') + r.opzioni.map(unaRiga).join(' | ') : unaRiga(r));
export const ingredienti = (r: Ricetta | undefined) => (Array.isArray(r?.ingredienti) ? r.ingredienti : []);
export const haScelte = (r: Ricetta) => ingredienti(r).some(isGruppo);
export const salseDi = (r: Ricetta, salse: Ricetta[]) =>
  (Array.isArray(r.salse) ? r.salse : []).map((id) => salse.find((s) => s.id === id)).filter((s): s is Ricetta => !!s);

/** The ingredients of a recipe with the alternatives the user picked (first option by default). */
export function scelti(r: Ricetta, p: Piano): Ing[] {
  const ch = p.scelte[r.id] || {};
  return ingredienti(r)
    .map((i, gi) => (isGruppo(i) ? i.opzioni[ch[gi]] || i.opzioni[0] : i))
    .filter((i): i is Ing => !!i);
}
export const sceltiTesto = (r: Ricetta, p: Piano): string[] => sceltiTestoDa(r, p.scelte[r.id]);

const baseDi = (i: Ing) => (i.base != null ? !!i.base : sembraBase(i.nome));

/** Every chosen meal, sauce and single product merged into one list. */
export function costruisciLista(d: Dati): Voce[] {
  const m = new Map<string, Voce>();
  const add = (ing: Ing, mult: number, src: string | null, extraId?: string) => {
    const nome = String(ing.nome || '').trim();
    if (!nome) return;
    let q = ing.qta == null ? null : Number(ing.qta);
    if (q != null && !isFinite(q)) q = null;
    let u = normUnita(ing.unita);
    if (q != null) {
      if (u === 'kg') { q *= 1000; u = 'g'; } else if (u === 'l') { q *= 1000; u = 'ml'; } else if (u === 'cl') { q *= 10; u = 'ml'; }
      q *= mult;
    }
    // A product added by hand keeps its quantity even when its name looks like a house basic.
    const base = extraId ? false : baseDi(ing);
    const k = nome.toLowerCase() + '|' + (base ? '' : u);
    let it = m.get(k);
    if (!it) {
      it = { k, nome, q: null, u, base, rep: (REPARTI as readonly string[]).includes(ing.reparto || '') ? ing.reparto! : indovinaReparto(nome), src: [], extra: [] };
      m.set(k, it);
    }
    if (q != null && !base) it.q = (it.q || 0) + q;
    if (src && !it.src.includes(src)) it.src.push(src);
    if (extraId) { it.extra.push(extraId); it.base = false; }
  };
  const p = d.piano;
  const perSalsa: Record<string, number> = {};
  for (const [id, n] of Object.entries(p.salse)) if (n > 0) perSalsa[id] = n;
  for (const r of d.ricette) {
    const n = p.sel[r.id] || 0;
    if (n <= 0) continue;
    for (const i of scelti(r, p)) add(i, n, r.nome);
    const s = p.salsaDi[r.id];
    if (s) perSalsa[s] = (perSalsa[s] || 0) + n;
  }
  for (const s of d.salse) {
    const n = perSalsa[s.id] || 0;
    if (n > 0) for (const i of scelti(s, p)) add(i, n, s.nome);
  }
  for (const e of d.extra) add(e, 1, null, e.id);
  return [...m.values()];
}

/** Still to buy: normal products not ticked, and house basics marked as missing. */
export const daPrendere = (v: Voce, p: Piano) => (v.base ? !!p.servono[v.k] : !p.presi[v.k]);

export function messaggio(voci: Voce[], d: Dati): string {
  const todo = voci.filter((v) => daPrendere(v, d.piano));
  if (!todo.length) return '';
  let s = (d.impostazioni.saluto || 'Ciao! Ecco la lista della spesa:').trim() + '\n';
  for (const r of REPARTI) {
    const g = todo.filter((v) => v.rep === r);
    if (!g.length) continue;
    s += '\n*' + r + '*\n' + g.map((v) => '• ' + maiuscola(v.nome) + (v.q != null ? ' – ' + formatQta(v.q, v.u) : '')).join('\n') + '\n';
  }
  return s.trim();
}

/** "333 123 4567" -> "393331234567", the form wa.me wants. */
export function numeroWhatsApp(t: string): string {
  let x = String(t || '').replace(/[^\d+]/g, '');
  if (x.startsWith('+')) x = x.slice(1);
  else if (x.startsWith('00')) x = x.slice(2);
  else if (/^3\d{8,9}$/.test(x)) x = '39' + x;
  return x.replace(/\D/g, '');
}

/** The editor's text back into recipe lines, keeping the aisle and basic flag of known products. */
export function leggiIngredienti(testo: string, prima: Ricetta | undefined): Riga[] {
  const noti: Record<string, Ing> = {};
  for (const i of ingredienti(prima)) for (const o of isGruppo(i) ? i.opzioni : [i]) noti[String(o.nome).toLowerCase()] = o;
  const completa = (p: Ing): Ing => {
    const o = noti[p.nome.toLowerCase()];
    return { ...p, reparto: (o && o.reparto) || indovinaReparto(p.nome), base: o && o.base != null ? o.base : sembraBase(p.nome) };
  };
  const righe = testo
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l): Riga => {
      if (!l.includes('|')) return completa(leggiRiga(l));
      let etichetta = '';
      const m = l.match(/^([^:|]{1,40}):\s*(.+)$/);
      if (m) { etichetta = m[1].trim(); l = m[2]; }
      return { scelta: etichetta || 'Scegli', opzioni: l.split('|').map((s) => s.trim()).filter(Boolean).map((s) => completa(leggiRiga(s))) };
    });
  // The Sheet tells the groups of a recipe apart by their label, so two groups with the same label
  // would come back as one: number the repeats ("Scegli", "Scegli 2").
  const viste = new Map<string, number>();
  for (const r of righe) {
    if (!isGruppo(r)) continue;
    const n = (viste.get(r.scelta.toLowerCase()) ?? 0) + 1;
    viste.set(r.scelta.toLowerCase(), n);
    if (n > 1) r.scelta = r.scelta + ' ' + n;
  }
  return righe;
}

export const pianoVuoto = (): Piano => ({ sel: {}, presi: {}, servono: {}, salse: {}, scelte: {}, salsaDi: {} });
export const datiVuoti = (): Dati => ({ ricette: [], salse: [], extra: [], piano: pianoVuoto(), impostazioni: { telefono: '', saluto: '' } });

const obj = <T,>(v: unknown): T => (v && typeof v === 'object' && !Array.isArray(v) ? { ...(v as object) } : {}) as T;
const perNome = (a: Ricetta, b: Ricetta) => String(a.nome || '').localeCompare(String(b.nome || ''), 'it');

/** Whatever the Sheet or the cache returned, in a safe shape. */
export function normalizza(raw: unknown): Dati {
  const r = obj<Record<string, unknown>>(raw);
  const pr = obj<Record<string, unknown>>(r.piano);
  const im = obj<Record<string, unknown>>(r.impostazioni);
  const lista = (v: unknown) => (Array.isArray(v) ? (v as Ricetta[]).filter((x) => x && x.id) : []);
  return {
    ricette: lista(r.ricette).sort(perNome),
    salse: lista(r.salse).sort(perNome),
    extra: (Array.isArray(r.extra) ? (r.extra as Extra[]).filter((x) => x && x.id) : []).sort((a, b) => (a.creato || 0) - (b.creato || 0)),
    piano: {
      sel: obj(pr.sel), presi: obj(pr.presi), servono: obj(pr.servono), salse: obj(pr.salse), scelte: obj(pr.scelte), salsaDi: obj(pr.salsaDi),
    },
    impostazioni: { telefono: String(im.telefono || ''), saluto: String(im.saluto || '') },
  };
}

/** `next` with every part equal to the same part of `prev` replaced by that part: if nothing
 *  changed it returns `prev` itself, and a change leaves the other parts' identity alone, so
 *  memoized components do not draw again for data that did not change. Key order is ignored. */
export function riusa<T>(prev: unknown, next: T): T {
  if (prev === next) return next;
  if (Array.isArray(next) && Array.isArray(prev)) {
    const out = next.map((x, i) => riusa(prev[i], x));
    return (out.length === prev.length && out.every((x, i) => x === prev[i]) ? prev : out) as T;
  }
  if (next && prev && typeof next === 'object' && typeof prev === 'object' && !Array.isArray(prev)) {
    const a = prev as Record<string, unknown>;
    const b = next as Record<string, unknown>;
    const chiavi = Object.keys(b);
    const out: Record<string, unknown> = {};
    for (const k of chiavi) out[k] = riusa(a[k], b[k]);
    const stesso = chiavi.length === Object.keys(a).length && chiavi.every((k) => out[k] === a[k]);
    return (stesso ? prev : out) as T;
  }
  return next;
}

const listeFatte = new WeakMap<Dati, Voce[]>();
/** costruisciLista, worked out once for each version of the data: the Lista screen and the tab's
 *  badge both ask for it. */
export function listaDi(d: Dati): Voce[] {
  let l = listeFatte.get(d);
  if (!l) { l = costruisciLista(d); listeFatte.set(d, l); }
  return l;
}

/** The picks of one meal as text, for its card: "Pesce: Nasello". */
export function sceltiTestoDa(r: Ricetta, ch: Record<string, number> | undefined): string[] {
  return ingredienti(r)
    .map((i, gi) => (isGruppo(i) ? (i.opzioni[ch?.[gi] as number] || i.opzioni[0])?.nome : null))
    .filter((x): x is string => !!x)
    .map(maiuscola);
}
