/* cap-tasks-parts-load-1222.test.cjs — T1: the Tasks board's three small parts and the catalogue definition words, LOADED and CALLED (22 Dec 2026, cov-05-1222)
 * OWNS      public/app/cap-tasks-words.js (the row wording: age, channel, delivery, stage marks, who holds it, how many lines), public/app/cap-tasks-read.js (every page
 *           of a folder), public/app/cap-tasks-assign.js (the holder of a row, the work queue, the client cell, the tax and line sentences) and
 *           public/app/cap-definitions-words.js (the facet, pricing, origin and offer words), each run in a vm under its REAL absolute file name
 *           (the run recorder credits a vm-loaded script only under an absolute path), with the page's few neighbours stubbed and a hand-worked answer for each call.
 * CALLED BY the web CI run (node tests/cap-tasks-parts-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: every expected value is a literal worked by hand, never a copy of what the script printed.
 *           Not done here (inline in a .html): nothing; none of the four needs a page's inline code.
 * CARD      05-orders-and-workflow/tasks-and-orders
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** a vm context has its own Object/Array: compare by value */
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 500));
function run(file, extra) {
  const box = Object.assign({ console, esc, tx: (s) => s }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return box;
}

(async () => {
  /* ───────── cap-tasks-words.js ───────── */
  const words = (extra, translate) => run('cap-tasks-words.js', extra).CBTasksWords.make(translate || ((s) => s));

  await say('ageWord: today for nothing, zero, a bad number or a negative; whole days otherwise; the string layer is the page\'s own', () => {
    const w = words();
    assert.strictEqual(w.ageWord(0), 'Today');
    assert.strictEqual(w.ageWord('abc'), 'Today');
    assert.strictEqual(w.ageWord(-2), 'Today');
    assert.strictEqual(w.ageWord(3), '3 d');
    assert.strictEqual(w.ageWord(2.9), '2 d');
    assert.strictEqual(words({}, (s) => '[' + s + ']').ageWord(0), '[Today]');
  });

  await say('howWord: the channel symbol and the delivery word joined; an unknown word stands as sent; neither says nothing', () => {
    const w = words();
    assert.strictEqual(w.howWord({ channel: 'online', fulfilment: 'delivery' }), '🌐 Online · Delivery');
    assert.strictEqual(w.howWord({ channel: 'rail', fulfilment: 'pickup' }), '⇄ Rail · Pick up');
    assert.strictEqual(w.howWord({ channel: 'counter' }), '▤ Counter');
    assert.strictEqual(w.howWord({ channel: 'fax', fulfilment: 'courier' }), 'fax · courier');
    assert.strictEqual(w.howWord({}), '');
  });

  await say('forWord: the asked-for day in the shop\'s date words; the raw day without the locale or when it fails (said in the log)', () => {
    const warned = [];
    assert.strictEqual(words().forWord({}), '');
    assert.strictEqual(words({}).forWord({ requested_for: '2026-01-05T10:00:00Z' }), '2026-01-05');
    assert.strictEqual(words({ CBLocale: { date: (d, o) => '5 Jan ' + o.day + o.month } }).forWord({ requested_for: '2026-01-05' }), '5 Jan numericshort');
    const broken = words({ CBLocale: { date: () => { throw new Error('no zone'); } }, console: { warn: (...a) => warned.push(a[0]) } });
    assert.strictEqual(broken.forWord({ requested_for: '2026-01-05T10:00:00Z' }), '2026-01-05');
    assert.strictEqual(warned[0], 'TASK-WORD-FOR-01 the asked-for time could not be formatted; the raw day is shown');
  });

  await say('wordCell: the stage word in its tone with the marks beside it: stuck with its why, billed, sent out only while not delivered or closed', () => {
    const w = words();
    const row = { chit_id: 'c1', stage: 'new', word: 'New', stuck: true, stuck_why: 'Late "x"', billed: true, despatched: true };
    assert.strictEqual(w.wordCell(row), '<span class="tag amber" data-testid="tk-word-c1">New</span> <span class="tag red" data-testid="tk-stuck-c1" title="Late &quot;x&quot;">Stuck</span> <span class="tag" data-testid="tk-billed-c1">Billed</span> <span class="tag">Sent out</span>');
    assert.strictEqual(w.wordCell({ chit_id: 'c2', stage: 'accepted', word: 'Accepted' }), '<span class="tag green" data-testid="tk-word-c2">Accepted</span>');
    assert.strictEqual(w.wordCell({ chit_id: 'c3', stage: 'closed', word: 'Closed', despatched: true }), '<span class="tag " data-testid="tk-word-c3">Closed</span>');
    assert.strictEqual(w.wordCell({ chit_id: 'c4', stage: 'delivered', word: 'Delivered', despatched: true }), '<span class="tag green" data-testid="tk-word-c4">Delivered</span>');
  });

  await say('whoWord and linesWord: lines held count, else the holder, else Unassigned; none, some open or all delivered', () => {
    const w = words();
    assert.strictEqual(w.whoWord({ lines_assigned_n: 1 }), '1 line held');
    assert.strictEqual(w.whoWord({ lines_assigned_n: 3 }), '3 lines held');
    assert.strictEqual(w.whoWord({ assignee: { name: 'Asha' } }), 'Asha');
    assert.strictEqual(w.whoWord({ assignee: {} }), 'Unassigned');
    assert.strictEqual(w.linesWord({}), '');
    assert.strictEqual(w.linesWord({ lines_n: 0 }), 'No lines');
    assert.strictEqual(w.linesWord({ lines_n: 5, lines_open_n: 2 }), '2 of 5 open');
    assert.strictEqual(w.linesWord({ lines_n: 5, lines_open_n: 0 }), '5 delivered');
  });

  /* ───────── cap-tasks-read.js ───────── */
  await say('everyPage: pages of the folder one after another while the rows seen are fewer than the total; a truncated shop or no total stays one page', async () => {
    const asked = [];
    const readAllPages = async (fetchPage, field, max) => {
      let first = null, rows = [], next = null;
      for (let i = 0; i < max; i++) {
        const r = await fetchPage(next);
        if (!first) first = r;
        rows = rows.concat(r[field] || []);
        if (!r.next) break;
        next = r.next;
      }
      return Object.assign({}, first, { [field]: rows, pages: asked.length });
    };
    const reader = run('cap-tasks-read.js', { CBPageMore: { readAllPages } }).CBTasksRead;
    const pages = { 1: ['a', 'b'], 2: ['c', 'd'], 3: ['e'] };
    const call = async (key, opts) => { asked.push([key, opts.query.view, opts.query.limit, opts.query.page]); return { rows: pages[opts.query.page], total: 5, counts: { orders_in: 5 } }; };
    const all = await reader.everyPage(call, 'orders_in', 2);
    same(all.rows, ['a', 'b', 'c', 'd', 'e']);
    same(asked, [['workList', 'orders_in', 2, 1], ['workList', 'orders_in', 2, 2], ['workList', 'orders_in', 2, 3]]);
    same(all.counts, { orders_in: 5 });
    asked.length = 0;
    const truncated = await reader.everyPage(async (k, o) => ({ rows: ['a', 'b'], total: 9, truncated: true }), 'tasks', 2);
    assert.strictEqual(truncated.rows.length, 2);
    const noTotal = await reader.everyPage(async () => ({ rows: ['a'] }), 'tasks', 2);
    assert.strictEqual(noTotal.rows.length, 1);
    const empty = await reader.everyPage(async () => ({ rows: [], total: 4 }), 'tasks', 2);
    assert.strictEqual(empty.rows.length, 0);
  });

  /* ───────── cap-tasks-assign.js ───────── */
  const assignFile = (extra) => run('cap-tasks-assign.js', Object.assign({ URLSearchParams, location: { search: '' } }, extra)).CBTasksAssign;

  await say('holdersOf, taxWord and lineSubHTML: who holds a row, the tax word of the pack beside a total, the small line under a line\'s name', () => {
    const a = assignFile({ packWord: (k) => (k === 'taxName' ? 'VAT' : '') });
    same(a.holdersOf({ assignee: { id: 'a1', name: 'Asha' } }), [{ actor_id: 'a1', name: 'Asha' }]);
    same(a.holdersOf({ assignee: { name: 'No id' } }), []);
    same(a.holdersOf(null), []);
    const say = (s) => s, money = (m, cur) => cur + ' ' + (m / 100).toFixed(2);
    assert.strictEqual(a.taxWord({ tax_minor: null }, say, money), '');
    assert.strictEqual(a.taxWord({ tax_minor: 524, currency: 'EUR' }, say, money), 'incl. VAT EUR 5.24');
    assert.strictEqual(assignFile().taxWord({ tax_minor: 524, currency: 'EUR' }, say, money), 'incl. tax EUR 5.24');
    const order = { kind: 'order_in' };
    assert.strictEqual(a.lineSubHTML(order, { delivered: 2, remaining: 3, theirs: 0 }, 'L1', say, esc), 'Delivered 2 · left 3');
    has(a.lineSubHTML(order, { delivered: 2, remaining: 3, theirs: 1 }, 'L1', say, esc), ' · <span data-testid="tk-line-theirs-L1">Buyer says 1 delivered</span>');
    has(a.lineSubHTML({ kind: 'order_out' }, { delivered: 0, remaining: 3, theirs: 2 }, 'L2', say, esc), 'Seller says 2 delivered');
    assert.strictEqual(a.lineSubHTML(order, { delivered: 1, remaining: 0, settings: { due: '2026-01-05', task: 'ring him' } }, 'L3', say, esc), 'Delivered 1 · left 0 · due 2026-01-05 · ring him');
    assert.strictEqual(a.lineSubHTML({ kind: 'task' }, { settings: { due: '2026-01-05', task: 'call <him>' } }, 'L4', say, esc), 'due 2026-01-05 · call &lt;him&gt;');
  });

  await say('clientCell: a client\'s job names the client, where it trades and in what money, what falls due next, and the small Task link; a role and period stand in without a due', () => {
    const a = assignFile({ CBQueueBack: { booksAddress: (id) => '/books?c=' + id }, CBLocale: { date: (d) => 'D:' + String(d).slice(0, 10) } });
    const said = (s) => s;
    const html = a.clientCell({ chit_id: 'c1', client: { name: 'Zed & Co', country: 'AU', currency: 'AUD', entity_id: 'e5', due: { form: 'BAS', due_date: '2026-10-28T00:00:00Z' } } }, said, esc);
    has(html, 'href="/books?c=e5" data-testid="tk-client-c1"><b>Zed &amp; Co');
    has(html, '<span class="sub" data-testid="tk-where-c1">AU · AUD</span>');
    has(html, '<span class="sub" data-testid="tk-due-c1">Next return BAS D:2026-10-28</span>');
    has(html, 'href="/tasks.html?open=c1" data-testid="tk-panel-c1">Task</a>');
    const plain = a.clientCell({ chit_id: 'c2', party: 'Fallback', client: { entity_id: 'e6', role: 'adviser', period: 'FY26' } }, said, esc);
    has(plain, '<b>Fallback');
    has(plain, 'data-testid="tk-due-c2">Adviser service · FY26</span>');
    assert.ok(!plain.includes('tk-where-c2'));
    has(a.clientCell({ chit_id: 'c3', client: { entity_id: 'e7', role: 'auditor', period: 'standing' } }, said, esc), 'data-testid="tk-due-c3">Audit</span>');
    has(a.clientCell({ chit_id: 'c4', client: { entity_id: 'e8' } }, said, esc), '<b>Client');
  });

  await say('queue: every row gets its holders; the opening view is given once; "Assign to me" goes when the person may only assign; coming back with keep=1 opens the remembered filter', () => {
    const seen = [];
    const made = () => ({ views: [1], bulk: [{ id: 'me' }, { id: 'to' }], preset: { view: 'mine' } });
    const world = (search) => assignFile({ location: { search }, CBAssign: { queue: (o) => { seen.push(o); return made(); } } });
    const a = world('');
    const board = { view: 'tasks', rows: [{ chit_id: 'c1', assignee: { id: 'a1', name: 'Asha' }, may_assign: true }, { chit_id: 'c2', may_assign: false }] };
    const first = a.queue(board, () => 'reload', () => 'before');
    same(board.rows[0].holders, [{ actor_id: 'a1', name: 'Asha' }]);
    same(board.rows[1].holders, []);
    assert.strictEqual(seen[0].key, 'tasks-tasks');
    assert.strictEqual(seen[0].everyone, true);
    assert.strictEqual(seen[0].plug, 'task');
    assert.strictEqual(seen[0].subjectOf({ chit_id: 'c9' }), 'c9');
    same(first.bulk, [{ id: 'to' }]);
    assert.ok(first.preset);
    const second = a.queue(board, () => 'reload', () => 'before');
    assert.strictEqual(second.preset, undefined, 'the opening view is given once');
    board.rows[0].may_take = true;
    same(world('').queue({ view: 'orders_in', rows: board.rows }, () => {}, () => {}).bulk, [{ id: 'me' }, { id: 'to' }]);
    const back = world('?keep=1').queue({ view: 'done', rows: [] }, () => {}, () => {});
    assert.strictEqual(back.preset, undefined);
    assert.strictEqual(seen[seen.length - 1].everyone, false);
  });

  /* ───────── cap-definitions-words.js ───────── */
  await say('the definition words: each facet, pricing kind, price origin and offer kind has its label; an unknown one stands as its own key; a note is empty when unknown', () => {
    const d = run('cap-definitions-words.js');
    assert.strictEqual(d.cbDefFacetLabel('bom'), 'Consists of — what it is made from');
    assert.strictEqual(d.cbDefFacetLabel('zzz'), 'zzz');
    assert.ok(d.cbDefFacetNote('units').startsWith('The base unit and the factors to convert into it.'));
    assert.strictEqual(d.cbDefFacetNote('zzz'), '');
    assert.strictEqual(d.cbDefPricingLabel('tiered'), 'Tiered — the price changes with quantity');
    assert.strictEqual(d.cbDefPricingLabel('x'), 'x');
    assert.strictEqual(d.cbDefPricingNote('fixed'), 'What you charge, full stop. Most prices are this, and that is fine.');
    assert.strictEqual(d.cbDefPricingNote('x'), '');
    assert.strictEqual(d.cbDefOriginLabel('url'), 'A web page');
    assert.strictEqual(d.cbDefOriginLabel('manual'), 'Set by hand');
    assert.strictEqual(d.cbDefOriginLabel('x'), 'x');
    assert.strictEqual(d.cbDefOriginNote('system'), 'Your own ERP or a price-list id. The ref is the identifier there.');
    assert.strictEqual(d.cbDefOriginNote('x'), '');
    assert.strictEqual(d.cbDefOfferLabel('percent_off'), 'Percentage off');
    assert.strictEqual(d.cbDefOfferLabel('amount_off'), 'Flat amount off');
    assert.strictEqual(d.cbDefOfferLabel('shipping'), 'Shipping — free, flat or a percentage');
    assert.strictEqual(d.cbDefOfferLabel('x'), 'x');
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
