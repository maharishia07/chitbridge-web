'use strict';
// @type: unit
/**
 * fin190-press-standing-1225.test.cjs - FIN-190: the Add press reads the page's own line standing.
 *
 * OWNS      the proof that a line that waits for the owner, or falls before the books start, is neither counted by the Add button, nor named in the confirm popup, nor posted; the popup's money is the engine's totals
 *           of the lines the press sends (never a sum of the page's own). The controller (bank-preview.js) is the real one; the engines are stand-ins.
 * CALLED BY ci.yml (the unit checks): node tests/fin190-press-standing-1225.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const assert = require('assert'), fs = require('fs'), path = require('path');
globalThis.window = globalThis; /* the date words the popup says are the page's own: locale, shop-time, helpers, as the pages load them */
for (const file of ['../engine/locale.js', 'shop-time.js', 'helpers.js']) require('vm').runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8'), { filename: file });
const P = require('../public/app/bank-preview.js');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

const LINES = [{ date: '2026-12-01', credit_minor: 100 }, { date: '2026-12-02', credit_minor: 2000 }, { date: '2026-12-03', credit_minor: 30000 }];
const refOf = (i) => 'bank:x-' + i;
const engine = {
  recon: {
    parse: () => ({ ok: true, lines: LINES, warnings: [], skipped: [] }),
    match: () => ({ matched: [], unmatched_stmt: LINES.map((l, i) => Object.assign({ i }, l)), unmatched_ledger: [] }),
    suggest: (line) => ({ event: { type: 'other_income', date: line.date, amount: 1 } })
  },
  project: {
    refsOf: (lines) => lines.map((l, i) => refOf(i)),
    project: (lines, proposals) => {
      const views = lines.map((l, i) => ({ i, ref: refOf(i), state: proposals[i] ? 'proposed' : 'needs_you', ready: !!proposals[i], blockers: [], entry: proposals[i] ? { lines: [] } : null, party: null }));
      const ready = views.filter((v) => v.ready);
      return { ok: true, currency: 'AUD', lines: views, ledger: [], brs: {}, parties_to_create: [], counts: { needs_you: 0 },
        totals: { in: ready.reduce((sum, v) => sum + lines[v.i].credit_minor, 0), out: 0, tax: 0, from: '2026-12-01', to: '2026-12-03' } };
    }
  }
};
(async () => {
  const posted = [];
  const standing = { [refOf(1)]: 'waiting', [refOf(2)]: 'opening' };
  const ctl = P.create({ engine, currency: 'AUD', statementCurrency: () => 'AUD', account: 'A', ledger: () => ({ lines: [], posted_refs: [] }), amountText: String,
    heldOut: () => (item) => !!standing[item.key], post: async (item) => (posted.push(item.key), { ok: true, entry_no: 'MJ/1' }) });
  ctl.load('x', 'dec.csv');
  assert.strictEqual(ctl.readyCount(true), 1);
  console.log('ok  three ready lines, one waits and one is before the books: the button says 1');
  const said = ctl.confirmText();
  assert.strictEqual(said.title, 'Add 1 entry to your books?');
  assert.strictEqual(said.lines[0], 'Money in: 100');
  console.log('ok  the popup says 1 entry and that line\'s money (the engine\'s totals of the lines it sends)');
  ctl.only(refOf(1));
  assert.strictEqual(ctl.readyCount(), 0);
  ctl.only('');
  console.log('ok  answering a waiting line alone leaves nothing to press');
  await ctl.postReady();
  assert.deepStrictEqual(posted, [refOf(0)]);
  console.log('ok  the press posts that one line only');
  assert.ok(/heldOut: \(\) => \(typeof bghNotToAnswer === 'function' \? bghNotToAnswer\(\) : null\)/.test(read('cap-bank-sheet.js')), 'the page hands the controller its one standing');
  console.log('ok  the page hands the controller the standing the Answer walk reads');
})().catch((failure) => { console.error(failure); process.exit(1); });
