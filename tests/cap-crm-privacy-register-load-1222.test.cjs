'use strict';
// COV-LOAD-9: cap-crm-privacy-register.js loaded under its REAL absolute path (the run recorder credits only that); answers worked by hand.
// Map cell: area 11 web_module cap-crm-privacy-register.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);

const log = { api: [], toast: [], dialog: [], closed: 0, nav: [], go: [], bar: [], quiet: [], refresh: 0, destroyed: 0 };
const nodes = {};
const box = { console };
box.window = box;
box.globalThis = box;
box.tx = (s) => s;
box.txf = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]);
box.esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
box.bkDate = (d) => 'D' + d;
box.crmPlural = (n, a, b) => n + ' ' + a;
box.crmErrWords = (f, w) => 'err:' + w;
box.crmEdit = () => true;
box.crmViewWhy = () => 'View only';
box.crmViewOnlyBtn = (id, text, why) => '<view ' + id + ' ' + text + ' ' + why + '>';
box.crmBar = (left, right, flag) => log.bar.push([left, right, flag]);
box.crmNav = (n) => log.nav.push(n);
box.crmLocalISO = () => '2026-12-22';
box.cbQuiet = (w) => log.quiet.push(w);
box.toast = (m) => log.toast.push(m);
box.closeModal = () => { log.closed += 1; };
box.CRM = { route: { view: 'privacy' } };
box.CRM_REQ_KIND = { access: 'A copy', erase: 'Erase' };
box.CRM_REQ_OUT = { done: 'Done', refused: 'Refused' };
box.PRIV_REQUESTS = { rows: [], total: 0, open: 0, late: 0, state: 'loading', err: null, page: 1, limit: 25, api: null, mayAnswer: false, why: null, openOnly: false, busy: false };
box.ui = { dialog: (o) => log.dialog.push(o), footerAction: (a) => '[' + a.name + ']' };
box.api = (name, o) => { log.api.push([name, o]); return Promise.resolve(box.nextReply); };
box.CBList = { mount: (el, cfg) => { log.mount = cfg; return { refresh: () => { log.refresh += 1; }, destroy: () => { log.destroyed += 1; } }; } };
box.document = { getElementById: (id) => nodes[id] || null };
vm.createContext(box);
const full = path.join(ROOT, 'public', 'app', 'cap-crm-privacy-register.js');
vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
const P = box.PRIV_REQUESTS;

