#!/usr/bin/env node
// Measures cold start-up on the phone connected with adb, from the tap (the system's START of the
// activity) to the moment the list is on screen and usable.
//
//   node tools/misura-avvio.js app [runs]   until the app logs SPESA_PRONTA
//
// Every run force-stops the app first, so each start is cold. Times use the phone's clock on both
// ends. The phone must be unlocked with the screen on.
const { execFileSync } = require('child_process');
const os = require('os');
const path = require('path');

const ADB = process.env.ADB || path.join(os.homedir(), 'AppData/Local/Android/Sdk/platform-tools/adb');
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const APP = { pkg: 'com.pastiespesa.app', activity: 'com.pastiespesa.app/.MainActivity' };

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

(async () => {
  // argv[2] is the mode; "app" is the only one, kept so the command line stays the same.
  const runs = Number(process.argv[3] || 5);
  const out = [];
  for (let i = 0; i < runs; i++) {
    const r = await runApp();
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
