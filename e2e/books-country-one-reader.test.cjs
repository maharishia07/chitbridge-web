/**
 * books-country-one-reader.test.cjs - BAS-FIRM-SEAT-1 (22 Dec 2026): a decision about the BOOKS on a page never reads the viewer's own /me country (CBAvatar.shopCountry).
 * OWNS      the guard: the BAS return mode reads the books' country (BK.country); CBAvatar.shopCountry() is read only by the viewer-status files and by three words readers frozen at their count until they move to the books' country.
 * CALLED BY .github/workflows/ci.yml (Offline guards). No browser, no network.
 *   node e2e/books-country-one-reader.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path');
let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) failed++; };
const PUB = path.join(__dirname, '..', 'public');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(path.join(dir, d.name)) : /\.(js|html)$/.test(d.name) ? [path.join(dir, d.name)] : []);
/* the viewer's own /me country is a STATUS (Home says whether the shop was read; Standards opens on the viewer's shop): these may read it */
const VIEWER_STATUS = new Set(['avatar.js', 'home2-first.js', 'standards.html']);
/* words readers that still use the viewer's country on a page a firm seat acts on (nav words, stock word, pack tag, pay details): frozen, so no new one appears; each moves to the books' country in its own slice */
const FROZEN = { 'shell.js': 3, 'helpers.js': 3, 'shop-time.js': 2, 'cap-pay-details.js': 2 };
const count = (text) => (text.match(/\b(?:CBAvatar|avatar|root\.CBAvatar)\.shopCountry\b/g) || []).length;
const seen = {};
walk(PUB).forEach((f) => { const n = count(fs.readFileSync(f, 'utf8')); if (n && !VIEWER_STATUS.has(path.basename(f))) seen[path.basename(f)] = n; });
const over = Object.keys(seen).filter((f) => seen[f] > (FROZEN[f] || 0));
ok(over.length === 0, 'no file reads CBAvatar.shopCountry past its frozen count (' + over.map((f) => f + ' ' + seen[f]).join(', ') + ')');
const close = fs.readFileSync(path.join(PUB, 'app/cap-period-close.js'), 'utf8');
ok(/BK\.country/.test(close) && !/shopCountry/.test(close.replace(/\/\*[\s\S]*?\*\//g, '')), 'the BAS return mode (peReturnFromRail) reads the books country (BK.country), not the viewer\'s');
ok(/BK\.country = countryCode/.test(fs.readFileSync(path.join(PUB, 'app/accounts-page-start.js'), 'utf8')), 'the accounts page names its books country from the ledger status (noteHealth)');
process.exit(failed ? 1 : 0);
