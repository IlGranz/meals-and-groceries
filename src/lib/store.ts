// The app's data: a copy of the Google Sheet kept on the phone, and a queue of changes waiting to
// reach the Sheet. The screens read and change the local copy only, so the app opens and reacts
// at once whatever the network does; the queue is sent in the background, in order, and survives
// closing the app. The Sheet is reached through the Apps Script in apps-script/Codice.gs.
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import {
  datiVuoti, indovinaReparto, leggiRiga, normalizza, riusa,
  type Dati, type Extra, type Impostazioni, type Piano, type Riga,
} from './spesa';

export type Collegamento = { u: string; c: string };
export type Sync = {
  /** ok: up to date · invio: talking to the Sheet · offline: no network · errore: the Sheet said no */
  stato: 'ok' | 'invio' | 'offline' | 'errore';
  ultima: number | null;
  inAttesa: number;
  errore: string | null;
};
type Azione =
  | { azione: 'salvaStato'; chiave: 'piano' | 'impostazioni'; valore: unknown }
  | { azione: 'salvaRicetta'; tipo: 'ricette' | 'salse'; id: string; dati: unknown }
  | { azione: 'eliminaRicetta'; tipo: 'ricette' | 'salse'; id: string }
  | { azione: 'aggiungiExtra'; item: Extra }
  | { azione: 'togliExtra'; ids: string[] };

export type Stato = {
  collegamento: Collegamento | null;
  /** null until the first answer from the Sheet, on a phone that has never loaded the data. */
  dati: Dati | null;
  sync: Sync;
  vibrazione: boolean;
};

/* ---------- local storage: read once, synchronously, before the first screen draws ---------- */

const K = { collegamento: 'collegamento', dati: 'dati', coda: 'coda', ultima: 'ultimaSync', vibrazione: 'vibrazione' };
function leggi<T>(k: string): T | null {
  try {
    const v = Storage.getItemSync(k);
    return v == null ? null : (JSON.parse(v) as T);
  } catch {
    return null;
  }
}
function scrivi(k: string, v: unknown) {
  Storage.setItemAsync(k, JSON.stringify(v)).catch(() => {});
}
function cancella(k: string) {
  Storage.removeItemAsync(k).catch(() => {});
}

let coda: Azione[] = leggi<Azione[]>(K.coda) ?? [];
const datiSalvati = leggi<unknown>(K.dati);
let stato: Stato = {
  collegamento: leggi<Collegamento>(K.collegamento),
  dati: datiSalvati ? normalizza(datiSalvati) : null,
  sync: { stato: 'ok', ultima: leggi<number>(K.ultima), inAttesa: coda.length, errore: null },
  vibrazione: leggi<boolean>(K.vibrazione) ?? true,
};

const ascoltatori = new Set<() => void>();
function aggiorna(next: Partial<Stato>) {
  stato = { ...stato, ...next };
  ascoltatori.forEach((f) => f());
}
const iscrivi = (f: () => void) => {
  ascoltatori.add(f);
  return () => { ascoltatori.delete(f); };
};
export const leggiStato = () => stato;
/** One part of the app's state, read inside a component. The component re-renders only when that
 *  part changes: the selector must return a value that keeps its identity (no new objects). */
export function useStato<T>(selettore: (s: Stato) => T): T {
  return useSyncExternalStore(iscrivi, () => selettore(stato));
}
export const useDati = () => useStato((s) => s.dati);
export const useSync = () => useStato((s) => s.sync);
export const useCollegamento = () => useStato((s) => s.collegamento);
export const useVibrazione = () => useStato((s) => s.vibrazione);

// The data are written to disk at most every 300 ms: a burst of taps costs one write.
let datiTimer: ReturnType<typeof setTimeout> | null = null;
function salvaDati() {
  if (datiTimer) return;
  datiTimer = setTimeout(() => {
    datiTimer = null;
    if (stato.dati) scrivi(K.dati, stato.dati);
  }, 300);
}
function cambiaDati(fn: (d: Dati) => Dati) {
  aggiorna({ dati: fn(stato.dati ?? datiVuoti()) });
  salvaDati();
}
function setSync(s: Partial<Sync>) {
  aggiorna({ sync: { ...stato.sync, ...s, inAttesa: coda.length } });
}

