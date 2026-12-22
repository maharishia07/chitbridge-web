/**
 * books-country-one-reader.test.cjs - BAS-FIRM-SEAT-1 (22 Dec 2026): a decision about the BOOKS on a page never reads the viewer's own /me country (CBAvatar.shopCountry).
 * OWNS      the guard: the books readers use CBAvatar.booksCountry(); CBAvatar.shopCountry() (the viewer's /me) is read only by the viewer-status files.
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
/* no other reader: every per-country word or mode of the books reads CBAvatar.booksCountry() (a firm seat acting for a client reads the CLIENT's country) */
const FROZEN = {};
const count = (text) => (text.match(/\b(?:CBAvatar|avatar|root\.CBAvatar)\.shopCountry\b/g) || []).length;
const seen = {};
walk(PUB).forEach((f) => { const n = count(fs.readFileSync(f, 'utf8')); if (n && !VIEWER_STATUS.has(path.basename(f))) seen[path.basename(f)] = n; });
const over = Object.keys(seen).filter((f) => seen[f] > (FROZEN[f] || 0));
ok(over.length === 0, 'no file reads CBAvatar.shopCountry past its frozen count (' + over.map((f) => f + ' ' + seen[f]).join(', ') + ')');
for (const f of ['app/shell.js', 'app/helpers.js', 'app/shop-time.js', 'app/cap-pay-details.js', 'app/cap-period-close.js']) ok(/booksCountry/.test(fs.readFileSync(path.join(PUB, f), 'utf8')), f + ' reads the one booksCountry()');
const avatar = fs.readFileSync(path.join(PUB, 'app/avatar.js'), 'utf8');
ok(/noteBooksCountry: noteBooksCountry, booksCountry: booksCountry/.test(avatar), 'avatar.js exports noteBooksCountry and booksCountry');
ok(/CBAvatar\.noteBooksCountry\(code\)/.test(fs.readFileSync(path.join(PUB, 'app/accounts-page-start.js'), 'utf8')), 'the accounts page names its books country from the ledger status (noteCountryOf)');
/* the owner seat sees nothing new: the books' country IS the shop's own, so booksCountry() answers what shopCountry() did; a page that declares none falls back to it; a firm seat's declared client country wins over the firm's /me */
const vm = require('vm');
const src = (avatar.match(/  var BOOKS_COUNTRY = null;[^\n]*\n  function noteBooksCountry[^\n]*\n/) || [''])[0];
const run = (shop, note) => { const cx = vm.createContext({ SHOP_COUNTRY: shop }); vm.runInContext(src + (note === undefined ? '' : 'noteBooksCountry(' + JSON.stringify(note) + ');') + 'this.out = booksCountry();', cx); return cx.out; };
ok(src.length > 0, 'the booksCountry source is found in avatar.js');
ok(run('AU') === 'AU' && run('IN', 'IN') === 'IN' && run('AU', 'au') === 'AU', 'owner seat: booksCountry() = the shop\'s own country, declared or not (nothing visible changes)');
ok(run('IN', 'AU') === 'AU' && run('AU', 'IN') === 'IN', 'firm seat: the declared client country wins over the firm\'s /me');
ok(run('IN', '') === '' && run(null) === '', 'declared empty = unknown (the server decides); nothing declared and no /me = empty');
process.exit(failed ? 1 : 0);
