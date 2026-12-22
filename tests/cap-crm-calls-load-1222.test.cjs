'use strict';
// COV-LOAD-9: cap-crm-calls.js loaded under its REAL absolute path (the run recorder credits only that); answers worked by hand.
// Map cell: area 11 web_module cap-crm-calls.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);

const log = { api: [], toast: [], dialog: [], run: [], refresh: 0, nav: [], go: [], loads: 0, closed: 0, opened: [] };
const nodes = {};
const box = { console };
box.window = box;
box.globalThis = box;
box.tx = (s) => s;
box.esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
box.CRM_LEADS_WAIT = 'Leads wait';
box.CRM_PAGE = 50;
box.CRM_STAGE = { lead: 'Lead', demo: 'Demo' };
box.CRM = { route: { nav: 'calls' }, shopDay: null };
box.crmViewWhy = () => 'View only';
box.crmMaySet = (m) => { log.may = m; };
box.crmOwner = () => false;
box.crmEdit = () => true;
box.crmNav = (n) => log.nav.push(n);
box.crmLoad = () => { log.loads += 1; };
box.crmGo = (h) => log.go.push(h);
box.crmBar = () => {};
box.crmAppName = () => 'CRM';
box.crmStageChip = (o) => '[' + o.stage + ']';
box.crmErrWords = (f, w) => 'err:' + w;
box.crmWatch = (el, fn) => { log.watch = fn; };
box.bkDate = (d) => 'D' + d;
box.toast = (m) => log.toast.push(m);
box.closeModal = () => { log.closed += 1; };
box.ui = { dialog: (o) => log.dialog.push(o) };
box.api = (name, o) => { log.api.push([name, o]); return Promise.resolve(box.nextReply); };
box.CBList = {
  every: async (fn) => { const first = await fn(1); return first.rows; },
  mount: (el, cfg) => { log.mount = cfg; return { el: null, refresh: () => { log.refresh += 1; }, open: (id, on) => log.opened.push([id, on]) }; }
};
box.CBAction = { run: (btn, fn, opts) => { log.run.push({ btn, fn, opts }); return Promise.resolve(); } };
box.document = {
  body: { contains: () => true },
  getElementById: (id) => nodes[id] || null
};
vm.createContext(box);
const full = path.join(ROOT, 'public', 'app', 'cap-crm-calls.js');
vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });

