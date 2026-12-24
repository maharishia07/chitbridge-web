'use strict';
// @type: unit
/**
 * leave-no-figure-logic.test.cjs - the leave screens work nothing out (public/app/cap-leave.js, cap-leave-decide.js; PAY-SUITE S14, 23 Dec 2026).
 *   1 no arithmetic on a balance, and no seat is named: the figures and `may.decide` are the api's
 *   2 the Leave button is drawn only when flags.payroll_suite is 'on'; a missing flag, 'off' and a failed read draw nothing, and a failed read is asked again
 *   3 which view opens: 200 the queue; 403 LEAVE_SEAT the person's own; another 403, 409, 500 and no network are said and never lead to My leave
 *   4 every state has its word, an unknown one too; a refusal's text is escaped by the one painter
 * Undo test: subtract the pending minutes here, or fall through to My leave on any failure, and this goes red.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..', 'public', 'app');
const read = (name) => fs.readFileSync(path.join(APP, name), 'utf8');
const SOURCE = { own: read('cap-leave.js'), decide: read('cap-leave-decide.js') };
let fail = 0;
const check = (ok, what) => { console.log((ok ? '  ok ' : '  FAIL ') + what); if (!ok) fail++; };
const FIGURE = '(?:minutes|pending_minutes|after_pending|balance_minutes)';

for (const [name, source] of Object.entries(SOURCE)) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const sums = code.match(new RegExp('\\.' + FIGURE + '\\s*[-+*/%](?!\\s*[\'"])|[-+*/%]\\s*(?:type|request|answer)\\.' + FIGURE, 'g')) || [];
  check(!sums.length, name + ': no sum on a leave figure ' + sums.join(' | '));
  check(!/\* ?60|\/ ?60|% ?60/.test(code), name + ': minutes are turned into hours by CBShopTime only');
  check(!/isOwner|\.hat\b|access_level|identity_type/.test(code), name + ': no seat is worked out here');
}