/* ---------- talking to the Sheet ---------- */

class ErroreFoglio extends Error {
  constructor(message: string, readonly codice: boolean, readonly rifiuto = false) { super(message); }
}

// What the script answers when it refuses a change for good (see esegui and the validations in
// apps-script/Codice.gs). Any other failure (busy lock, quota, a timeout, an HTML error page) is
// temporary: the change stays in the queue and is sent again.
const RIFIUTI = ['richiesta', 'azione sconosciuta', 'tipo sconosciuto', 'id mancante', 'prodotto non valido', 'chiave non valida'];

async function chiama(cfg: Collegamento, body: object): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(cfg.u, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ codice: cfg.c, ...body }),
      signal: ctl.signal,
    });
    let j: { ok?: boolean; errore?: string; dati?: unknown };
    try {
      j = await r.json();
    } catch {
      throw new ErroreFoglio('risposta', false);
    }
    if (!j.ok) throw new ErroreFoglio(j.errore || 'errore', j.errore === 'codice', RIFIUTI.includes(j.errore ?? ''));
    return j.dati;
  } finally {
    clearTimeout(timer);
  }
}

let occupato = false;
let rinfresca = false;
let tentativi = 0;
let riprova: ReturnType<typeof setTimeout> | null = null;
const ATTESE = [3000, 10000, 30000, 60000];

function salvaCoda() {
  if (coda.length) scrivi(K.coda, coda);
  else cancella(K.coda);
}

/** Sends the queue, in order; then, if asked, reads the Sheet once more. One run at a time. */
async function sincronizza() {
  const cfg = stato.collegamento;
  if (occupato || !cfg) return;
  if (!coda.length && !rinfresca) return;
  occupato = true;
  if (riprova) { clearTimeout(riprova); riprova = null; }
  setSync({ stato: 'invio' });
  let rifiutata = false;
  const inizio = Date.now();
  try {
    while (coda.length || rinfresca) {
      const azione = coda[0];
      if (!azione) rinfresca = false;
      let dati: unknown;
      try {
        dati = await chiama(cfg, azione ?? {});
      } catch (e) {
        if (e instanceof ErroreFoglio && e.rifiuto && azione) {
          // The Sheet refused this change: drop it, or it would block every change after it.
          coda.shift();
          salvaCoda();
          rifiutata = true;
          setSync({ errore:'Il Foglio non ha accettato una modifica: ricarico i dati.' });
          rinfresca = true;
          continue;
        }
        throw e;
      }
      if (azione) { coda.shift(); salvaCoda(); }
      // The Sheet answers with all the data. Take them only when nothing local is still waiting,
      // or they would undo the changes still in the queue.
      if (!coda.length && stato.collegamento === cfg) {
        // Most answers (the minute-by-minute refresh) hold what the phone already has: keep the
        // current objects then, so nothing re-renders and nothing is written to disk. When only
        // a part changed, the unchanged parts keep their identity.
        const nuovi = normalizza(dati);
        const prima = stato.dati;
        const uguale = prima ? riusa(prima, nuovi) : nuovi;
        if (uguale !== prima) {
          aggiorna({ dati: uguale });
          salvaDati();
        }
      }
    }
    tentativi = 0;
    const ora = Date.now();
    // For the start-up measurement (tools/misura-avvio.js): how long the Sheet took to answer.
    console.log('SPESA_SYNC ' + (ora - inizio));
    scrivi(K.ultima, ora);
    setSync({ stato: 'ok', ultima: ora, errore: rifiutata ? stato.sync.errore : null });
  } catch (e) {
    if (e instanceof ErroreFoglio && e.codice) {
      scollega();
      setSync({ stato: 'errore', errore: 'Il collegamento al Foglio non è più valido: collega di nuovo l\'app.' });
    } else if (e instanceof ErroreFoglio) {
      setSync({ stato: 'errore', errore: 'Il Foglio non risponde come dovrebbe. Riprovo tra poco.' });
      programma();
    } else {
      setSync({ stato: 'offline', errore: null });
      programma();
    }
  } finally {
    occupato = false;
  }
  // Something arrived while the last request was in flight.
  if (coda.length && stato.sync.stato === 'ok') sincronizza();
}