(async () => {
  // words
  assert.strictEqual(box.crmCallWords({ data: { code: 'LEADS_NOT_MIGRATED' } }), 'Leads wait');
  assert.ok(box.crmCallWords({ data: { code: 'CRM_NOT_MIGRATED' } }).startsWith('Calls and follow-ups start after an update'));
  assert.strictEqual(box.crmCallWords({ status: 403 }), 'View only');
  assert.strictEqual(box.crmCallWords({ data: { code: 'NEED_DAY' } }), 'Pick a day.');
  assert.strictEqual(box.crmCallWords({ data: { code: 'BAD_DUE' } }), 'Pick a day from today.');
  assert.strictEqual(box.crmCallWords({ data: { code: 'BAD_AFTER' } }), 'Pick a day from today.');
  assert.strictEqual(box.crmCallWords({ data: { code: 'NOT_FOUND' } }), 'Not your party.');
  assert.strictEqual(box.crmCallWords(null), "Couldn't save that. Try again.");

  // read and apply
  box.nextReply = { rows: [{ party_id: 'p1', followup_id: 'f1' }, { party_id: 'p2' }], outcomes: [{ key: 'no_answer' }, { key: 'call_back', ask: true, presets: ['today', 'x'], moves: true }], may: { ok: false }, late: '2', shop_day: '2026-12-22' };
  const read = await box.crmCallsRead('mine');
  same(log.api[0], ['crmCalls', { query: { scope: 'mine', page: 1, limit: 50 } }], 'the first page is asked with the scope');
  assert.strictEqual(read.rows.length, 2);
  box.crmCallsApply(read);
  same(box.CALLS.rows.map((r) => r.id), ['f1', 'new-p2'], 'a row with no follow-up is "new-" + party');
  same([box.CALLS.may, box.CALLS.late, box.CRM.shopDay, log.may], [{ ok: false }, 2, '2026-12-22', { ok: false }]);
  box.crmCallsApply({ rows: [], head: {} });
  same([box.CALLS.may, box.CALLS.late, box.CALLS.outcomes], [{ ok: true }, 0, []], 'an empty head resets');

  // load: success, stale, failure
  box.CALLS.api = { el: {}, refresh: () => { log.refresh += 1; }, open: (id, on) => log.opened.push([id, on]) };
  await box.crmCallsLoad();
  same([box.CALLS.state, box.CALLS.loaded, box.CALLS.err], ['ready', true, null]);
  same(log.nav, ['calls'], 'the nav is repainted');
  assert.ok(log.refresh >= 2, 'refreshed on loading and on ready');
  assert.strictEqual(log.api[log.api.length - 1][1].query.scope, 'mine', 'a non-owner reads "mine"');
  box.crmOwner = () => true;
  await box.crmCallsLoad(true);
  assert.strictEqual(log.api[log.api.length - 1][1].query.scope, 'all', 'an owner reads "all"');
  box.CALLS.scope = 'mine';
  await box.crmCallsLoad(true);
  assert.strictEqual(log.api[log.api.length - 1][1].query.scope, 'mine', 'the chosen scope wins');
  const navs = log.nav.length;
  const pending = box.crmCallsLoad(true);
  box.CALLS.gen += 1;
  await pending;
  assert.strictEqual(log.nav.length, navs, 'a stale answer is dropped');
  box.CALLS.loaded = false;
  box.api = () => Promise.reject({ status: 503 });
  await box.crmCallsLoad();
  same([box.CALLS.state, box.CALLS.err.status], ['notyet', 503], 'a 503 before any load: not yet');
  box.api = () => Promise.reject({ status: 500 });
  await box.crmCallsLoad();
  assert.strictEqual(box.CALLS.state, 'error');
  box.CALLS.loaded = true;
  await box.crmCallsLoad(true);
  assert.strictEqual(box.CALLS.state, 'ready', 'a failure after a load keeps the list');
  box.api = (name, o) => { log.api.push([name, o]); return Promise.resolve(box.nextReply); };

  // cells
  assert.ok(box.crmCallPhone({ party_id: 'p1', phone: '0400 111 222' }).includes('href="tel:0400111222"'));
  const nocall = box.crmCallPhone({ party_id: 'p1', phone: '0400', may_call: false, call_why: 'On the register' });
  assert.ok(nocall.includes('crm-call-nocall-p1') && nocall.includes('On the register') && !nocall.includes('href'));
  assert.ok(box.crmCallPhone({ party_id: 'p1', phone: '0400', may_call: false }).includes('Do not call'));
  assert.ok(box.crmCallPhone({ party_id: 'p1' }).includes('no phone'));
  assert.ok(box.crmCallDue({ new: true }).includes('crm-call-new'));
  assert.strictEqual(box.crmCallDue({ late: true, due_day: '2026-12-01' }), '<span class="late red">⚠ Late · D2026-12-01</span>');
  assert.strictEqual(box.crmCallDue({}), 'Today');
  assert.strictEqual(box.crmCallLast({}), '<span class="sub">—</span>');
  assert.strictEqual(box.crmCallLast({ last_outcome: 'Call back' }), 'Call back');
  assert.strictEqual(box.crmCallLast({ last_outcome: 'Call back', last_at: '2026-12-02' }), 'Call back <span class="sub">D2026-12-02</span>');

  // why and actions
  box.crmEdit = () => false;
  assert.strictEqual(box.crmCallWhy({})(), 'View only');
  box.crmEdit = () => true;
  box.CALLS.may = { ok: false };
  assert.strictEqual(box.crmCallWhy({ moves: true })(), 'Leads wait');
  assert.strictEqual(box.crmCallWhy({})(), '', 'a call that moves nothing is not held');
  box.CALLS.may = { ok: true };
  assert.strictEqual(box.crmCallWhy({ moves: true })(), '');
  box.CALLS.outcomes = [{ key: 'no_answer' }, { key: 'zzz' }];
  const acts = box.crmCallActions();
  same(acts.map((a) => [a.id, a.label, a.icon, a.tid]), [['no_answer', 'No answer', '📵', 'crm-call-no_answer'], ['zzz', 'zzz', '•', 'crm-call-zzz']], 'unknown outcomes use their key and a dot');

  // script
  const script = box.crmCallScriptHTML({ id: 'f1', stage: 'demo' });
  assert.ok(script.includes('data-stage="demo"') && script.includes('crm-call-line-3') && script.includes('Confirm the demo day') && script.includes('First call') && script.includes('Script · Demo'));
  const own = box.crmCallScriptHTML({ id: 'f1', stage: 'nowhere', script: ['Own line'], what: 'Send quote' });
  assert.ok(own.includes('1 · Own line') && own.includes('Follow-up: Send quote') && !own.includes('crm-call-line-2'), 'the server script and the follow-up reason');
  assert.ok(box.crmCallScriptHTML({ id: 'a' }).includes('Say who you are'), 'no stage: lead script');
  assert.ok(box.crmCallScriptHTML({ id: 'a', stage: 'nowhere' }).includes('Say who you are'), 'unknown stage: lead script');

  // next
  const rowsEls = [{ getAttribute: () => 'a' }, { getAttribute: () => 'b' }, { getAttribute: () => 'c' }];
  box.CALLS.api = { el: { querySelectorAll: () => rowsEls }, refresh: () => { log.refresh += 1; }, open: (id, on) => log.opened.push([id, on]) };
  assert.strictEqual(box.crmCallFollowing('a'), 'b');
  assert.strictEqual(box.crmCallFollowing('c'), null, 'the last row has none after it');
  assert.strictEqual(box.crmCallFollowing('zz'), null);
  box.CALLS.api = null;
  assert.strictEqual(box.crmCallFollowing('a'), null);
  box.crmCallNext('a');
  assert.strictEqual(log.opened.length, 0, 'no list, nothing opens');
  box.CALLS.api = { el: { querySelectorAll: () => rowsEls }, open: (id, on) => log.opened.push([id, on]), refresh() {} };
  log.opened.length = 0;
  box.crmCallNext('a');
  same(log.opened, [['a', false], ['b', true]], 'close this row, open the next');
  log.opened.length = 0;
  box.crmCallNext('c');
  same([log.opened, log.toast[log.toast.length - 1]], [[['c', false]], 'That was the last call on the list.']);

  // pick, send, click
  const call = { party_id: 'p1', followup_id: 'f1', id: 'f1', party_name: 'Asha' };
  nodes.crm_call_msg = { textContent: '' };
  box.crmCallPick(call, { key: 'no_answer' });
  assert.strictEqual(log.run.length, 1, 'no question: sent at once');
  box.crmCallPick(call, { key: 'call_back', ask: true, presets: ['today', 'tomorrow', '3days'] });
  const dlg = log.dialog[0];
  assert.ok(dlg.titleText === 'Call back · Asha' && dlg.body.includes('crm-call-after-3days') && dlg.body.includes('In 3 days') && dlg.body.includes('crm_call_day'));
  same(dlg.actions.map((a) => a.name), ['cancel', 'save']);
  assert.strictEqual(box.CALLS.pick.o.key, 'call_back');

  const sent = log.run[0];
  assert.strictEqual(sent.opts.key, 'call-outcome:p1');
  assert.strictEqual(sent.opts.busy, undefined, 'no button: no busy words');
  await sent.fn();
  const posted = log.api.filter((a) => a[0] === 'crmOutcome').pop();
  same(posted[1], { params: { id: 'p1' }, body: { outcome: 'no_answer', followup_id: 'f1' } }, 'the call answers its own follow-up');
  sent.opts.onFail('w', { data: { code: 'NEED_DAY' } });
  assert.strictEqual(nodes.crm_call_msg.textContent, 'Pick a day.', 'the failure shows in the dialog');
  delete nodes.crm_call_msg;
  box.CALLS.rows = [{ party_id: 'p1' }, { party_id: 'p2' }];
  box.nextReply = { rows: [{ party_id: 'p2' }] };
  box.CALLS.api = { el: { querySelectorAll: () => rowsEls }, open: (id, on) => log.opened.push([id, on]), refresh: () => { log.refresh += 1; } };
  box.CBAction.run = (btn, fn, opts) => { log.run.push({ btn, fn, opts }); return Promise.resolve(); };
  const closedBefore = log.closed, loadsBefore = log.loads;
  log.opened.length = 0;
  box.crmCallSend({ party_id: 'p1', id: 'a' }, { key: 'x' }, { after: 'today' }, { b: 1 });
  const second = log.run[log.run.length - 1];
  assert.strictEqual(second.opts.busy, 'Saving…', 'with a button: busy words');
  second.opts.onFail('w', { status: 403 });
  assert.strictEqual(log.toast[log.toast.length - 1], 'View only', 'no dialog: a toast');
  await second.opts.outcome({ suggest: true });
  same(box.CALLS.rows.map((r) => r.party_id), ['p2'], 'the row leaves the list');
  assert.strictEqual(log.toast[log.toast.length - 1], 'Saved. Try Not now?');
  same([log.closed - closedBefore, log.loads - loadsBefore, log.opened[0]], [1, 1, ['b', true]], 'closed, reloaded, the next row opens');
  await second.opts.outcome(null);
  assert.strictEqual(log.toast[log.toast.length - 1], 'Saved');
  box.LEADS = { loaded: true };
  let leads = 0;
  box.crmLeadsLoad = () => { leads += 1; };
  await second.opts.outcome({});
  assert.strictEqual(leads, 1, 'a loaded leads list is refreshed too');

  // click
  const el = (attrs) => ({ getAttribute: (k) => attrs[k] });
  assert.strictEqual(box.crmCallClick('other', el({})), false);
  log.opened.length = 0;
  assert.strictEqual(box.crmCallClick('callnext', el({ 'data-id': 'a' })), true);
  assert.strictEqual(log.opened[0][0], 'a');
  box.CALLS.pick = null;
  const before = log.run.length;
  assert.strictEqual(box.crmCallClick('callafter', el({ 'data-v': 'today' })), true);
  assert.strictEqual(log.run.length, before, 'no dialog open: nothing sent');
  box.CALLS.pick = { c: call, o: { key: 'call_back' } };
  box.crmCallClick('callafter', el({ 'data-v': 'tomorrow' }));
  assert.strictEqual(log.run.length, before + 1);
  same(await (async () => { await log.run[before].fn(); return log.api.filter((a) => a[0] === 'crmOutcome').pop()[1].body; })(), { outcome: 'call_back', followup_id: 'f1', after: 'tomorrow' });
  nodes.crm_call_day = { value: '' };
  nodes.crm_call_msg = { textContent: '' };
  box.crmCallClick('callday', el({}));
  assert.strictEqual(log.run.length, before + 1, 'no day picked: nothing sent');
  assert.strictEqual(nodes.crm_call_msg.textContent, 'Pick a day.');
  nodes.crm_call_day.value = '2026-12-30';
  box.crmCallClick('callday', el({}));
  assert.strictEqual(log.run.length, before + 2);
  await log.run[before + 1].fn();
  assert.strictEqual(log.api.filter((a) => a[0] === 'crmOutcome').pop()[1].body.due_at, '2026-12-30');
  delete nodes.crm_call_msg;
  nodes.crm_call_day.value = '';
  assert.strictEqual(box.crmCallExtra('callday', el({})), null, 'no day and no message box: nothing');
  assert.strictEqual(box.crmCallExtra('callafter', el({ 'data-v': 'today' })).after, 'today');

  // columns, states, filters, mount
  const cols = box.crmCallColumns();
  same(cols.map((c) => c.key), ['party', 'phone', 'stage', 'due', 'last']);
  const c = Object.fromEntries(cols.map((x) => [x.key, x]));
  assert.strictEqual(c.party.cell({ party_name: 'A&B' }), '<span class="nm">A&amp;B</span>');
  assert.strictEqual(c.party.cell({}), '<span class="nm">—</span>');
  assert.strictEqual(c.stage.cell({ stage: 'demo' }), '[demo]');
  same([c.phone.value({}), c.due.value({}), c.last.value({}), c.due.value({ due_day: '2026-12-01' }), c.party.value({ party_name: 'X' }), c.stage.value({ stage: 's' })], ['', '0000', '', '2026-12-01', 'X', 's']);
  const st = box.crmCallsListStates();
  box.CALLS.state = 'ready';
  box.CALLS.rows = [];
  same(st.head(), { title: 'Calls', chips: [{ text: 'No calls today', tid: 'crm-calls-none' }] });
  box.CALLS.rows = [{}];
  same(st.head().chips, []);
  box.CALLS.state = 'loading';
  assert.strictEqual(st.state(), 'loading');
  box.CALLS.state = 'error';
  assert.strictEqual(st.state(), 'error');
  box.CALLS.state = 'ready';
  assert.strictEqual(st.state(), null);
  assert.strictEqual(st.error(), 'err:your calls');
  assert.strictEqual(st.search({ party_name: 'A', phone: '1' }), 'A 1');
  box.CALLS.state = 'notyet';
  assert.strictEqual(st.empty().sub, 'Nothing is lost.');
  box.CALLS.state = 'ready';
  assert.strictEqual(st.empty().title, 'No calls today.');
  st.onOpen({ party_id: 'a b' });
  same(log.go, ['#/party/a%20b']);
  const before2 = log.api.length;
  st.onRetry();
  assert.ok(log.api.length > before2, 'retry reloads');
  same(box.crmCallsFilters('all')[0].options, [{ v: 'mine', label: 'Mine' }]);
  same([box.crmCallsFilters('all')[0].all, box.crmCallsFilters('mine')[0].all, box.crmCallsFilters('mine')[0].options[0].v], ['Everyone', 'Mine', 'all']);
  assert.strictEqual(box.crmCallsFilters('mine')[0].match(), true);

  nodes.screen = { className: '', innerHTML: '' };
  nodes.crm_calls = {};
  box.CALLS.loaded = true;
  const apis = log.api.length;
  box.crmCalls(false);
  assert.strictEqual(nodes.screen.className, 'screen flush');
  assert.ok(nodes.screen.innerHTML.includes('crm-calls'));
  const cfg = log.mount;
  same([cfg.key, cfg.defaultCols, cfg.cardMax, cfg.next === box.crmCallScriptHTML], ['crm-calls', ['party', 'phone', 'due'], 3, true]);
  assert.strictEqual(cfg.id({ id: 'q' }), 'q');
  assert.strictEqual(cfg.rowTid({ party_id: 'p9' }), 'crm-call-row-p9');
  box.CALLS.state = 'loading';
  same(cfg.rows(), [], 'not ready: no rows');
  box.CALLS.state = 'ready';
  box.CALLS.rows = [1];
  same(cfg.rows(), [1]);
  assert.ok(log.api.length > apis, 'drawn outside a frame: loads');
  box.CALLS.scope = null;
  log.watch({ filt: { scope: 'mine' } });
  assert.strictEqual(box.CALLS.scope, 'mine', 'a watched filter sets the scope');
  log.watch({ filt: {} });
  assert.strictEqual(box.CALLS.scope, 'all', 'no filter: the default scope (an owner: all)');
  console.log('cap-crm-calls-load-1222: ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
