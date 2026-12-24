'use strict';
// @type: unit
/**
 * pe-return-period-unknown.test.cjs - the return page after the api starts refusing an unknown period or frequency (422 RETURN_PERIOD_UNKNOWN).
 * CARD 14-accounting/period-end · OWNS: the proof of cap-period.js peReturnLoad + cap-period-stock.js peReturnForget · CALLED BY ci.yml (the unit checks)
 *
 * The owner's pick (How often, Labels) is remembered on the device (cb_ret_<entity>) and can be stale. Asserted, each with the failure it prevents:
 *   1. an unknown-period refusal drops the remembered pick and reads ONCE more without frequency, simpler and period; the second answer paints
 *   2. a second refusal is thrown to the page (painted as an error): never a third read, never a loop
 *   3. another refusal (not RETURN_PERIOD_UNKNOWN) is thrown at once, the remembered pick stays
 *   4. a good first read is one read and keeps the pick
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-period.js'), 'utf8');
const closeSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-period-close.js'), 'utf8');
const stock = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-period-stock.js'), 'utf8');
const cut = (from, to, text) => {
  const t = text || src, i = t.indexOf(from), j = to ? t.indexOf(to, i) : t.length;
  if (i < 0 || j < 0) throw new Error('block not found: ' + from);
  return t.slice(i, j);
};
const code = cut('const peRetKey = ', '/** read this device') + cut('/** the picks the return is asked with', '/** the menu and the title say') + cut('/** true when the read was refused as 422', null, stock) + cut('const PE_RAIL_WHY', '/** BAS-CLOSE-SWEEP-1', closeSrc);
let failed = 0;
const ok = (cond, what) => { console.log((cond ? '  ok   ' : '  FAIL ') + what); if (!cond) failed++; };
const make = (answers) => {
  const store = { cb_ret_shop: JSON.stringify({ frequency: 'weekly', simpler: 'yes' }) }, reads = [];
  const sandbox = {
    SESSION: undefined, PE_RET: { q: { frequency: 'weekly', simpler: 'yes', period: '2026-Q9' }, why: '' }, cbQuiet: () => {}, bkWhy: (failure, fallback) => (failure && failure.message) || fallback, /* booksfix2-1224: the re-read answer is marked with the refusal's words */
    localStorage: { setItem: (k, v) => { store[k] = v; }, getItem: (k) => (k in store ? store[k] : null), removeItem: (k) => { delete store[k]; } },
    api: async (key, o) => { reads.push(Object.assign({}, o.query)); const a = answers[Math.min(reads.length, answers.length) - 1]; if (a.refuse) { const e = new Error('no'); e.status = a.status || 422; e.data = { code: a.refuse }; throw e; } return a.reply; }
  };
  vm.createContext(sandbox);
  vm.runInContext(code + '\nthis.load = peReturnLoad;', sandbox);
  return { sandbox, store, reads };
};
(async () => {
  const good = { form: 'BAS', period: '2026-Q1' };
  let t = make([{ refuse: 'RETURN_PERIOD_UNKNOWN' }, { reply: good }]);
  const r1 = await t.sandbox.load();
  ok(r1 === good && t.reads.length === 2, '1. unknown period: one more read, and its answer is used');
  ok(r1.asked_refused === 'no' && r1.asked_code === 'RETURN_PERIOD_UNKNOWN', '1. the answer read again says the asked period was refused (the words and the code), so the page can say it');
  ok(!('frequency' in t.reads[1]) && !('simpler' in t.reads[1]) && !('period' in t.reads[1]), '1. the second read carries no frequency, simpler or period');
  ok(!('cb_ret_shop' in t.store), '1. the remembered pick is dropped from the device');
  t = make([{ refuse: 'RETURN_PERIOD_UNKNOWN' }, { refuse: 'RETURN_PERIOD_UNKNOWN' }, { reply: good }]);
  let thrown = null; try { await t.sandbox.load(); } catch (e) { thrown = e; }
  ok(thrown && t.reads.length === 2, '2. a second refusal is thrown to the page after exactly two reads');
  t = make([{ refuse: 'BOOKS_REFUSED' }, { reply: good }]);
  thrown = null; try { await t.sandbox.load(); } catch (e) { thrown = e; }
  ok(thrown && t.reads.length === 1 && 'cb_ret_shop' in t.store, '3. another refusal: thrown at once, one read, the pick is kept');
  t = make([{ reply: good }]);
  ok((await t.sandbox.load()) === good && t.reads.length === 1 && 'cb_ret_shop' in t.store, '4. a good first read: one read, the pick is kept');
  console.log(failed ? failed + ' FAILED' : 'pe-return-period-unknown: all ok');
  process.exit(failed ? 1 : 0);
})();
