/* crm-assign-log-small-load-1222.test.cjs — T1: the CRM follow-up assign helpers (cap-crm-assign.js), the Log-a-call sheet (cap-crm-record-log.js) and three small circle helpers (party-id.js, tb-change.js, state-pick.js), LOADED and CALLED (22 Dec 2026, cov-08-1222)
 * OWNS      public/app/cap-crm-assign.js: the session claims, who sees unassigned, the scope options, the holders of a follow-up, the write of an assignment, the assign options, the who list, the headline counts;
 *           public/app/cap-crm-record-log.js: the segment buttons, the sheet body, opening and saving a log (with its follow-up), the both-sides dues line;
 *           public/app/party-id.js (the one id of a reply), public/app/tb-change.js (a change read from the side the account lies on), public/app/state-pick.js (the state table, the shop's state).
 *           Each loads in a vm under its REAL absolute file name (the run recorder credits a vm-loaded script only under an absolute path); every answer is worked by hand.
 * CALLED BY the web CI run (node tests/crm-assign-log-small-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: a fake page (nodes by id), a recorded api, small stubs. Not done here (inline in a .html): nothing.
 * CARD      11-crm-and-marketing/crm · 16-finance/bank-reconciliation-and-bank-rail · 14-books-and-accounting/trial-balance
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 700));
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); };

function load(file, extra) {
  const log = { api: [], logs: [], toast: [], closed: 0, loads: [], opened: [], dialogs: [] };
  const nodes = {};
  const box = Object.assign({
    console, esc, tx: (s) => s, atob, cblog: (l, m) => log.logs.push([l, m]), toast: (m) => log.toast.push(m), closeModal: () => { log.closed++; },
    api: async (key, o) => { log.api.push([key, o]); if (log.fail) throw log.fail; return {}; },
    document: { getElementById: (id) => nodes[id] || null, body: { contains: () => true } },
    CRM: { rows: [], fu: [] }, ui: { dialog: (o) => log.dialogs.push(o) },
  }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return { box, log, nodes };
}

(async () => {
  await say('crmTokenClaims: the claims of a session token (URL-safe base64), nothing when signed out, and a note in the log when the token cannot be read', async () => {
    const p = load('cap-crm-assign.js');
    const json = '{"x":">>>>>>","user":"u1"}';
    const part = Buffer.from(json).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    assert.ok(part.includes('-'), 'the sample needs the URL-safe replacement');
    same(p.box.crmTokenClaims('h.' + part + '.s'), { x: '>>>>>>', user: 'u1' });
    same(p.box.crmTokenClaims(''), {});
    same(p.box.crmTokenClaims(null), {});
    same(p.box.crmTokenClaims('abc'), {});
    assert.strictEqual(p.log.logs.length, 0, 'signed out says nothing');
    same(p.box.crmTokenClaims('h.!!!.s'), {});
    same(p.box.crmTokenClaims('h.' + Buffer.from('notjson').toString('base64') + '.s'), {});
    assert.strictEqual(p.log.logs.length, 2);
    assert.strictEqual(p.log.logs[0][0], 'info');
    has(p.log.logs[0][1], 'crm: the session token has no readable claims: ');
    const quiet = load('cap-crm-assign.js', { cblog: undefined });
    same(quiet.box.crmTokenClaims('h.!!!.s'), {});
  });

  await say('who sees what: unassigned only for a person allowed to assign; the scope picker offers the other side of the default; a follow-up has a holder only while that person is still here', async () => {
    const p = load('cap-crm-assign.js');
    assert.strictEqual(p.box.crmSeesUnassigned(), false);
    p.box.CRM.may = { assign: { ok: false } };
    assert.strictEqual(p.box.crmSeesUnassigned(), false);
    same(p.box.crmScopeOptions('all'), [{ v: 'mine', label: 'Mine' }]);
    same(p.box.crmScopeOptions('mine'), [{ v: 'all', label: 'Everyone' }]);
    p.box.CRM.may = { assign: { ok: true } };
    assert.strictEqual(p.box.crmSeesUnassigned(), true);
    same(p.box.crmScopeOptions('mine'), [{ v: 'all', label: 'Everyone' }, { v: 'unassigned', label: 'Unassigned' }]);
    same(p.box.crmFuHolders({ assignee_user_id: 'u1', assignee_name: 'Asha' }), [{ actor_id: 'u1', name: 'Asha' }]);
    same(p.box.crmFuHolders({ assignee_user_id: 'u1', assignee_name: 'Asha', assignee_left: true }), []);
    same(p.box.crmFuHolders({ assignee_user_id: 'u1' }), []);
    same(p.box.crmFuHolders(null), []);
  });

  await say('crmFuWrite: gives each follow-up to the person (or back to nobody), remembers who held it before; the first refusal stops the rest and is said in its own words', async () => {
    const p = load('cap-crm-assign.js');
    p.box.CRM.fu = [{ followup_id: 'f1', assignee_user_id: 'old' }, { followup_id: 'f2' }];
    const done = await p.box.crmFuWrite(['f1', 'f2', 'zz'], 'u9');
    same(done, { ok: true, assigned: 3, skipped: [], previous: [{ subject_id: 'f1', actor_id: 'old' }, { subject_id: 'f2', actor_id: null }, { subject_id: 'zz', actor_id: null }], sentence: '' });
    same(p.log.api.slice(0, 2), [['crmFollowSet', { params: { id: 'f1' }, body: { assignee_user_id: 'u9' } }], ['crmFollowSet', { params: { id: 'f2' }, body: { assignee_user_id: 'u9' } }]]);
    await p.box.crmFuWrite(['f2'], '');
    same(p.log.api[3][1].body, { assignee_user_id: null });
    const failing = load('cap-crm-assign.js');
    failing.log.fail = { detail: 'Not yours', message: 'x' };
    const out = await failing.box.crmFuWrite(['f1', 'f2'], 'u9');
    same(out, { ok: false, assigned: 0, skipped: [], previous: [], sentence: 'Not yours' });
    assert.strictEqual(failing.log.api.length, 1, 'the second follow-up is not tried');
    failing.log.fail = new Error('Offline');
    assert.strictEqual((await failing.box.crmFuWrite(['f1'], 'u9')).sentence, 'Offline');
    failing.log.fail = {};
    assert.strictEqual((await failing.box.crmFuWrite(['f1'], 'u9')).sentence, "Couldn't save that. Try again.");
  });

  await say('crmAssignOpts and crmFuWhoFill: the follow-up\'s assign options; the who list fills only when there is a list, the box is still on the page and the roster arrives', async () => {
    const p = load('cap-crm-assign.js', { crmFuLoad: () => 'RELOADED' });
    p.box.CRM.may = { assign: { ok: true } };
    const o = p.box.crmAssignOpts();
    same([o.plug, o.noun, o.nounMany, o.flag, o.said], ['followup', 'follow-up', 'follow-ups', 'assignable', true]);
    same([o.subjectOf({ followup_id: 'f9' }), o.roleOf(), o.heldOf({ assignee_user_id: 'u', assignee_name: 'A' }), o.heldOf({})], ['f9', '', true, false]);
    assert.strictEqual(o.write, p.box.crmFuWrite);
    assert.strictEqual(o.reload(), 'RELOADED');
    const select = { innerHTML: 'kept', options: [{ textContent: '' }] };
    p.box.crmFuWhoFill();
    p.nodes.crm_fu_who = select;
    p.box.crmFuWhoFill();
    assert.strictEqual(select.innerHTML, 'kept', 'no roster module, no change');
    const roster = (list) => ({ roster: () => (list instanceof Error ? Promise.reject(list) : Promise.resolve(list)), meId: () => '1' });
    p.box.CBAssign = roster([{ id: '1', name: 'Asha', me: true }, { id: '2', name: 'Bob', holds: 3 }, { id: '3', name: 'Cara <x>' }, { id: '1', name: 'Same id' }]);
    p.box.crmFuWhoFill();
    await settle();
    assert.strictEqual(select.innerHTML, '<option value="">Me</option><option value="2">Bob · 3</option><option value="3">Cara &lt;x&gt;</option>');
    assert.strictEqual(select.options[0].textContent, 'Me · Asha');
    const same2 = { innerHTML: 'kept', options: [{}] };
    p.nodes.crm_fu_who = same2;
    p.box.CBAssign = roster([]);
    p.box.crmFuWhoFill();
    p.box.CBAssign = roster(new Error('down'));
    p.box.crmFuWhoFill();
    p.box.CBAssign = roster([{ id: '2', name: 'Bob' }]);
    p.box.document.body.contains = () => false;
    p.box.crmFuWhoFill();
    await settle();
    assert.strictEqual(same2.innerHTML, 'kept');
    const noMe = load('cap-crm-assign.js');
    noMe.nodes.crm_fu_who = { innerHTML: '', options: [{ textContent: 'first' }] };
    noMe.box.CBAssign = roster([{ id: '2', name: 'Bob' }]);
    noMe.box.crmFuWhoFill();
    await settle();
    assert.strictEqual(noMe.nodes.crm_fu_who.options[0].textContent, 'first', 'without a "me" row the first option is left alone');
  });

  await say('the headline counts: alerts and total kept from a reply; the total adds the walk-ins; the party count falls back to the rows read', async () => {
    const p = load('cap-crm-assign.js');
    assert.strictEqual(p.box.crmTotalOf({ total: 5, walk_ins: [1, 2] }), 7);
    assert.strictEqual(p.box.crmTotalOf({ total: '5' }), 5);
    assert.strictEqual(p.box.crmTotalOf({ total: 0 }), 0);
    assert.strictEqual(p.box.crmTotalOf({}), null);
    assert.strictEqual(p.box.crmTotalOf(null), null);
    p.box.crmKeepHeadlines({ alerts: { late: 2 }, total: 3 });
    same([p.box.CRM.alerts, p.box.CRM.total, p.box.crmPartyCount()], [{ late: 2 }, 3, 3]);
    p.box.CRM.rows = [{}, {}];
    p.box.crmKeepHeadlines(null);
    same([p.box.CRM.alerts, p.box.CRM.total, p.box.crmPartyCount()], [{}, null, 2]);
  });

  await say('the Log sheet markup: segment buttons that say which is pressed, the body with its two segments and boxes, the follow-up box and its presets', async () => {
    const p = load('cap-crm-record-log.js');
    assert.strictEqual(p.box.crmLogSegmentHtml('logkind', [['call', 'Call'], ['visit', 'Visit']], 'call'), '<div class="seg2" role="group"><button data-cbsid="CRM006-B20" type="button" data-crm="logkind" data-v="call" aria-pressed="true" data-testid="crm-logkind-call">Call</button><button data-cbsid="CRM006-B20" type="button" data-crm="logkind" data-v="visit" aria-pressed="false" data-testid="crm-logkind-visit">Visit</button></div>');
    const presets = p.box.crmLogPresetsHtml();
    has(presets, 'data-crm="logpreset" data-v="tomorrow">Tomorrow</button>');
    has(presets, 'data-crm="logpreset" data-v="week">Next week</button>');
    const body = p.box.crmLogBodyHtml();
    has(body, 'data-crm="logkind" data-v="call" aria-pressed="true" data-testid="crm-logkind-call">Call</button>');
    has(body, 'data-v="whatsapp" aria-pressed="false" data-testid="crm-logkind-whatsapp">WhatsApp</button>');
    has(body, '<span id="crm_logdir"><div class="seg2" role="group"><button data-cbsid="CRM006-B20" type="button" data-crm="logdir" data-v="out" aria-pressed="true" data-testid="crm-logdir-out">Out</button>');
    has(body, 'id="crm_log_body" data-testid="crm-log-body" rows="4" placeholder="Said, agreed, asked…"></textarea>');
    has(body, 'id="crm_log_fu" data-crm="logfu" data-testid="crm-log-fu"> Add a follow-up</label>');
    has(body, '<div id="crm_log_fubox" hidden style="display:none;flex-direction:column;gap:8px"><input data-cbsid="CRM006-I02" class="inp" id="crm_log_fuwhat" data-testid="crm-log-fuwhat" placeholder="Call back about…">');
    has(body, 'id="crm_log_fudue" data-testid="crm-log-fudue" type="date"');
    has(body, '<div id="crm_log_msg" class="hint" role="status"></div>');
  });

  await say('crmLogOpen, crmLogFieldText and crmLogEntryBody: opening starts a fresh call-out log for the party and focuses the box; a WhatsApp log is a message, a note has no direction', async () => {
    const p = load('cap-crm-record-log.js');
    p.nodes.crm_log_body = { value: '  spoke to her  ', focus() { this.focused = true; } };
    Object.assign(p.box.LOG, { kind: 'note', dir: 'in', fu: true, busy: true });
    p.box.crmLogOpen({ party_id: 'p1', display_name: 'Asha' });
    same([p.box.LOG.kind, p.box.LOG.dir, p.box.LOG.fu, p.box.LOG.busy, p.box.LOG.p.party_id], ['call', 'out', false, false, 'p1']);
    const dialog = p.log.dialogs[0];
    same([dialog.mount, dialog.pop, dialog.titleText, dialog.testid, dialog.actions.map((a) => a.name)], ['CRM006-U201', 'POP101', 'Log · Asha', 'crm-log-sheet', ['cancel', 'save']]);
    assert.strictEqual(dialog.actions[1].options.testid, 'crm-log-save');
    same(dialog.actions[1].options.data, { crm: 'logsave' });
    has(dialog.body, 'id="crm_log_body"');
    assert.strictEqual(p.nodes.crm_log_body.focused, true);
    assert.strictEqual(p.box.crmLogFieldText('crm_log_body'), 'spoke to her');
    assert.strictEqual(p.box.crmLogFieldText('missing'), '');
    p.nodes.empty = { value: null };
    assert.strictEqual(p.box.crmLogFieldText('empty'), '');
    same(p.box.crmLogEntryBody(), { kind: 'call', direction: 'out', body: 'spoke to her' });
    p.box.LOG.kind = 'whatsapp'; p.box.LOG.dir = 'in';
    same(p.box.crmLogEntryBody(), { kind: 'message', direction: 'in', body: 'spoke to her' });
    p.box.LOG.kind = 'note';
    assert.strictEqual(p.box.crmLogEntryBody().direction, null);
  });

  await say('crmLogSaveFollowUp: only when asked for and both boxes are filled, then it adds the follow-up for 9 in the morning of the due day', async () => {
    const p = load('cap-crm-record-log.js');
    p.nodes.crm_log_fuwhat = { value: 'Call back' }; p.nodes.crm_log_fudue = { value: '2026-02-03' };
    await p.box.crmLogSaveFollowUp({ party_id: 'p1' });
    assert.strictEqual(p.log.api.length, 0, 'not asked for');
    p.box.LOG.fu = true;
    p.nodes.crm_log_fudue.value = '';
    await p.box.crmLogSaveFollowUp({ party_id: 'p1' });
    assert.strictEqual(p.log.api.length, 0, 'no due day');
    p.nodes.crm_log_fudue.value = '2026-02-03';
    await p.box.crmLogSaveFollowUp({ party_id: 'p1' });
    const call = p.log.api[0];
    same([call[0], call[1].body.party_id, call[1].body.what, call[1].body.source], ['crmFollowAdd', 'p1', 'Call back', 'interaction']);
    const due = new Date(call[1].body.due_at);
    same([due.getFullYear(), due.getMonth(), due.getDate(), due.getHours()], [2026, 1, 3, 9]);
  });

  await say('crmLogSave: needs words first; then the log is sent, the sheet closes, "Logged" is said and the list (and the open party) is read again; a refusal is shown on the sheet and the button works again', async () => {
    const reads = [];
    const p = load('cap-crm-record-log.js', { crmLoad: (f) => reads.push(['load', f]), crmRecordOpen: (r) => reads.push(['open', r.view]), cbRefusalSaid: (e, d) => 'REF:' + d });
    p.nodes.crm_log_msg = { textContent: '' }; p.nodes.crm_log_body = { value: ' ' };
    p.box.LOG.p = { party_id: 'p1' };
    await p.box.crmLogSave();
    assert.strictEqual(p.nodes.crm_log_msg.textContent, 'Say what happened.');
    assert.strictEqual(p.log.api.length, 0);
    assert.strictEqual(p.box.LOG.busy, false);
    p.nodes.crm_log_body.value = 'Agreed a price';
    p.box.CRM.route = { view: 'party' };
    p.box.LOG.busy = true;
    await p.box.crmLogSave();
    assert.strictEqual(p.log.api.length, 0, 'a save in progress is not repeated');
    p.box.LOG.busy = false;
    await p.box.crmLogSave();
    same(p.log.api[0], ['crmLog', { params: { id: 'p1' }, body: { kind: 'call', direction: 'out', body: 'Agreed a price' } }]);
    same([p.log.closed, p.log.toast, reads, p.box.LOG.busy], [1, ['Logged'], [['load', true], ['open', 'party']], false]);
    p.box.CRM.route = { view: 'list' };
    await p.box.crmLogSave();
    assert.strictEqual(reads.length, 3, 'the list view reads only the list');
    p.log.fail = { status: 503 };
    await p.box.crmLogSave();
    assert.strictEqual(p.nodes.crm_log_msg.textContent, 'REF:Calls and follow-ups start after an update. Nothing is lost.');
    p.log.fail = new Error('x');
    await p.box.crmLogSave();
    assert.strictEqual(p.nodes.crm_log_msg.textContent, "REF:Couldn't save that. Try again.");
    assert.strictEqual(p.box.LOG.busy, false);
  });

  await say('crmHalvesLine: the two halves of what a party owes, only for a party that is both customer and supplier with both figures known', async () => {
    const p = load('cap-crm-record-log.js', { bkMoney: (m, c) => c + ' ' + (m / 100).toFixed(2), crmMoneyWord: (m) => 'W' + m });
    p.box.CRM.currency = 'AUD';
    const dues = { side: 'both', owes_us_minor: 10000, we_owe_minor: 4000, net_minor: 6000, net_label: 'to receive' };
    assert.strictEqual(p.box.crmHalvesLine({ party_id: 'p<1', dues }), ' <span class="sub" data-testid="party-due-halves-p&lt;1">They owe you AUD 100.00 · You owe them AUD 40.00 · Net W6000 to receive</span>');
    has(p.box.crmHalvesLine({ party_id: 'p1', dues: Object.assign({}, dues, { net_label: undefined }) }), 'Net W6000 </span>');
    assert.strictEqual(p.box.crmHalvesLine(null), '');
    assert.strictEqual(p.box.crmHalvesLine({ party_id: 'p1' }), '');
    assert.strictEqual(p.box.crmHalvesLine({ party_id: 'p1', dues: Object.assign({}, dues, { side: 'one' }) }), '');
    assert.strictEqual(p.box.crmHalvesLine({ party_id: 'p1', dues: Object.assign({}, dues, { owes_us_minor: null }) }), '');
    assert.strictEqual(p.box.crmHalvesLine({ party_id: 'p1', dues: Object.assign({}, dues, { we_owe_minor: null }) }), '');
  });

  await say('CBPartyId.of: the one id of a supplier or customer reply, the entity before the identity, a bare reply too, nothing when there is none', async () => {
    const id = load('party-id.js').box.CBPartyId.of;
    assert.strictEqual(id({ supplier: { supplier_entity_id: 's1' } }), 's1');
    assert.strictEqual(id({ customer: { customer_identity_id: 'c1' } }), 'c1');
    assert.strictEqual(id({ customer: { customer_entity_id: 'c2' } }), 'c2');
    assert.strictEqual(id({ supplier: { identity_id: 'i1' } }), 'i1');
    assert.strictEqual(id({ supplier: { id: 'x1' }, customer: { id: 'x2' } }), 'x1');
    assert.strictEqual(id({ id: 'z' }), 'z');
    assert.strictEqual(id({ supplier_entity_id: 'a', id: 'b' }), 'a');
    assert.strictEqual(id({ customer_identity_id: 'a', customer_entity_id: 'b' }), 'a');
    assert.strictEqual(id({ supplier_entity_id: 's', customer_identity_id: 'c' }), 's', 'the supplier entity is asked first');
    assert.strictEqual(id({}), null);
    assert.strictEqual(id(null), null);
  });

  await say('CBTbChange.read: a change on a credit account is turned round so a rise reads as a rise, each figure only when present; the side is blank for no change', async () => {
    const read = load('tb-change.js').box.CBTbChange.read;
    same(read({ dr_minor: 0, cr_minor: 500, change_minor: '200', change_bp: '50' }), { change_minor: '-200', change_bp: '-50', side: 'Cr' });
    same(read({ dr_minor: 500, cr_minor: 0, change_minor: '200', change_bp: '50' }), { change_minor: '200', change_bp: '50', side: 'Dr' });
    same(read({ dr_minor: 0, cr_minor: 0, prior_net_minor: -90, change_minor: '-30', change_bp: '-10' }), { change_minor: '30', change_bp: '10', side: 'Cr' });
    same(read({ dr_minor: 100, cr_minor: 100, prior_net_minor: 40, change_minor: '5', change_bp: '1' }), { change_minor: '5', change_bp: '1', side: 'Dr' });
    assert.strictEqual(read({ change_minor: '7' }).side, '', 'no balance, no side');
    assert.strictEqual(read({ cr_minor: 9, change_minor: null }).side, '');
    assert.strictEqual(read({ cr_minor: 9, change_minor: 0, change_bp: '' }).side, '');
    same(read({ cr_minor: 9, change_minor: '', change_bp: null }), { change_minor: '', change_bp: null, side: '' });
    same(read({ cr_minor: 9, change_minor: 'x', change_bp: '0' }), { change_minor: '0', change_bp: '0', side: 'Cr' });
  });

  await say('CBStatePick: the states of the profile table in code order, the shop\'s state from its profile, whether a code is offered, a code to its name and a name to its code', async () => {
    const names = { QLD: 'Queensland', NSW: 'New South Wales' };
    const p = load('state-pick.js', { CBProfileMap: { STATE_NAMES: names } }).box.CBStatePick;
    same(p.choices(), [{ value: 'NSW', label: 'NSW New South Wales' }, { value: 'QLD', label: 'QLD Queensland' }]);
    same(load('state-pick.js').box.CBStatePick.choices(), []);
    const calls = [];
    const profile = (reply) => p.shopCode(async (k) => { calls.push(k); return reply; });
    assert.strictEqual(await profile({ invoice_party: { state_code: 'QLD' } }), 'QLD');
    assert.strictEqual(await profile({ invoice_party: {} }), '');
    assert.strictEqual(await profile(null), '');
    same(calls, ['profileGet', 'profileGet', 'profileGet']);
    const list = p.choices();
    same([p.listed(list, 'NSW'), p.listed(list, 'ZZ'), p.listed(null, 'NSW')], [true, false, false]);
    same(['NSW', 'New South Wales', 'ZZ', ''].map((v) => p.nameOf(v)), ['New South Wales', 'New South Wales', '', '']);
    same(['NSW', 'Queensland', 'Nowhere', ''].map((v) => p.codeOf(v)), ['NSW', 'QLD', '', '']);
    const bare = load('state-pick.js').box.CBStatePick;
    same([bare.nameOf('NSW'), bare.codeOf('NSW')], ['', '']);
  });

  process.exitCode = failed ? 1 : 0;
  console.log(failed ? failed + ' FAILED' : 'all ok');
})();