function programma() {
  if (riprova) clearTimeout(riprova);
  const attesa = ATTESE[Math.min(tentativi, ATTESE.length - 1)];
  tentativi++;
  riprova = setTimeout(() => { riprova = null; rinfresca = true; sincronizza(); }, attesa);
}

function invia(a: Azione) {
  // Several taps on the plan become one request: only its latest state matters.
  if (a.azione === 'salvaStato') {
    const i = coda.findIndex((x, n) => (n > 0 || !occupato) && x.azione === 'salvaStato' && x.chiave === a.chiave);
    if (i >= 0) coda.splice(i, 1);
  }
  coda.push(a);
  salvaCoda();
  setSync({});
  sincronizza();
}

/** Reads the Sheet again (on start, when the app comes back to the front, every minute). */
export function aggiornaDalFoglio() {
  rinfresca = true;
  sincronizza();
}

let avviato = false;
/** Starts the background sync. Call once, after the first screen has drawn. */
export function avviaSincronizzazione() {
  if (avviato) return;
  avviato = true;
  aggiornaDalFoglio();
  AppState.addEventListener('change', (s) => { if (s === 'active') aggiornaDalFoglio(); });
  setInterval(() => { if (AppState.currentState === 'active' && !coda.length) aggiornaDalFoglio(); }, 60000);
}

/* ---------- connecting the phone to the Sheet ---------- */

/** Reads the link the Sheet's impostaCodice gives (…#collega=…) out of any pasted text. */
export function leggiLink(testo: string): Collegamento | null {
  const m = String(testo).match(/collega=([\w=-]+)/);
  if (!m) return null;
  try {
    const o = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof o.u === 'string' && /^https:\/\/script\.google\.com\//.test(o.u) && o.c) return { u: o.u, c: String(o.c) };
  } catch {
    // not a link of ours
  }
  return null;
}

export function collega(cfg: Collegamento) {
  coda = [];
  salvaCoda();
  scrivi(K.collegamento, cfg);
  cancella(K.dati);
  aggiorna({ collegamento: cfg, dati: null, sync: { stato: 'ok', ultima: null, inAttesa: 0, errore: null } });
  aggiornaDalFoglio();
}

export function scollega() {
  coda = [];
  salvaCoda();
  cancella(K.collegamento);
  cancella(K.dati);
  cancella(K.ultima);
  aggiorna({ collegamento: null, dati: null });
}

/* ---------- changes ---------- */

const piano = () => (stato.dati ?? datiVuoti()).piano;
function cambiaPiano(fn: (p: Piano) => Piano) {
  cambiaDati((d) => ({ ...d, piano: fn(d.piano) }));
  invia({ azione: 'salvaStato', chiave: 'piano', valore: piano() });
}
const conValore = <T,>(o: Record<string, T>, k: string, v: T | null) => {
  const n = { ...o };
  if (v == null || v === false || v === 0) delete n[k];
  else n[k] = v;
  return n;
};

/** Ticks a product as taken (or, for a house basic, as missing). */
export function spunta(k: string, base: boolean, on: boolean) {
  cambiaPiano((p) => (base ? { ...p, servono: conValore(p.servono, k, on) } : { ...p, presi: conValore(p.presi, k, on) }));
}

export function cambiaPasto(id: string, delta: number) {
  cambiaPiano((p) => ({ ...p, sel: conValore(p.sel, id, Math.max(0, (p.sel[id] || 0) + delta)) }));
}

export function cambiaSalsa(id: string, delta: number) {
  cambiaPiano((p) => ({ ...p, salse: conValore(p.salse, id, Math.max(0, (p.salse[id] || 0) + delta)) }));
}

