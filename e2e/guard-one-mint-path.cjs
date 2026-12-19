'use strict';
/**
 * e2e/guard-one-mint-path.cjs - nothing in public/app/cap-*.js mints a chit except through sendChit (app.html): the web half of the api guard
 * "⭐⭐⭐ nothing mints a chit except sendChit" (api tests/local-supplier.test.js; the owner, 10 Sep 2026: "never create a different path"; THE LIST ONLY EVER SHRINKS).
 *
 * WHY HERE TOO  the api guard reads the web checkout, so a web PR that added a second minting path merged green and reddened every api PR afterwards (web #1060, cap-bank-post.js, 6 Dec 2026).
 *               The same scan runs in web CI now, so a web PR cannot merge a new path. DECLARED is the SAME list as the api test's; it only ever shrinks, a new name is never added.
 * OWNS      the scan: a capability file calling api('createChit' outside DECLARED fails; a DECLARED name that no longer mints fails (the declaration stays honest)
 * CALLED BY package.json "check" (CI check job)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path');
const DECLARED = ['cap-readiness.js', 'cap-readiness-ai.js']; /* identical to api tests/local-supplier.test.js DECLARED */
const dir = path.join(__dirname, '..', 'public', 'app');
const mints = fs.readdirSync(dir).filter((file) => /^cap-.*\.js$/.test(file)).filter((file) => /api\(\s*['"]createChit['"]/.test(fs.readFileSync(path.join(dir, file), 'utf8')));
const extra = mints.filter((file) => DECLARED.indexOf(file) < 0), stale = DECLARED.filter((file) => mints.indexOf(file) < 0);
if (extra.length) { console.error('FAIL these capabilities mint a chit themselves instead of going through sendChit: ' + extra.join(', ')); }
if (stale.length) { console.error('FAIL declared as minting its own chit, but no longer does (remove it from DECLARED here AND in the api test): ' + stale.join(', ')); }
if (extra.length || stale.length) process.exit(1);
console.log('ok one mint path: ' + mints.length + ' declared exception(s), none new');
