#!/usr/bin/env node
// Measures cold start-up on the phone connected with adb, from the tap (the system's START of the
// activity) to the moment the list is on screen and usable.
//
//   node tools/misura-avvio.js app [runs]   the native app: until the app logs SPESA_PRONTA
//   node tools/misura-avvio.js pwa [runs]   the old PWA (WebAPK), only while it is still installed on
//                                           the phone: until DOMContentLoaded, when its inline
//                                           script had drawn the list from localStorage
//
// Every run force-stops the app first (and Chrome, for the PWA), so each start is cold. Times use
// the phone's clock on both ends. The phone must be unlocked with the screen on.
const { execFileSync } = require('child_process');
const os = require('os');
const path = require('path');

const ADB = process.env.ADB || path.join(os.homedir(), 'AppData/Local/Android/Sdk/platform-tools/adb');
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const APP = { pkg: 'com.pastiespesa.app', activity: 'com.pastiespesa.app/.MainActivity' };
const PWA = { pkg: 'org.chromium.webapk.a25bc6390ac78f958_v2', activity: 'org.chromium.webapk.a25bc6390ac78f958_v2/org.chromium.webapk.shell_apk.h2o.H2OOpaqueMainActivity' };

/** logcat lines with epoch timestamps (seconds.millis) since the last clear. */
function logcat() {
  return adb('logcat', '-d', '-v', 'epoch').split('\n');
}
const epochOf = (line) => Math.round(parseFloat(line.trim().split(/\s+/)[0]) * 1000);

function start(activity) {
  adb('logcat', '-c');
  const out = adb('shell', 'am', 'start', '-W', '-n', activity);
  const m = out.match(/TotalTime:\s*(\d+)/);
  return m ? Number(m[1]) : null;
}

function startEpoch(lines, pkg) {
  const l = lines.find((x) => /ActivityTaskManager: START u0/.test(x) && x.includes(pkg));
  return l ? epochOf(l) : null;
}

async function runApp() {
  adb('shell', 'am', 'force-stop', APP.pkg);
  await sleep(800);
  const total = start(APP.activity);
  let pronta = null, sync = null, t0 = null;
  for (let i = 0; i < 60 && (pronta == null || sync == null); i++) {
    await sleep(250);
    const lines = logcat();
    t0 = t0 ?? startEpoch(lines, APP.pkg);
    const p = lines.find((x) => x.includes('SPESA_PRONTA'));
    if (p && t0) pronta = epochOf(p) - t0;
    const s = lines.find((x) => x.includes('SPESA_SYNC'));
    if (s) sync = Number(s.match(/SPESA_SYNC (\d+)/)[1]);
  }
  return { primoFrame: total, listaPronta: pronta, rispostaFoglio: sync };
}

async function cdpEval(expr) {
  adb('forward', 'tcp:9222', 'localabstract:chrome_devtools_remote');
  let page = null;
  for (let i = 0; i < 40 && !page; i++) {
    await sleep(250);
    try {
      const list = await (await fetch('http://127.0.0.1:9222/json')).json();
      page = list.find((p) => p.type === 'page' && /meals-and-groceries/.test(p.url));
    } catch { /* Chrome not up yet */ }
  }
  if (!page) throw new Error('PWA page not found over DevTools');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const res = await new Promise((r) => {
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) r(m.result.result.value); };
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
  });
  ws.close();
  return res;
}

async function runPwa() {
  adb('shell', 'am', 'force-stop', PWA.pkg);
  adb('shell', 'am', 'force-stop', 'com.android.chrome');
  await sleep(1000);
  const total = start(PWA.activity);
  const t0 = startEpoch(logcat(), PWA.pkg);
  // Wait for the load and for the Sheet's answer ("Sincronizzato" in the status line).
  const v = await cdpEval(`(async () => {
    for (let i = 0; i < 80 && !/Sincronizzato|Foglio non/.test(document.querySelector('#stato')?.textContent || ''); i++) await new Promise(r => setTimeout(r, 250));
    const n = performance.getEntriesByType('navigation')[0];
    return { origin: performance.timeOrigin, dcl: n.domContentLoadedEventEnd, fcp: (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime, sync: performance.now(), stato: document.querySelector('#stato')?.textContent };
  })()`);
  const at = (ms) => (t0 && ms != null ? Math.round(v.origin + ms - t0) : null);
  return { primoFrame: total, primoContenuto: at(v.fcp), listaPronta: at(v.dcl), datiDalFoglio: at(v.sync), stato: v.stato };
}

(async () => {
  const mode = process.argv[2] || 'app';
  const runs = Number(process.argv[3] || 5);
  const out = [];
  for (let i = 0; i < runs; i++) {
    const r = mode === 'pwa' ? await runPwa() : await runApp();
    console.log(`#${i + 1}`, JSON.stringify(r));
    out.push(r);
    await sleep(1500);
  }
  const med = (k) => {
    const xs = out.map((r) => r[k]).filter((x) => typeof x === 'number').sort((a, b) => a - b);
    return xs.length ? xs[Math.floor(xs.length / 2)] : null;
  };
  const keys = Object.keys(out[0]).filter((k) => typeof out[0][k] === 'number' || out[0][k] === null);
  console.log('mediana', JSON.stringify(Object.fromEntries(keys.map((k) => [k, med(k)]))));
})().catch((e) => { console.error(e.message); process.exit(1); });
