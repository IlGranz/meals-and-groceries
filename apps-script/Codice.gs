/**
 * Pasti e spesa: bridge between the "App spesa" Google Sheet and the phone app.
 *
 * Setup (once):
 *  1. In the "App spesa" Sheet: Extensions > Apps Script (or a new project on script.google.com;
 *     then ID_FOGLIO below says which Sheet to use). Delete what is there and paste this whole file.
 *  2. Save (disk icon).
 *  3. Top right: Deploy > New deployment > type "Web app".
 *     Execute as: "Me". Who has access: "Anyone". Then "Deploy" and authorize.
 *  4. Copy the web app URL (ending in /exec) into URL_APP_WEB below and save.
 *  5. Pick the "impostaCodice" function in the toolbar and press "Run".
 *     The execution log shows a link: copy it, open the app on the phone and tap "Incolla e collega".
 *     (The Claude skill takes the same link: python spesa.py collega.)
 *
 * Nobody can read or change the data without the secret code created by impostaCodice.
 */

// Only the part after #collega= matters: the app and the Claude skill read it. The address in front
// is the old PWA's, kept so links stay in the form both already accept.
const APP_URL = 'https://ilgranz.github.io/meals-and-groceries/';
const COLONNE = ['id', 'nome', 'porzioni', 'note', 'salse', 'scelta', 'ingrediente', 'qta', 'unita', 'reparto', 'base'];
const COLONNE_EXTRA = ['id', 'nome', 'qta', 'unita', 'reparto', 'creato'];
// If the script is not bound to the Sheet, it opens it from here (id from the Sheet's URL).
const ID_FOGLIO = '1SUEeNytNOjrUzVoRL_1vnzgjl9SOFJ6Vt1tFncMDZtc';
// Web app URL: Deploy > Manage deployments > URL (ends in /exec).
// From the editor Google only returns the test URL (/dev), which does not work from the phone.
const URL_APP_WEB = 'https://script.google.com/macros/s/AKfycbzLmAy58cr3Mecp1XRnSgRxJum45Lb8slWJq0_EouPAYXlUMinC4fjDjuX9PLFl_lc/exec';
const SCHEDE = { ricette: 'Ricette', salse: 'Salse', extra: 'Extra', stato: 'Stato' };

function apriFoglio() {
  return SpreadsheetApp.getActive() || SpreadsheetApp.openById(ID_FOGLIO);
}

/* ---------- run by hand ---------- */

function impostaCodice() {
  const codice = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  PropertiesService.getScriptProperties().setProperty('CODICE', codice);
  const url = URL_APP_WEB || ScriptApp.getService().getUrl();
  if (!url || /\/dev$/.test(url)) {
    Logger.log('Prima fai "Esegui il deployment > Nuovo deployment" come App web, copia in URL_APP_WEB (qui sopra) l\'indirizzo che finisce con /exec, salva ed esegui di nuovo impostaCodice.');
    return;
  }
  const chiave = Utilities.base64EncodeWebSafe(JSON.stringify({ u: url, c: codice }));
  Logger.log('Copia questo link e incollalo nell\'app con «Incolla e collega» (non condividerlo con altri):');
  Logger.log(APP_URL + '#collega=' + chiave);
}

function preparaFoglio() {
  const ss = apriFoglio();
  const crea = (nome, intestazioni) => {
    let sh = ss.getSheetByName(nome);
    if (!sh) sh = ss.insertSheet(nome);
    if (sh.getLastRow() === 0) sh.appendRow(intestazioni);
    sh.setFrozenRows(1);
  };
  crea(SCHEDE.ricette, COLONNE);
  crea(SCHEDE.salse, COLONNE);
  crea(SCHEDE.extra, COLONNE_EXTRA);
  crea(SCHEDE.stato, ['chiave', 'valore']);
}

/* ---------- requests from the app ---------- */