/** The alternatives and sauce picked in the sheet; aggiungi also puts one more of the meal on the list. */
export function scegli(id: string, scelte: Record<string, number>, salsa: string | null, aggiungi: boolean) {
  cambiaPiano((p) => ({
    ...p,
    scelte: Object.keys(scelte).length ? { ...p.scelte, [id]: scelte } : p.scelte,
    salsaDi: salsa == null ? p.salsaDi : { ...p.salsaDi, [id]: salsa },
    sel: aggiungi ? { ...p.sel, [id]: (p.sel[id] || 0) + 1 } : p.sel,
  }));
}

const nuovoId = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** "2 l latte" on the list. Returns the product, or null for empty text. */
export function aggiungiExtra(testo: string): Extra | null {
  const t = testo.trim();
  if (!t) return null;
  const p = leggiRiga(t);
  const item: Extra = { id: nuovoId('x'), ...p, reparto: indovinaReparto(p.nome), creato: Date.now() };
  cambiaDati((d) => ({ ...d, extra: [...d.extra, item] }));
  invia({ azione: 'aggiungiExtra', item });
  return item;
}

/** Takes single products off the list; returns them, for Undo. */
export function togliExtra(ids: string[]): Extra[] {
  const tolti = (stato.dati?.extra ?? []).filter((e) => ids.includes(e.id));
  cambiaDati((d) => ({ ...d, extra: d.extra.filter((e) => !ids.includes(e.id)) }));
  invia({ azione: 'togliExtra', ids });
  return tolti;
}

export function rimettiExtra(items: Extra[]) {
  for (const it of items) {
    const item = { ...it, id: nuovoId('x') };
    cambiaDati((d) => ({ ...d, extra: [...d.extra, item] }));
    invia({ azione: 'aggiungiExtra', item });
  }
}

/** A new shopping trip: no meals, no ticks, no single products. Recipes stay. */
export function svuotaLista() {
  const ids = (stato.dati?.extra ?? []).map((e) => e.id);
  cambiaPiano((p) => ({ ...p, sel: {}, presi: {}, servono: {}, salse: {} }));
  if (ids.length) {
    cambiaDati((d) => ({ ...d, extra: [] }));
    invia({ azione: 'togliExtra', ids });
  }
}

export function salvaImpostazioni(imp: Partial<Impostazioni>) {
  cambiaDati((d) => ({ ...d, impostazioni: { ...d.impostazioni, ...imp } }));
  invia({ azione: 'salvaStato', chiave: 'impostazioni', valore: (stato.dati ?? datiVuoti()).impostazioni });
}

export type DatiRicetta = { nome: string; porzioni: number | null; note: string; ingredienti: Riga[]; salse?: string[] };

export function salvaRicetta(tipo: 'ricette' | 'salse', id: string | null, dati: DatiRicetta) {
  const rid = id ?? nuovoId(tipo === 'salse' ? 's' : 'r');
  const record = { id: rid, ...dati };
  cambiaDati((d) => {
    const lista = d[tipo].filter((r) => r.id !== rid).concat(record);
    lista.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'it'));
    return { ...d, [tipo]: lista };
  });
  invia({ azione: 'salvaRicetta', tipo, id: rid, dati: { ...dati, aggiornato: Date.now() } });
  return rid;
}

export function eliminaRicetta(tipo: 'ricette' | 'salse', id: string) {
  cambiaDati((d) => ({ ...d, [tipo]: d[tipo].filter((r) => r.id !== id) }));
  invia({ azione: 'eliminaRicetta', tipo, id });
  cambiaPiano((p) => {
    if (tipo === 'salse') {
      const salsaDi = Object.fromEntries(Object.entries(p.salsaDi).filter(([, s]) => s !== id));
      return { ...p, salse: conValore(p.salse, id, null), salsaDi };
    }
    // Forget the meal's picks too, or they pile up in the Sheet's "piano" cell.
    const scelte = { ...p.scelte };
    delete scelte[id];
    const salsaDi = { ...p.salsaDi };
    delete salsaDi[id];
    return { ...p, sel: conValore(p.sel, id, null), scelte, salsaDi };
  });
}

export function impostaVibrazione(on: boolean) {
  scrivi(K.vibrazione, on);
  aggiorna({ vibrazione: on });
}