/** a page with only what the leave files touch: `answers` maps "METHOD /path" to an answer or a failure */
function page(answers) {
  const nodes = {}, painted = [], calls = [];
  const known = (html) => { for (const found of html.matchAll(/id="([^"]+)"(?: data-turn="(\d+)")?/g)) { nodes[found[1]] = node(found[1]); nodes[found[1]].attrs['data-turn'] = found[2]; } };
  const node = (id) => { let inner = ''; return { id, isConnected: true, attrs: {}, get innerHTML() { return inner; }, set innerHTML(html) { inner = html; known(html); }, getAttribute(key) { return this.attrs[key]; }, insertAdjacentHTML(at, html) { painted.push({ at, html }); known(html); } }; };
  const sheet = (html) => { Object.keys(nodes).forEach((key) => { delete nodes[key]; }); painted.push({ sheet: html }); known(html); };
  const call = (method, target) => { const key = method + ' ' + target.split('?')[0]; calls.push(key); const answer = answers[key]; return answer instanceof Error || !answer ? Promise.reject(answer || Object.assign(new Error('not found'), { status: 404 })) : Promise.resolve(answer); };
  const window = { console, Promise, Object, String, Number, JSON, encodeURIComponent, document: { getElementById: (id) => nodes[id] || null, querySelectorAll: () => [], querySelector: () => null },
    esc: (text) => String(text == null ? '' : text).replace(/[&<>"]/g, (mark) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[mark]),
    CBShopTime: { lengthText: (minutes) => 'L' + minutes, day: (iso) => iso, today: () => '2026-12-23' },
    CBList: { every: (fetchPage, key) => fetchPage(1).then((answer) => answer[key]) },
    CBPayDetails: { refusalHtml: (failure) => '<p data-cb-error-code="' + failure.code + '">' + failure.message + '</p>' },
    CBEmployees: { inPlace: { E: { may: { add: { ok: true } } }, call, sheet, actRow: (id) => '<button id="' + id + '"></button>' } } };
  window.window = window;
  vm.createContext(window);
  vm.runInContext(SOURCE.own, window); vm.runInContext(SOURCE.decide, window);
  return { window, painted, calls, nodes, node };
}
const refused = (status, code, message) => Object.assign(new Error(message || 'words'), { status, code });
const POLICY = 'GET /api/entities/policy', QUEUE = 'GET /api/people/leave/requests', MINE = 'GET /api/people/leave', TYPES = 'GET /api/people/leave/types';
const settled = () => new Promise((resolve) => setTimeout(resolve, 5));
const lastSheet = (shown) => shown.painted.filter((one) => one.sheet).pop().sheet;

(async () => {
  for (const [what, answer, drawn] of [['on', { flags: { payroll_suite: 'on' } }, true], ['off', { flags: { payroll_suite: 'off' } }, false], ['missing', { flags: {} }, false], ['no flags', {}, false], ['failed', refused(500), false]]) {
    const shown = page({ [POLICY]: answer }), bar = shown.node('emp_bar');
    shown.window.CBLeave.bar(bar); await settled();
    check(!!(shown.nodes.emp_leave_slot && /emp_leave"/.test(shown.nodes.emp_leave_slot.innerHTML)) === drawn, 'the switch ' + what + ': the button is ' + (drawn ? 'drawn' : 'not drawn'));
    check(!shown.calls.includes(QUEUE), '   and no request is read on page load');
  }
  const twice = page({ [POLICY]: refused(500) });
  twice.window.CBLeave.bar(twice.node('a')); await settled(); delete twice.nodes.emp_leave_slot; twice.window.CBLeave.bar(twice.node('a')); await settled();
  check(twice.calls.length === 2, 'a failed switch read is asked again, not remembered');

  const own = { person_id: 'me', balances: [], requests: [], may: { decide: { ok: false, why: 'Only the owner can do that.' } } };
  const opens = async (queue) => { const shown = page({ [QUEUE]: queue, [MINE]: own, [TYPES]: { types: [] } }); await shown.window.CBLeave.openDoor(); await settled(); return shown; };
  check(/leave-queue-empty/.test(lastSheet(await opens({ requests: [], may: {} }))), '200: the queue');
  check(/leave_ask/.test(lastSheet(await opens(refused(403, 'LEAVE_SEAT')))), '403 LEAVE_SEAT: the person\'s own leave');
  for (const [what, failure] of [['another 403', refused(403, 'OTHER')], ['409 switched off', refused(409, 'PAYROLL_SUITE_OFF')], ['409 not ready', refused(409, 'LEAVE_UNAVAILABLE')], ['500', refused(500)], ['no network', new Error('Failed to fetch')]]) {
    const shown = await opens(failure);
    check(!shown.calls.includes(MINE) && /data-cb-error-code/.test(lastSheet(shown)), what + ': said, and never My leave');
    check(/leave_again/.test(lastSheet(shown)) === (failure.status !== 409), '   Try again is offered ' + (failure.status === 409 ? 'not' : 'yes'));
  }

  const parts = page({}).window.CBLeave.inPlace;
  const row = (state, more) => parts.requestHtml({ id: 'r', state, type_key: 'annual', from_day: 'd1', to_day: 'd2', minutes: 456, ...more }, [{ type_key: 'annual', label: 'Annual <b>' }]);
  for (const [state, word] of [['pending', 'Waiting for an answer'], ['approved', 'Approved'], ['withdrawn', 'Taken back'], ['cancelled', 'Called off'], ['taken', 'Taken'], ['somethingnew', 'Not known'], ['constructor', 'Not known']]) check(row(state).includes('>' + word + '<'), state + ' reads "' + word + '"');
  check(row('declined', { decision_note: '<i>Stocktake</i>' }).includes('Declined: &lt;i&gt;Stocktake'), 'declined carries its note, escaped');
  check(row('pending').includes('Annual &lt;b&gt;'), 'a type name is escaped');
  const line = parts.balancesHtml([{ type_key: 'annual', label: 'Annual', enabled: true, tracks_balance: true, minutes: 1053, pending_minutes: 456, after_pending: 597 }, { type_key: 'unpaid', label: 'Unpaid', enabled: true, tracks_balance: false }]);
  check(/L1053/.test(line) && /L597/.test(line) && !/L456/.test(line) && /Not counted/.test(line), 'the balance and what would be left are the api\'s two figures; a type with none says so');
  process.exit(fail ? 1 : 0);
})();
