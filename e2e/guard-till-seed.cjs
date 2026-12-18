/* guard-till-seed.cjs — an e2e file that seeds window.S on a till page must wait for the till's own boot. (2026-12-18)
 * WHY: till.html's load() replaces S after pickHost(); a test that seeds first and lets that land afterwards loses the shop
 * currency and pairing (money() falls back to toFixed(2)). e2e/lib/seed-till.cjs (tillReady / seedTill) awaits TILL_BOOT.
 * RULE: a file under e2e/ that mentions till.html AND assigns window.S = … must call tillReady( or seedTill(.
 * Run: the SIT box's e2e guard step (needs no browser, no network).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const ASSIGNS_S = /window\.S\s*=[^=]/;
const USES_HELPER = /\b(?:tillReady|seedTill)\(/;
const SELF = path.basename(__filename);

const bad = [];
for (const name of fs.readdirSync(DIR)) {
  if (!/\.(?:cjs|js)$/.test(name) || name === SELF) continue;
  const src = fs.readFileSync(path.join(DIR, name), 'utf8');
  if (!/till\.html/.test(src) || !ASSIGNS_S.test(src)) continue;
  if (!USES_HELPER.test(src)) bad.push(name);
}

if (bad.length) {
  console.log('✗ these e2e files seed window.S on a till page without e2e/lib/seed-till.cjs (tillReady / seedTill):');
  bad.forEach((n) => console.log('    ' + n));
  process.exit(1);
}
console.log('✓ every e2e file that seeds window.S on a till page waits for the till boot first');
