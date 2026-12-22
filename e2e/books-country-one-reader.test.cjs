/**
 * books-country-one-reader.test.cjs - BAS-FIRM-SEAT-1 (22 Dec 2026): a per-country word or mode of the BOOKS on a page reads CBAvatar.booksCountry(), never the viewer's own /me country.
 * OWNS      the guard: CBAvatar.shopCountry() (the viewer's /me, a firm's own for a firm seat) is read only where it is a status of the viewer, and the books readers use the one booksCountry().
 * CALLED BY .github/workflows/ci.yml (Offline guards). No browser, no network.
 *   node e2e/books-country-one-reader.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path');
let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) failed++; };
const PUB = path.join(__dirname, '..', 'public');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(path.join(dir, d.name)) : /\.(js|html)$/.test(d.name) ? [path.join(dir, d.name)] : []);
/* the viewer's own /me country is a STATUS (Home says whether the shop was read; Standards opens on the viewer's shop): these may read it; nothing else may */
const VIEWER_STATUS = new Set(['avatar.js', 'home2-first.js', 'standards.html']);
const readers = walk(PUB).filter((f) => /\b(?:CBAvatar|avatar)\.shopCountry\b/.test(fs.readFileSync(f, 'utf8')) && !VIEWER_STATUS.has(path.basename(f)));
ok(readers.length === 0, 'no page file but the viewer-status readers reads CBAvatar.shopCountry (' + readers.map((f) => path.basename(f)).join(', ') + ')');
for (const f of ['app/shell.js', 'app/helpers.js', 'app/shop-time.js', 'app/cap-period-close.js']) ok(/booksCountry/.test(fs.readFileSync(path.join(PUB, f), 'utf8')), f + ' reads the one booksCountry()');
const avatar = fs.readFileSync(path.join(PUB, 'app/avatar.js'), 'utf8');
ok(/noteBooksCountry: noteBooksCountry, booksCountry: booksCountry/.test(avatar), 'avatar.js exports noteBooksCountry and booksCountry');
ok(/noteBooksCountry/.test(fs.readFileSync(path.join(PUB, 'app/accounts-page-start.js'), 'utf8')), 'the accounts page names its books country from the ledger status (noteHealth)');
process.exit(failed ? 1 : 0);
