/* guard-till-seed.cjs — an e2e file that seeds window.S on a till page must wait for the till's own boot. (2026-12-18)
 * WHY: till.html's load() replaces S after pickHost(); a test that seeds first and lets that land afterwards loses the shop
 * currency and pairing (money() falls back to toFixed(2)). e2e/lib/seed-till.cjs (tillReady / seedTill) awaits TILL_BOOT.
 * RULE: a file under e2e/ that mentions till.html AND assigns window.S = … must call tillReady( or seedTill(.
 * SELF-TEST (the guard bites): runs first on inline sources — a seed without the helper must be flagged, with it must pass.
 * Run: the SIT box's e2e guard step (needs no browser, no network).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ASSIGNS_S = /window\.S\s*=[^=]/;
const USES_HELPER = /\b(?:tillReady|seedTill)\(|till-seed-ok:/;   /* till-seed-ok: <why> is a reviewed exemption */

/* is this source a till test that seeds S without waiting for the till's boot? */
function seedsWithoutBoot(src) {
  return /till\.html/.test(src) && ASSIGNS_S.test(src) && !USES_HELPER.test(src);
}

function selfTest() {
  const bare = "await p.goto(base + '/till.html');\nawait p.evaluate(() => { window.S = { shop: {} }; });";
  const fixed = "await p.goto(base + '/till.html');\nawait tillReady(p);\nawait p.evaluate(() => { window.S = { shop: {} }; });";
  const viaSeed = "await p.goto(base + '/till.html');\nawait seedTill(p, { shop: {} });\nwindow.S = {};";
  const exempt = "await p.goto(base + '/till.html');\n/* till-seed-ok: baseline recorded early */\nwindow.S = {};";
  const other = "await p.goto(base + '/books.html');\nwindow.S = {};";
  const compare = "await p.goto(base + '/till.html'); if (window.S == null) {}";
  const ok = seedsWithoutBoot(bare) === true && seedsWithoutBoot(fixed) === false && seedsWithoutBoot(viaSeed) === false
    && seedsWithoutBoot(exempt) === false && seedsWithoutBoot(other) === false && seedsWithoutBoot(compare) === false;
  if (!ok) { console.log('✗ guard-till-seed self-test: the guard does not bite (bare seed not flagged, or a helper use flagged)'); process.exit(2); }
}

selfTest();

const DIR = __dirname;
const SELF = path.basename(__filename);
const bad = [];
for (const name of fs.readdirSync(DIR)) {
  if (!/\.(?:cjs|js)$/.test(name) || name === SELF) continue;
  if (seedsWithoutBoot(fs.readFileSync(path.join(DIR, name), 'utf8'))) bad.push(name);
}

if (bad.length) {
  console.log('✗ these e2e files seed window.S on a till page without e2e/lib/seed-till.cjs (tillReady / seedTill):');
  bad.forEach((n) => console.log('    ' + n));
  process.exit(1);
}
console.log('✓ guard bites (self-test) · every e2e file that seeds window.S on a till page waits for the till boot first');