(async () => {
  // bar
  box.crmPrivBar();
  assert.ok(log.bar[0][1].includes('crm-prv-add') && log.bar[0][0].includes('Parties') && log.bar[0][2] === true);
  box.crmEdit = () => false;
  box.crmPrivBar();
  assert.strictEqual(log.bar[1][1], '<view crm-prv-add + Log a request View only>', 'a view-only person gets the greyed button');
  box.crmEdit = () => true;

  // due cell
  assert.strictEqual(box.crmPrivDueCell({ answered_at: 'x', outcome: 'done' }), '<span class="tag green">Done</span>');
  assert.strictEqual(box.crmPrivDueCell({ answered_at: 'x', outcome: 'zz', answered_late: true }), '<span class="tag amber">Answered · late</span>');
  assert.strictEqual(box.crmPrivDueCell({ request_id: 'r1', due_at: '2026-12-30' }), '<span class="tag" data-testid="crm-prv-due-r1">D2026-12-30</span>');
  assert.strictEqual(box.crmPrivDueCell({ request_id: 'r1', due_at: '2026-12-01', late: true }), '<span class="tag amber" data-testid="crm-prv-due-r1">Late · D2026-12-01</span>');

  // columns
  const cols = box.crmPrivColumns();
  same(cols.map((c) => c.key), ['who', 'kind', 'due', 'received', 'country', 'answer']);
  const c = Object.fromEntries(cols.map((x) => [x.key, x]));
  same([c.who.cell({ who: 'Asha' }), c.kind.cell({ kind: 'erase' }), c.kind.cell({ kind: 'odd' }), c.received.cell({ received_at: '2026-12-02' })], ['Asha', 'Erase', 'odd', 'D2026-12-02']);
  same([c.country.cell({}), c.country.cell({ country: 'AU' }), c.answer.cell({}), c.answer.cell({ answer: 'Sent' })], ['—', 'AU', '—', 'Sent']);

  // list states
  const st = box.crmPrivListStates();
  P.state = 'ready'; P.late = 2; P.open = 0; P.total = 4;
  same(st.head(), { title: 'Privacy requests', chips: [{ text: '2 late', tid: 'crm-prv-late' }, { text: 'All answered', tid: 'crm-prv-allanswered' }] });
  P.late = 0; P.open = 1;
  same(st.head().chips, [], 'none late, one open: no chips');
  P.state = 'loading';
  same(st.head().chips, [], 'not ready: no chips');
  assert.strictEqual(st.state(), 'loading');
  P.state = 'error';
  assert.strictEqual(st.state(), 'error');
  P.state = 'ready';
  assert.strictEqual(st.state(), null);
  assert.strictEqual(st.error(), 'err:privacy requests');
  same(box.crmPrivFilters()[0].options, [{ v: '1', label: 'Open' }]);
  assert.strictEqual(box.crmPrivFilters()[0].match(), true);

  // empty words
  P.state = 'refused';
  assert.strictEqual(box.crmPrivEmpty().title, 'Your login cannot see privacy requests.');
  P.state = 'notyet';
  assert.strictEqual(box.crmPrivEmpty().title, 'Privacy requests start after an update.');
  P.state = 'ready';
  assert.strictEqual(box.crmPrivEmpty().title, 'No privacy requests.');

  // foot
  P.total = 0;
  assert.strictEqual(box.crmPrivFoot(), '');
  P.total = 25;
  assert.strictEqual(box.crmPrivFoot(), '', 'one page: no foot');
  P.total = 60; P.page = 1;
  const foot = box.crmPrivFoot();
  assert.ok(foot.includes('Page 1 of 3') && foot.includes('data-v="0" disabled data-testid="crm-prv-prev"') && foot.includes('data-v="2"  data-testid="crm-prv-next"') === false);
  assert.ok(foot.includes('data-v="2" data-testid="crm-prv-next"'), 'next goes to page 2, enabled');
  P.page = 3;
  const last = box.crmPrivFoot();
  assert.ok(last.includes('Page 3 of 3') && last.includes('data-v="4" disabled data-testid="crm-prv-next"') && last.includes('data-v="2" data-testid="crm-prv-prev"'));
  P.state = 'loading';
  assert.strictEqual(box.crmPrivFoot(), '');
  P.state = 'ready'; P.page = 1;

  // remote
  const remote = box.crmPrivRemote();
  assert.strictEqual(remote.total(), 60);
  const calls = log.api.length;
  P.page = 2;
  remote.onQuery({ filt: { open: '1' } });
  same([P.openOnly, P.page], [true, 1], 'a new query goes back to page 1');
  await new Promise((r) => setTimeout(r, 0));
  const q = log.api[calls];
  same(q, ['crmPrivReqs', { query: { page: 1, limit: 25, open: '1' } }], 'open-only is sent');
  remote.onQuery({ filt: {} });
  assert.strictEqual(P.openOnly, false);
  await new Promise((r) => setTimeout(r, 0));
  same(log.api[calls + 1][1].query, { page: 1, limit: 25 }, 'all: no open key');
  assert.strictEqual(remote.foot, box.crmPrivFoot);

  // apply and fail states
  box.crmPrivApply([{ request_id: 'a' }, { request_id: 'b' }]);
  same([P.rows.length, P.total, P.open, P.late, P.mayAnswer, P.why, P.limit, P.state], [2, 2, 0, 0, false, null, 25, 'ready'], 'a bare list: total is its length');
  box.crmPrivApply({ requests: [{ request_id: 'a' }], total: '9', open: '3', late: '1', may_answer: 1, why: 'W', limit: '10' });
  same([P.rows.length, P.total, P.open, P.late, P.mayAnswer, P.why, P.limit], [1, 9, 3, 1, true, 'W', 10]);
  assert.strictEqual(box.crmPrivFailState({ status: 503 }), 'notyet');
  assert.strictEqual(box.crmPrivFailState({ status: 403 }), 'refused');
  assert.strictEqual(box.crmPrivFailState({ status: 500 }), 'error');
  assert.strictEqual(box.crmPrivFailState(null), 'error');

  // load and refresh
  nodes.crm_prv = {};
  P.api = { refresh: () => { log.refresh += 1; } };
  box.nextReply = { requests: [{ request_id: 'z' }], total: 1 };
  await box.crmPrivLoad();
  assert.strictEqual(P.state, 'ready');
  same(log.nav.slice(-1), ['privacy'], 'the nav follows the load');
  box.api = () => Promise.reject({ status: 403 });
  await box.crmPrivLoad();
  same([P.state, P.err.status], ['refused', 403]);
  box.api = (name, o) => { log.api.push([name, o]); return Promise.resolve(box.nextReply); };
  box.CRM.route = { view: 'parties' };
  const navs = log.nav.length;
  box.crmPrivRefresh();
  assert.strictEqual(log.nav.length, navs, 'another screen: no nav repaint');

  // logging a request
  let focused = 0;
  nodes.crm_prv_who = { focus: () => { focused += 1; }, value: '' };
  box.crmPrivReqOpen({ who: 'A<b>', party: 'p1' });
  const dlg = log.dialog[0];
  assert.ok(dlg.title === 'Log a privacy request' && dlg.body.includes('value="A&lt;b>"') && dlg.body.includes('<option value="erase">Erase</option>') && dlg.body.includes('value="2026-12-22"') && dlg.body.includes('id="crm_prv_party" value="p1"'));
  assert.ok(dlg.footerHtml.startsWith('[cancel]') && dlg.footerHtml.includes('crm-prv-save'));
  assert.strictEqual(focused, 1, 'focus goes to the who box');
  box.crmPrivReqOpen();
  assert.strictEqual(focused, 2);
  nodes.crm_prv_msg = { textContent: '' };
  nodes.crm_prv_kind = { value: 'access' };
  nodes.crm_prv_when = { value: '2026-12-20' };
  nodes.crm_prv_party = { value: '' };
  await box.crmPrivReqSave();
  assert.strictEqual(nodes.crm_prv_msg.textContent, 'Who asked? A name, phone or e-mail.', 'who is needed');
  nodes.crm_prv_who.value = ' Asha ';
  box.nextReply = { requests: [] };
  const before = log.api.length;
  await box.crmPrivReqSave();
  const added = log.api.slice(before).filter((a) => a[0] === 'crmPrivReqAdd')[0];
  const body = added[1].body;
  same([body.who, body.kind, body.received_at, 'party_id' in body], ['Asha', 'access', new Date('2026-12-20T09:00:00').toISOString(), false]);
  same([log.closed, log.toast.slice(-1), P.page, P.busy], [1, ['Logged'], 1, false], 'closed, toasted, page 1, not busy');
  nodes.crm_prv_party.value = 'p1';
  await box.crmPrivReqSave();
  assert.strictEqual(log.api.filter((a) => a[0] === 'crmPrivReqAdd').pop()[1].body.party_id, 'p1', 'a preset party is sent');
  box.api = () => Promise.reject({ status: 400, data: { why: 'Bad who' } });
  await box.crmPrivReqSave();
  assert.strictEqual(nodes.crm_prv_msg.textContent, 'Bad who', 'the server reason shows');
  assert.strictEqual(P.busy, false, 'busy is cleared after a failure');
  P.busy = true;
  const quiet = log.api.length;
  await box.crmPrivReqSave();
  assert.strictEqual(log.api.length, quiet, 'busy: ignored');
  P.busy = false;
  box.api = (name, o) => { log.api.push([name, o]); return Promise.resolve(box.nextReply); };

  // why
  assert.strictEqual(box.crmPrivWhy({ status: 503 }), 'Privacy requests start after an update. Nothing is lost.');
  assert.strictEqual(box.crmPrivWhy({ status: 400, data: { message: 'M' } }), 'M');
  assert.strictEqual(box.crmPrivWhy({ status: 500, data: { why: 'W' } }), "Couldn't save that. Try again.", 'a server fault stays generic');
  assert.strictEqual(box.crmPrivWhy(null), "Couldn't save that. Try again.");

  // answering
  P.rows = [{ request_id: 'r1', who: 'Asha', kind: 'erase', due_at: '2026-12-30' }, { request_id: 'r2', who: 'Bo', kind: 'access', due_at: '2026-12-31' }];
  const dialogs = log.dialog.length;
  box.crmPrivAnswerOpen('nope');
  assert.strictEqual(log.dialog.length, dialogs, 'an unknown request opens nothing');
  P.mayAnswer = false; P.why = null;
  box.crmPrivAnswerOpen('r1');
  assert.strictEqual(log.toast.slice(-1)[0], 'Only the owner answers');
  P.why = 'Owner only';
  box.crmPrivAnswerOpen('r1');
  assert.strictEqual(log.toast.slice(-1)[0], 'Owner only');
  P.mayAnswer = true;
  let afocus = 0;
  nodes.crm_prv_ans = { focus: () => { afocus += 1; }, value: '' };
  box.crmPrivAnswerOpen('r1');
  const ad = log.dialog.slice(-1)[0];
  assert.ok(ad.titleText === 'Answer · Asha' && ad.body.includes('crm-prv-erase-note') && ad.body.includes('A copy') === false && ad.body.includes('<option value="refused">Refused</option>') && ad.footerHtml.includes('data-id="r1"'));
  assert.strictEqual(afocus, 1);
  box.crmPrivAnswerOpen('r2');
  assert.ok(!log.dialog.slice(-1)[0].body.includes('crm-prv-erase-note'), 'the erase note only for erase');
  nodes.crm_prv_amsg = { textContent: '' };
  nodes.crm_prv_out = { value: 'done' };
  await box.crmPrivAnswerSave('r1');
  assert.strictEqual(nodes.crm_prv_amsg.textContent, 'Write what was done, or why not.');
  nodes.crm_prv_ans.value = ' Sent a copy ';
  const closed = log.closed;
  await box.crmPrivAnswerSave('r1');
  same(log.api.filter((a) => a[0] === 'crmPrivReqAnswer').pop(), ['crmPrivReqAnswer', { params: { id: 'r1' }, body: { outcome: 'done', answer: 'Sent a copy' } }]);
  same([log.closed - closed, log.toast.slice(-1)[0]], [1, 'Answered']);
  box.api = () => Promise.reject({ status: 503 });
  await box.crmPrivAnswerSave('r1');
  assert.ok(nodes.crm_prv_amsg.textContent.startsWith('Privacy requests start after an update'));
  assert.strictEqual(P.busy, false);
  box.api = (name, o) => { log.api.push([name, o]); return Promise.resolve(box.nextReply); };

  // row actions
  const act = box.crmPrivRowActions()[0];
  P.mayAnswer = false; P.why = null;
  same([act.why({ answered_at: 'x' }), act.why({}), act.id], ['Answered once', 'Only the owner answers', 'answer']);
  P.why = 'Because';
  assert.strictEqual(act.why({}), 'Because');
  P.mayAnswer = true;
  assert.strictEqual(act.why({}), '');
  P.rows = [{ request_id: 'r2', who: 'Bo', kind: 'access', due_at: '2026-12-31' }];
  const d2 = log.dialog.length;
  act.run({ request_id: 'r2' });
  assert.strictEqual(log.dialog.length, d2 + 1, 'run opens the answer sheet');

  // the screen
  nodes.screen = { className: '', innerHTML: '' };
  P.api = { destroy: () => { log.destroyed += 1; }, refresh() {} };
  const apis = log.api.length;
  box.crmPrivacy(false, { add: '1', who: 'Pre' });
  assert.strictEqual(nodes.screen.className, 'screen flush');
  assert.strictEqual(log.destroyed, 1, 'the old list is torn down');
  const cfg = log.mount;
  same([cfg.key, cfg.defaultCols, cfg.cardMax, cfg.fill], ['crm-privacy', ['who', 'kind', 'due'], 3, true]);
  assert.strictEqual(cfg.id({ request_id: 'q' }), 'q');
  assert.strictEqual(cfg.rowTid({ request_id: 'q' }), 'crm-prv-q');
  P.state = 'loading';
  same(cfg.rows(), []);
  P.state = 'ready'; P.rows = [1];
  same(cfg.rows(), [1]);
  assert.ok(log.api.length > apis, 'drawn outside a frame: loads');
  assert.ok(log.dialog.slice(-1)[0].title === 'Log a privacy request', 'add=1 for an editor opens the sheet');
  P.api = { destroy: () => { throw new Error('x'); } };
  const dl = log.dialog.length;
  box.crmPrivacy(true);
  assert.strictEqual(log.quiet.length, 1, 'a failing teardown is noted, the new list still mounts');
  assert.strictEqual(log.dialog.length, dl, 'in a frame: no load, no sheet');
  console.log('cap-crm-privacy-register-load-1222: ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
