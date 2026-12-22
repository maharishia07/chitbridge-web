/* books-grant-filters-drill-load-1222.test.cjs — T1: the auditor's Day book filters and the ledger/entry drill, LOADED and CALLED (22 Dec 2026, cov-next-1222)
 * OWNS      public/app/books-grant-filters.js (the six JET risk rules, the weekend of the audited shop's country, the address words, the filter list) and
 *           public/app/books-grant-drill.js (an account's ledger and a journal entry as the auditor opens them), each run in a vm under its REAL file name
 *           (a relative name is not credited by the run recorder), with the page's few neighbours stubbed and a hand-worked answer for each call.
 * CALLED BY the web CI run (node tests/books-grant-filters-drill-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: every expected value is a literal worked by hand. Calendar used: 1 Oct 2026 is a Thursday, so 3 Oct is a Saturday, 4 Oct a Sunday, 5 Oct a Monday, 7 Nov a Saturday.
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** a vm context has its own Object/Array: compare by value */
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const shopTime = { parts: (iso) => { const d = new Date(iso); return { day: d.toISOString().slice(0, 10), weekday: DOW[d.getUTCDay()], hour: d.getUTCHours() }; } };
function run(file, extra) {
  const box = Object.assign({ console, esc, URLSearchParams, Promise, tx: (s) => s, shopDay: (d) => 'D' + String(d).slice(0, 10) }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return box;
}
const filters = (extra) => run('books-grant-filters.js', Object.assign({ CBShopTime: shopTime, dayBookKind: (row) => row.kind_stub || 'Other' }, extra)).CBBooksGrantFilters;

(async () => {
  await say('afterEnd: recorded on a later day than the period end is true; on the end day or with no period it is not', () => {
    const F = filters();
    const period = { from: '2026-10-01', to: '2026-10-31' };
    assert.strictEqual(F.afterEnd({ recorded_at: '2026-11-02T10:00:00Z' }, period), true);
    assert.strictEqual(F.afterEnd({ recorded_at: '2026-10-31T23:00:00Z' }, period), false);
    assert.strictEqual(F.afterEnd({ recorded_at: '2026-11-02T10:00:00Z' }, null), false);
    assert.strictEqual(F.afterEnd({}, period), false);
    assert.strictEqual(F.recordedDay({ recorded_at: 'not a moment' }), '');
  });

  await say('daysLate: whole days from the entry date to the day it was recorded, never below 0', () => {
    const F = filters();
    assert.strictEqual(F.daysLate({ posting_date: '2026-10-01', recorded_at: '2026-10-09T10:00:00Z' }), 8);
    assert.strictEqual(F.daysLate({ posting_date: '2026-10-09', recorded_at: '2026-10-01T10:00:00Z' }), 0);
    assert.strictEqual(F.daysLate({ posting_date: '2026-10-01' }), 0);
  });

  await say('weekend: Saturday and Sunday by default; the audited shop\'s own rest days when the locale reader gives them', () => {
    const F = filters();
    assert.strictEqual(F.weekend({ recorded_at: '2026-10-03T10:00:00Z' }), true); /* Sat */
    assert.strictEqual(F.weekend({ recorded_at: '2026-10-04T10:00:00Z' }), true); /* Sun */
    assert.strictEqual(F.weekend({ recorded_at: '2026-10-05T10:00:00Z' }), false); /* Mon */
    same(F.weekendDays(), [6, 7]);
    const G = filters({ CBLocale: { weekInfo: (region) => (region === 'AE' ? { weekend: [5, 6] } : null) } });
    assert.strictEqual(G.weekend({ recorded_at: '2026-10-02T10:00:00Z' }, 'AE'), true); /* Fri in the UAE */
    assert.strictEqual(G.weekend({ recorded_at: '2026-10-04T10:00:00Z' }, 'AE'), false); /* Sun is a working day there */
    assert.strictEqual(G.weekend({ recorded_at: '2026-10-04T10:00:00Z' }, 'AU'), true); /* no answer for AU: Sat + Sun */
  });

  await say('afterHours: from 20:00 and before 07:00 are after hours, 07:00 and 19:59 are not', () => {
    const F = filters();
    assert.strictEqual(F.afterHours({ recorded_at: '2026-10-05T20:00:00Z' }), true);
    assert.strictEqual(F.afterHours({ recorded_at: '2026-10-05T19:59:00Z' }), false);
    assert.strictEqual(F.afterHours({ recorded_at: '2026-10-05T06:59:00Z' }), true);
    assert.strictEqual(F.afterHours({ recorded_at: '2026-10-05T07:00:00Z' }), false);
  });

  await say('round: a whole multiple of 100 major units in the currency\'s own decimals, never zero', () => {
    const F = filters({ CBMoney: { decimals: (c) => (c === 'JPY' ? 0 : 2) } });
    assert.strictEqual(F.round({ amount_minor: 50000 }, 100, 'AUD'), true); /* 500.00 */
    assert.strictEqual(F.round({ amount_minor: 50100 }, 100, 'AUD'), false);
    assert.strictEqual(F.round({ amount_minor: 0 }, 100, 'AUD'), false);
    assert.strictEqual(F.round({ amount_minor: 300 }, 100, 'JPY'), true); /* no decimals: 300 minor = 300 yen = 3 whole steps of 100 */
    assert.strictEqual(F.round({ amount_minor: 150 }, 100, 'JPY'), false);
    assert.strictEqual(F.round({ amount_minor: 1000000 }, 1000, 'AUD'), true); /* 10,000.00 */
  });

  await say('riskOf: an entry tripping all six rules lists all six, a clean entry lists none', () => {
    const F = filters();
    const period = { from: '2026-10-01', to: '2026-10-31' };
    const bad = { recorded_at: '2026-11-07T21:00:00Z', posting_date: '2026-10-20', amount_minor: 100000, no_narration: true };
    same(F.riskOf(bad, period, 'AUD', ''), ['After period end', 'Over 7 days late', 'At a weekend', 'After hours', 'Round sum', 'No narration']);
    const clean = { recorded_at: '2026-10-14T10:00:00Z', posting_date: '2026-10-13', amount_minor: 12345 };
    same(F.riskOf(clean, period, 'AUD', ''), []);
    assert.strictEqual(F.noNarration({ no_narration: 1 }), true);
    assert.strictEqual(F.noNarration(null), false);
  });

  await say('the address words: only the choices set, in the fixed order; read back; carried only for the same client', () => {
    const F = filters();
    assert.strictEqual(F.toAddress({ mark: 'checked', risk: 'any' }), 'dbf_mark=checked&dbf_risk=any');
    assert.strictEqual(F.toAddress({}), '');
    same(F.fromAddress('?dbf_mark=hold&x=1&dbf_ev=none'), { mark: 'hold', ev: 'none' });
    assert.strictEqual(F.carry('?open=c1&dbf_ev=none', 'c1'), '&dbf_ev=none');
    assert.strictEqual(F.carry('?open=c1&dbf_ev=none', 'c2'), '');
    assert.strictEqual(F.carry('?x=1', ''), '');
    assert.ok(F.paramNames().indexOf('dbf_round') >= 0 && F.paramNames().length === 11);
  });

  await say('afterRange: the days after the period, one year on (366 days); nothing with no period', () => {
    const F = filters();
    same(F.afterRange({ to: '2026-10-31' }), { from: '2026-11-01', to: '2027-11-01' });
    assert.strictEqual(F.afterRange(null), null);
    assert.strictEqual(F.afterRange({ from: '2026-10-01' }), null);
  });

  await say('filtersFor: the choices judge a row by the same one-definitions; Made by lists each maker once, in name order; Saved only when bookmarks are on', () => {
    const marks = { x1: { state: 'clear', altered: false }, x2: { state: 'clear', altered: true }, x3: { state: 'hold', altered: false }, x4: { state: 'open', altered: false } };
    const mk = { markOf: (id) => marks[id] || null };
    const F = filters({ CBEvidence: { stateOf: (ev) => ({ key: ev.k }) }, CBBooksActing: { madeByWho: (row) => row.who || '' } });
    const period = { from: '2026-10-01', to: '2026-10-31' };
    const rows = [{ who: 'Zed' }, { who: 'Amy' }, { who: 'Zed' }, {}];
    const list = F.filtersFor(mk, { period: () => period, currency: () => 'AUD', region: () => '', rows: () => rows });
    same(list.map((f) => f.key), ['mark', 'ev', 'risk', 'rec', 'time', 'round', 'by', 'narr', 'ye', 'kind']);
    const by = (k) => list.filter((f) => f.key === k)[0];
    assert.strictEqual(by('mark').match({ entry_id: 'x1' }, 'checked'), true);
    assert.strictEqual(by('mark').match({ entry_id: 'x2' }, 'checked'), false); /* a check that changed after review is not checked */
    assert.strictEqual(by('mark').match({ entry_id: 'x2' }, 'notchecked'), true);
    assert.strictEqual(by('mark').match({ entry_id: 'x3' }, 'hold'), true);
    assert.strictEqual(by('mark').match({ entry_id: 'x4' }, 'query'), true);
    assert.strictEqual(by('mark').match({ entry_id: 'nobody' }, 'notchecked'), true);
    assert.strictEqual(by('ev').match({ evidence: { k: 'none' } }, 'none'), true);
    assert.strictEqual(by('ev').match({ evidence: { k: 'held' } }, 'none'), false);
    assert.strictEqual(by('ev').match({}, 'none'), false);
    same(by('by').options().map((o) => o.v), ['Amy', 'Zed']);
    assert.strictEqual(by('risk').match({ recorded_at: '2026-11-07T21:00:00Z', posting_date: '2026-10-20' }), true);
    assert.strictEqual(by('risk').match({ recorded_at: '2026-10-14T10:00:00Z', posting_date: '2026-10-13', amount_minor: 12345 }), false);
    assert.strictEqual(by('rec').match({ recorded_at: '2026-11-02T10:00:00Z', posting_date: '2026-10-31' }, 'afterend'), true);
    assert.strictEqual(by('rec').match({ recorded_at: '2026-11-15T10:00:00Z', posting_date: '2026-10-01' }, 'late30'), true); /* 45 days */
    assert.strictEqual(by('rec').match({ recorded_at: '2026-10-20T10:00:00Z', posting_date: '2026-10-01' }, 'late30'), false); /* 19 days */
    assert.strictEqual(by('time').match({ recorded_at: '2026-10-03T10:00:00Z' }, 'weekend'), true);
    assert.strictEqual(by('time').match({ recorded_at: '2026-10-05T22:00:00Z' }, 'night'), true);
    assert.strictEqual(by('round').match({ amount_minor: 100000 }, '1000'), true);
    assert.strictEqual(by('narr').match({ no_narration: true }, 'none'), true);
    assert.strictEqual(by('ye').match({ posting_date: '2026-11-05' }, 'dated'), true);
    assert.strictEqual(by('ye').match({ posting_date: '2026-10-20', recorded_at: '2026-11-03T10:00:00Z' }, 'recorded'), true);
    assert.strictEqual(by('ye').match({ posting_date: '2026-11-05', recorded_at: '2026-11-06T10:00:00Z' }, 'recorded'), false); /* dated after the end: not "recorded after" */
    assert.strictEqual(by('kind').match({ kind_stub: 'Sales' }, 'Sales'), true);
    const flagged = F.filtersFor(mk, { fl: { off: () => false, bookmarked: (id) => id === 'b1', noted: (id) => (id === 'n1' ? 2 : 0) } });
    const flag = flagged[flagged.length - 1];
    assert.strictEqual(flag.key, 'flag');
    assert.strictEqual(flag.match({ entry_id: 'b1' }, 'bookmarked'), true);
    assert.strictEqual(flag.match({ entry_id: 'n1' }, 'noted'), true);
    assert.strictEqual(flag.match({ entry_id: 'b1' }, 'noted'), false);
    assert.strictEqual(F.filtersFor(mk, { fl: { off: () => true } }).length, 10);
  });

  /* ───────── the drill ───────── */
  const drillWorld = (answers, extra) => {
    const calls = [];
    const sheets = [];
    const lists = [];
    const root = run('books-grant-drill.js', Object.assign({
      document: { getElementById: () => null },
      shopStamp: (iso) => 'S' + iso,
      dayBookTotal: (e) => (e.lines || []).reduce((n, l) => n + Number(l.dr_minor || 0), 0), /* sum-ok: a stand-in for the page's reader in a hand-worked fixture */
      CBBooksActing: {
        figure: (minor, cur) => (cur || '') + ' ' + minor, headers: () => ({ 'X-Books-For': 'c1' }), madeByWords: (e) => (e.made_by_stub ? 'made by ' + e.made_by_stub : ''), bankLineWords: (b) => 'line ' + b.id
      },
      CBLineWords: { lineWords: (l) => ({ rate: l.rate_stub || '', party: l.party_name || '' }) },
      CBBooksGrantApi: {
        run: (call, key, req) => { calls.push({ key, params: req.params, query: req.query, headers: req.headers }); const a = answers[key]; return typeof a === 'function' ? a(req) : Promise.resolve(a); }
      }
    }, extra || {}));
    const ctx = { call: () => null, sheet: (html) => sheets.push(html), mountList: (node, cfg) => lists.push(cfg) };
    return { root, ctx, calls, sheets, lists };
  };

  await say('openEntry: the entry\'s number, day, who made it, the amount as the one total, its lines as rows; a reversed or unbalanced entry says so', () => {
    const w = drillWorld({});
    const entry = { entry_id: 'e1', entry_no: 'JE-7', posting_date: '2026-10-02', narration: 'Shop rent', made_by_stub: 'Amy', reversed_by: 'JE-9', balanced: false, recorded_at: '2026-10-03T10:00:00Z',
      lines: [{ code: '6000', name: 'Rent', dr_minor: 12000, cr_minor: 0, party_name: 'Landlord' }, { code: '1000', name: 'Cash', dr_minor: 0, cr_minor: 12000, rate_stub: ' 10%' }] };
    w.root.CBBooksGrantDrill.openEntry(w.ctx, entry, 'AUD', null);
    const html = w.sheets[0];
    assert.ok(html.includes('data-testid="bd-title">JE-7</h2>'), html);
    assert.ok(html.includes('D2026-10-02 · Shop rent'));
    assert.ok(html.includes('data-testid="bd-who">made by Amy · recorded S2026-10-03T10:00:00Z<'), 'who made it, then when');
    assert.ok(html.includes('Amount: AUD 12000') && html.includes('Total debit: AUD 12000') && html.includes('Total credit: AUD 12000'), 'one total');
    assert.ok(html.includes('data-testid="bd-reversed"') && html.includes('Reversed by JE-9'));
    assert.ok(html.includes('data-testid="bd-unbalanced"'));
    assert.ok(!html.includes('bd_back'), 'no Back when opened from the Day book');
    const cfg = w.lists[0], rows = cfg.rows();
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[0].account, '6000 Rent');
    assert.strictEqual(rows[1].account, '1000 Cash 10%');
    assert.strictEqual(rows[0].party, 'Landlord');
    assert.strictEqual(cfg.columns[2].cell(rows[0]), 'AUD 12000'); /* Debit */
    assert.strictEqual(cfg.columns[3].cell(rows[0]), ''); /* nil Credit is blank */
    assert.strictEqual(cfg.columns[1].cell(rows[1]), '—');
    assert.strictEqual(cfg.rowTid(rows[1]), 'bd-jl-1');
  });

  await say('openEntry: a balanced entry opened from a ledger has a Back to the ledger and no differing tag; the bank line and source link show when the entry names them', () => {
    const w = drillWorld({});
    const entry = { entry_id: 'e2', entry_no: 'JE-8', posting_date: '2026-10-05', narration: 'x', bank_line: { id: 'bl9' }, source: { chit_id: 'ch1', ref: 'INV-3' }, lines: [] };
    let backed = 0;
    w.root.CBBooksGrantDrill.openEntry(w.ctx, entry, 'AUD', () => { backed++; });
    const html = w.sheets[0];
    assert.ok(html.includes('id="bd_back"') && html.includes('Back to the ledger'));
    assert.ok(!html.includes('bd-unbalanced') && !html.includes('bd-reversed'));
    assert.ok(html.includes('data-testid="bd-bank-line">line bl9<'));
    assert.ok(html.includes('data-testid="bd-source"') && html.includes('INV-3'));
    assert.strictEqual(w.lists[0].empty.body, 'This entry has no lines.');
  });

  await say('openLedger: asks the account\'s ledger one page of 100 for the day, then the Day book lines of those entries; paints the server\'s opening, totals and closing, and the party of each line', async () => {
    const answers = {
      readLedger: { account: { code: '1000', name: 'Cash' }, currency: 'AUD', from: '2026-10-01', to: '2026-10-31', opening_minor: 5000, closing_minor: 7000, totals: { dr_minor: 3000, cr_minor: 1000 }, total: 2, next: null,
        lines: [{ entry_id: 'e1', date: '2026-10-02', entry_no: 'JE-1', what: 'Sale', dr_minor: 3000, cr_minor: 0, running_minor: 8000 }, { entry_id: 'e2', date: '2026-10-09', entry_no: 'JE-2', what: 'Refund', dr_minor: 0, cr_minor: 1000, running_minor: 7000 }] },
      readDaybook: { entries: [{ entry_id: 'e1', lines: [{ code: '1000', dr_minor: 3000, cr_minor: 0, party_name: 'Acme' }] }, { entry_id: 'e2', lines: [{ code: '1000', dr_minor: 0, cr_minor: 1000, party_name: 'Beta' }] }] }
    };
    const w = drillWorld(answers);
    await w.root.CBBooksGrantDrill.openLedger(Object.assign(w.ctx, { day: '2026-10-31' }), { code: '1000', name: 'Cash' });
    assert.strictEqual(w.calls[0].key, 'readLedger');
    same(w.calls[0].params, { account: '1000' });
    same(w.calls[0].query, { limit: 100, after: null, to: '2026-10-31' });
    assert.strictEqual(w.calls[1].key, 'readDaybook');
    same(w.calls[1].query, { entries: 'e1,e2', limit: 2, from: '2026-10-01', to: '2026-10-31' });
    assert.ok(w.sheets[0].includes('Opening the ledger…'), 'the first sheet is the wait');
    const html = w.sheets[w.sheets.length - 1];
    assert.ok(html.includes('1000 Cash') && html.includes('D2026-10-01 → D2026-10-31'));
    assert.ok(html.includes('Opening: AUD 5000') && html.includes('Total debit: AUD 3000') && html.includes('Total credit: AUD 1000') && html.includes('Closing: AUD 7000'));
    assert.ok(!html.includes('bd_more'), 'no next page, no Show more');
    const cfg = w.lists[0], rows = cfg.rows();
    same(rows.map((r) => r.party), ['Acme', 'Beta']);
    same(cfg.columns.map((c) => c.key), ['date', 'entry_no', 'what', 'party', 'dr_minor', 'cr_minor', 'running_minor']);
    assert.strictEqual(cfg.columns[0].cell(rows[0]), 'D2026-10-02');
    assert.strictEqual(cfg.columns[6].cell(rows[1]), 'AUD 7000');
  });

  await say('openLedger: a party\'s ledger and a picked period travel in the question; a next cursor draws Show more with the count of the whole', async () => {
    const answers = {
      readLedger: { account: { code: '1100', name: 'Debtors' }, currency: 'AUD', from: '2026-07-01', to: '2026-09-30', opening_minor: 0, closing_minor: 100, total: 250, next: 'cur2', lines: [{ entry_id: 'e1', date: '2026-07-02', dr_minor: 100, cr_minor: 0, running_minor: 100 }] },
      readDaybook: { entries: [] }
    };
    const w = drillWorld(answers);
    await w.root.CBBooksGrantDrill.openLedger(Object.assign(w.ctx, { period: { from: '2026-07-01', to: '2026-09-30' } }), { code: '1100', name: 'Debtors' }, { id: 'p1', name: 'Acme' });
    same(w.calls[0].query, { limit: 100, after: null, party: 'p1', from: '2026-07-01', to: '2026-09-30' });
    const html = w.sheets[w.sheets.length - 1];
    assert.ok(html.includes('1100 Debtors · Acme'));
    assert.ok(html.includes('id="bd_more"') && html.includes('1 of 250'), html);
    assert.strictEqual(w.lists[0].columns[0].cell({ date: '', entry_no: 'x' }), '—');
  });

  await say('openLedger: a refused read paints the server\'s words as "Not shown"; a 401 is thrown to the shell, not painted', async () => {
    const w = drillWorld({ readLedger: () => Promise.reject({ status: 403, message: 'You may not read this ledger.' }) });
    await w.root.CBBooksGrantDrill.openLedger(w.ctx, { code: '1000', name: 'Cash' });
    const html = w.sheets[w.sheets.length - 1];
    assert.ok(html.includes('Not shown') && html.includes('data-testid="bd-why">You may not read this ledger.<'), html);
    assert.strictEqual(w.lists.length, 0);
    const v = drillWorld({ readLedger: () => Promise.reject({ status: 401, message: 'signed out' }) });
    let thrown = null;
    await v.root.CBBooksGrantDrill.openLedger(v.ctx, { code: '1000', name: 'Cash' }).catch((e) => { thrown = e; });
    assert.ok(thrown && thrown.status === 401, 'the 401 reaches the shell');
  });

  console.log(failed ? '\n' + failed + ' FAILED' : '\nall ok');
  process.exitCode = failed ? 1 : 0;
})();
