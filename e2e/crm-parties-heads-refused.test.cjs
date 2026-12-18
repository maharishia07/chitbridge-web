/**
 * crm-parties-heads-refused.test.cjs - the CRM Parties list still loads when the books' totals are refused (5 Dec 2026, laneDeclutter2).
 * OWNS      the proof, on the real function (vm sandbox): crmPartiesAll asks GET /api/crm/parties?heads=1 first; on a 422 (the books gate while the
 *           country setup is unfinished) it asks the plain list, so the screen shows its parties instead of "Couldn't load your parties".
 * CALLED BY .github/workflows/ci.yml (Offline guards). No browser, no network. Undo the .catch in accounts-shell.js crmPartiesAll and this fails.
 *   node e2e/crm-parties-heads-refused.test.cjs
 */
'use strict';
const vm = require('vm');
const { liftFns } = require('./lib/lift-fn.cjs');
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '  ok  ' : 'FAIL ') + m); };
const cx = vm.createContext({});
vm.runInContext(liftFns('public/app/accounts-shell.js', ['crmPartiesAll', 'crmPartiesFirst']), cx);
const refusal = Object.assign(new Error('refused'), { status: 422, code: 'COUNTRY_SETUP_PENDING' }), other = Object.assign(new Error('down'), { status: 500 });
const apiOf = (calls, failFirst) => (name, opts) => { calls.push(opts && opts.query && opts.query.heads ? 'heads' : 'plain'); return calls.length === 1 && failFirst ? Promise.reject(failFirst) : Promise.resolve({ parties: [{ id: 'p1' }] }); };
/* the group head says why the totals are missing (cap-crm-dues.js crmGroupFig) */
const dues = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-crm-dues.js'), 'utf8');
ok(/CRM\.headsRefused[^\n]*totals show once setup is finished/.test(dues), 'the Parties group head says "totals show once setup is finished" while the head is refused');
(async () => {
  const a = []; const r1 = await cx.crmPartiesAll(apiOf(a, null), { heads: '1' });
  ok(a.join() === 'heads' && r1.parties.length === 1, 'heads answered: one call');
  const b = []; const r2 = await cx.crmPartiesAll(apiOf(b, refusal), { heads: '1' });
  ok(b.join() === 'heads,plain' && r2.parties.length === 1, 'heads refused 422: the plain list is asked and its parties come back');
  ok(r2.headsRefused === 'COUNTRY_SETUP_PENDING' && r1.headsRefused === null, 'the refusal code (COUNTRY_SETUP_PENDING, lib/country-setup.js gate) rides on the reply; an answered head carries none');
  ok(r2.headsWhy === refusal && r1.headsWhy === null, 'the refusal itself rides on the reply too: the head line says the api sentence with its code');
  const c = []; let thrown = null; try { await cx.crmPartiesAll(apiOf(c, other), { heads: '1' }); } catch (e) { thrown = e; }
  ok(thrown && thrown.status === 500 && c.join() === 'heads', 'any other failure is still thrown (the screen says it could not load)');
  console.log(fail ? '\n' + fail + ' FAILED' : '\nall ok'); process.exit(fail ? 1 : 0);
})();
