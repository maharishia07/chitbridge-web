/**
 * tools/engine-check.cjs — READ-ONLY: do the engines a box serves match this checkout, its versions.json and its lock? (engine-integrity-1223, the Sunday step 0)
 *
 * OWNS      the one answer "is the box serving the engine files this branch adopted"
 * CALLED BY a person or lane before a demo: node tools/engine-check.cjs https://<box> [checkout]   (run from a checkout of the ref the box was levelled to)
 * FLOW      GET /engine/versions.json and every /engine/NAME.js it names -> sha256 of the served bytes (CRLF read as LF) against the same file here ->
 *           versions.json served against versions.json here -> every pin of engines.lock.json against the version of the same name -> exit 1 on any difference
 * CARD      28-platform-and-operations/engine-integrity
 * OWNER     cb-platform
 * RISK      plain
 * Changes nothing, on the box or here; GET only.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const base = String(process.argv[2] || '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) { console.error('usage: node tools/engine-check.cjs https://<box>'); process.exit(2); }
const ROOT = process.argv[3] ? path.resolve(process.argv[3]) : path.join(__dirname, '..'); /* a checkout to compare with; default is this one */
const sha256Of = (buf) => crypto.createHash('sha256').update(String(buf.toString('latin1')).replace(/\r\n/g, '\n'), 'latin1').digest('hex');
async function fetchBytes(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(url + ' -> ' + res.status);
  return Buffer.from(await res.arrayBuffer());
}
(async () => {
  const differences = [];
  const served = JSON.parse((await fetchBytes(base + '/engine/versions.json')).toString('utf8'));
  const here = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/engine/versions.json'), 'utf8'));
  const pins = JSON.parse(fs.readFileSync(path.join(ROOT, 'engines.lock.json'), 'utf8')).pins;
  Object.keys(here.engines).forEach((n) => { if (served.engines[n] !== here.engines[n]) differences.push(n + ': box says ' + served.engines[n] + ', checkout says ' + here.engines[n]); });
  Object.keys(pins).forEach((n) => { if (here.engines[n] && here.engines[n] !== 'unversioned' && here.engines[n] !== pins[n]) differences.push(n + ': versions.json ' + here.engines[n] + ' but the lock pins ' + pins[n]); });
  let checked = 0;
  for (const name of Object.keys(here.engines)) {
    const file = path.join(ROOT, 'public/engine', name + '.js');
    if (!fs.existsSync(file)) continue;
    const body = await fetchBytes(base + '/engine/' + name + '.js').catch((e) => { differences.push(String(e.message)); return null; });
    if (body && sha256Of(body) !== sha256Of(fs.readFileSync(file))) differences.push(name + ': the box serves different bytes than this checkout');
    checked += 1;
  }
  console.log('engine-check ' + base + ': ' + checked + ' engine files compared, ' + differences.length + ' differences' + (differences.length ? '\n  ' + differences.join('\n  ') : ' - the box serves the adopted engines'));
  process.exitCode = differences.length ? 1 : 0; /* not process.exit(): it cut open sockets and crashed Node on Windows */
})().catch((failure) => { console.error('engine-check: ' + failure.message); process.exitCode = 2; });