function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { return risposta({ ok: false, errore: 'richiesta' }); }
  const codice = PropertiesService.getScriptProperties().getProperty('CODICE');
  if (!codice || body.codice !== codice) return risposta({ ok: false, errore: 'codice' });
  const lock = LockService.getScriptLock();
  // A busy script is a temporary failure: the app keeps the change and sends it again.
  try { lock.waitLock(15000); } catch (err) { return risposta({ ok: false, errore: 'occupato' }); }
  try {
    if (body.azione) esegui(body);
    return risposta({ ok: true, dati: leggiTutto() });
  } catch (err) {
    return risposta({ ok: false, errore: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return risposta({ ok: true, messaggio: 'Il ponte di Pasti e spesa è attivo.' });
}

function risposta(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function esegui(b) {
  switch (b.azione) {
    case 'salvaRicetta': salvaRicetta(b.tipo, b.id, b.dati); break;
    case 'eliminaRicetta': eliminaRighe(scheda(b.tipo), b.id); break;
    case 'aggiungiExtra': aggiungiExtra(b.item); break;
    case 'togliExtra': (b.ids || []).forEach(id => eliminaRighe(SCHEDE.extra, id)); break;
    case 'salvaStato': salvaStato(b.chiave, b.valore); break;
    default: throw new Error('azione sconosciuta');
  }
}

/* ---------- reading ---------- */

function foglio(nome) {
  const ss = apriFoglio();
  let sh = ss.getSheetByName(nome);
  if (!sh) { preparaFoglio(); sh = ss.getSheetByName(nome); }
  return sh;
}

function numero(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return isFinite(n) ? n : null;
}

function leggiRicette(nomeScheda) {
  const v = foglio(nomeScheda).getDataRange().getValues();
  const elenco = [], perId = {};
  for (let r = 1; r < v.length; r++) {
    const riga = v[r];
    const id = String(riga[0]).trim();
    if (!id) continue;
    let rec = perId[id];
    if (!rec) { rec = perId[id] = { id: id, nome: '', porzioni: null, note: '', salse: [], ingredienti: [] }; elenco.push(rec); }
    if (riga[1] !== '' && !rec.nome) rec.nome = String(riga[1]);
    if (riga[2] !== '' && rec.porzioni === null) rec.porzioni = numero(riga[2]);
    if (riga[3] !== '' && !rec.note) rec.note = String(riga[3]);
    if (riga[4] !== '' && !rec.salse.length) rec.salse = String(riga[4]).split(',').map(s => s.trim()).filter(String);
    const nome = String(riga[6]).trim();
    if (!nome) continue;
    const ing = { nome: nome, qta: numero(riga[7]), unita: String(riga[8] || '').trim(), reparto: String(riga[9] || '').trim() };
    const base = String(riga[10]).trim().toLowerCase();
    if (base) ing.base = ['sì', 'si', 'x', 'true', 'vero'].indexOf(base) >= 0;
    const scelta = String(riga[5]).trim();
    if (scelta) {
      let g = rec.ingredienti.find(i => i.scelta === scelta);
      if (!g) { g = { scelta: scelta, opzioni: [] }; rec.ingredienti.push(g); }
      g.opzioni.push(ing);
    } else {
      rec.ingredienti.push(ing);
    }
  }
  return elenco;
}

function leggiExtra() {
  const v = foglio(SCHEDE.extra).getDataRange().getValues();
  const out = [];
  for (let r = 1; r < v.length; r++) {
    const id = String(v[r][0]).trim();
    if (!id) continue;
    out.push({ id: id, nome: String(v[r][1]), qta: numero(v[r][2]), unita: String(v[r][3] || ''), reparto: String(v[r][4] || ''), creato: numero(v[r][5]) || 0 });
  }
  return out;
}

function leggiStato() {
  const v = foglio(SCHEDE.stato).getDataRange().getValues();
  const out = {};
  for (let r = 1; r < v.length; r++) {
    const k = String(v[r][0]).trim();
    if (!k) continue;
    try { out[k] = JSON.parse(v[r][1]); } catch (err) { out[k] = {}; }
  }
  return out;
}

function leggiTutto() {
  const stato = leggiStato();
  return {
    ricette: leggiRicette(SCHEDE.ricette),
    salse: leggiRicette(SCHEDE.salse),
    extra: leggiExtra(),
    piano: stato.piano || {},
    impostazioni: stato.impostazioni || {}
  };
}

/* ---------- writing ---------- */

function scheda(tipo) {
  if (tipo === 'ricette') return SCHEDE.ricette;
  if (tipo === 'salse') return SCHEDE.salse;
  throw new Error('tipo sconosciuto');
}

function eliminaRighe(nomeScheda, id) {
  const sh = foglio(nomeScheda);
  const v = sh.getDataRange().getValues();
  // Delete from the bottom, a block of adjacent rows at a time: one call per row is slow.
  let fine = -1;
  for (let r = v.length - 1; r >= 0; r--) {
    const mia = r >= 1 && String(v[r][0]).trim() === String(id);
    if (mia && fine < 0) fine = r;
    if (fine >= 0 && !mia) { sh.deleteRows(r + 2, fine - r); fine = -1; }
  }
}

function righeRicetta(id, d) {
  const righe = [];
  let prima = true;
  const testa = () => {
    const t = prima ? [id, d.nome || '', d.porzioni || '', d.note || '', (d.salse || []).join(', ')] : [id, '', '', '', ''];
    prima = false;
    return t;
  };
  const riga = (scelta, i) => testa().concat([scelta, i.nome || '', i.qta === null || i.qta === undefined ? '' : i.qta, i.unita || '', i.reparto || '', i.base === true ? 'sì' : i.base === false ? 'no' : '']);
  (d.ingredienti || []).forEach(i => {
    if (Array.isArray(i.opzioni)) i.opzioni.forEach(o => righe.push(riga(i.scelta || 'Scegli', o)));
    else righe.push(riga('', i));
  });
  if (!righe.length) righe.push(testa().concat(['', '', '', '', '', '']));
  return righe;
}

function salvaRicetta(tipo, id, dati) {
  if (!id) throw new Error('id mancante');
  const nome = scheda(tipo);
  eliminaRighe(nome, id);
  const righe = righeRicetta(id, dati || {});
  const sh = foglio(nome);
  sh.getRange(sh.getLastRow() + 1, 1, righe.length, COLONNE.length).setValues(righe);
}

function aggiungiExtra(it) {
  if (!it || !it.id) throw new Error('prodotto non valido');
  // The app may send the same change twice (a request that timed out but went through).
  if (leggiExtra().some(e => e.id === String(it.id))) return;
  foglio(SCHEDE.extra).appendRow([it.id, it.nome || '', it.qta === null || it.qta === undefined ? '' : it.qta, it.unita || '', it.reparto || '', it.creato || Date.now()]);
}

function salvaStato(chiave, valore) {
  if (['piano', 'impostazioni'].indexOf(chiave) < 0) throw new Error('chiave non valida');
  const sh = foglio(SCHEDE.stato);
  const v = sh.getDataRange().getValues();
  const testo = JSON.stringify(valore || {});
  for (let r = 1; r < v.length; r++) {
    if (String(v[r][0]).trim() === chiave) { sh.getRange(r + 1, 2).setValue(testo); return; }
  }
  sh.appendRow([chiave, testo]);
}
