/* cap-worklist-card-html-load-1222.test.cjs — T1: the Work list's LINE CARD markup (wlLineHTML and its section parts in cap-worklist.js), LOADED and CALLED (22 Dec 2026, cov-07-1222)
 * OWNS      public/app/cap-worklist.js: wlLineHTML (the header, the figure bar, History, Add a delivery, Add a cost, Who and when, the two threads, the asked-as note, the footer),
 *           wlSecHead, wlSec, wlThreadSec, wlParties, wlMoney, wlDateLabel, wlBtn, wlFieldRow, wlMatPickHTML; run with the register words and the register section (raida-words.js,
 *           cap-worklist-raida.js) in ONE vm under REAL absolute file names (the run recorder credits a vm-loaded script only under an absolute path); every answer worked by hand.
 * CALLED BY the web CI run (node tests/cap-worklist-card-html-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network. The card's actions (open, save, close) are the sibling file cap-worklist-line-load-1222.test.cjs. Not done here (inline in a .html): nothing.
 * CARD      05-orders-and-workflow/worklist
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 900));
const lacks = (html, part) => assert.ok(!String(html).includes(part), 'unexpected «' + part + '»');

function page(extra) {
  const box = Object.assign({
    console, esc, escJs: (s) => String(s), tx: (s) => s, txf: (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k]),
    txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n), EP: {}, moneyCode: () => 'INR', fmtMoney: (v, c) => c + ' ' + v,
    CBLocale: { date: () => 'Mon 5 Jan' }, document: { getElementById: () => null, querySelector: () => null },
  }, extra || {});
  box.window = box; box.globalThis = box;
  /* the register words live in raida-words.js once that module is on develop; until then the page's own two tables stand in */
  const words = fs.existsSync(path.join(APP, 'raida-words.js'));
  if (!words) { box.RAIDA_KINDS = { risk: { icon: '⚠', label: 'Risk', hint: 'may happen' } }; box.RAIDA_ENDINGS = { resolved: { label: 'Resolved', hint: 'It is sorted' } }; }
  vm.createContext(box);
  for (const f of (words ? ['raida-words.js'] : []).concat(['cap-worklist.js', 'cap-worklist-raida.js'])) {
    const full = path.join(APP, f);
    vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  }
  return box;
}
const ROW = { line_id: 'l1', chit_id: 'c1', subject: 'ORD-7', particulars: 'Brake shoes', quantity: 10, delivered: 4, left: 6, unit: 'pcs', state: 'open', who: 'Asha', actor_id: 'a1', due_date: '2026-01-05' };
const card = (row, det, tab, more, loading) => {
  const box = page();
  Object.assign(box.WLL, { row, det: det || {}, tab: tab || null }, more || {});
  return box.wlLineHTML(loading);
};
const order = (html, keys) => keys.map((k) => html.indexOf('data-testid="wl-sec-' + k + '"'));

(async () => {
  await say('the card of an open line: its title and order, the figure left, delivered of ordered, the seven sections in order with their hints, and the footer', async () => {
    const html = card(ROW);
    has(html, '<div class="mhd"><div class="t">Brake shoes</div><div class="s">ORD-7</div></div><div class="mbody">');
    has(html, 'color:var(--warn-2)">6</span><span style="font-size:var(--fs-2);font-weight:700;color:var(--grey);margin-inline-start:4px">pcs left</span>');
    has(html, '4 delivered of 10 pcs</div>');
    const at = order(html, ['hist', 'del', 'cost', 'raida', 'who', 'msg', 'ext']);
    assert.ok(at.every((n, i) => n > 0 && (i === 0 || n > at[i - 1])), 'sections in order: ' + at);
    has(html, 'data-testid="wl-sec-hist"');
    has(html, '>none yet</span>');
    has(html, '>6 pcs left</span>');
    has(html, '>part, labour, charge</span>');
    has(html, '>Asha · Mon 5 Jan</span>');
    has(html, '>team only</span>');
    has(html, '>they see this</span>');
    has(html, 'data-testid="wl-open-order" onclick="wlOpen(&quot;c1&quot;)">Open the order</button></div>');
    has(html, 'onclick="wlCardClose()">Close</button>');
    lacks(html, 'wl_qty');
  });

  await say('a done line, an over-delivered line and a line with no figures: the big figure, its colour and word, and the Who hint', async () => {
    const done = card(Object.assign({}, ROW, { state: 'done', left: 0, delivered: 10 }));
    has(done, '<div class="t">Brake shoes <span style="font-size:var(--fs-2);color:var(--ok-2)">✓ done</span></div>');
    has(done, 'color:var(--ok-2)">0</span>');
    has(done, '>✓ done</span></div>');
    const over = card(Object.assign({}, ROW, { quantity: 5, delivered: 8.5, left: -3.5 }));
    has(over, 'color:var(--disp)">3.5</span>');
    has(over, 'pcs over</span>');
    has(over, '>3.5 pcs over</span>');
    has(over, '8.5 delivered of 5 pcs');
    const bare = card({ line_id: 'l2', chit_id: 'c2', quantity: null });
    has(bare, '<div class="t">Line</div><div class="s">chit</div>');
    has(bare, 'color:var(--warn-2)">—</span>');
    has(bare, '0 delivered of — </div>');
    has(bare, '>unassigned</span>');
    const unassigned = card(Object.assign({}, ROW, { who: 'Unassigned', due_date: '' }));
    has(unassigned, '>unassigned</span>');
    const charged = card(ROW, { line_delivery: { l1: { charged: 450 } } });
    has(charged, 'INR 450 <span style="font-weight:400;color:var(--grey)">charged</span>');
  });

  await say('History: checking, could not read, nothing yet, and the entries (deliveries with sign and reference, costs with money) once the section is open', async () => {
    const entries = { line_delivery: { l1: { events: [{ quantity: 3, unit: 'pcs', reference: 'DN-1', at: '2026-01-03T10:00', by_actor: 'Asha' }, { quantity: -2, unit: 'pcs', note: 'returned', at: '2026-01-04', by: 'Bob' }], added: [{ amount: 250, particulars: 'Labour', quantity: 1, unit: 'hr', at: '2026-01-05T08:00' }] } } };
    has(card(ROW, entries), '>3 entries</span>');
    has(card(ROW, { line_delivery: { l1: { events: [{ quantity: 1 }] } } }), '>1 entry</span>');
    has(card(ROW, {}, 'hist', {}, true), '<span class="spin"></span> checking for earlier entries…');
    has(card(ROW, {}, null, {}, true), '>checking…</span>');
    const broken = card(ROW, {}, 'hist', { failed: true });
    has(broken, 'Could not read the history just now — this does NOT mean there is none.');
    has(broken, 'color:var(--disp)">could not read</span>');
    has(card(ROW, {}, 'hist'), 'Checked — nothing has been recorded against this line yet.');
    const open = card(ROW, entries, 'hist');
    has(open, 'color:var(--ink)">+3 pcs</span><span style="color:var(--grey);font-size:var(--fs-2);flex:1">DN-1</span><span style="color:var(--grey);font-size:var(--fs-1)">2026-01-03 · Asha</span>');
    has(open, 'color:var(--disp)">-2 pcs</span><span style="color:var(--grey);font-size:var(--fs-2);flex:1">returned</span><span style="color:var(--grey);font-size:var(--fs-1)">2026-01-04 · Bob</span>');
    has(open, 'INR 250</span><span style="flex:1">Labour <span style="color:var(--grey)">· 1 hr</span></span><span style="color:var(--grey);font-size:var(--fs-1)">2026-01-05</span>');
    has(open, '▾');
  });

  await say('Add a delivery: the quantity box holds what is left (or minus what is over), the unit, the docket box and the Record button', async () => {
    const html = card(ROW, {}, 'del');
    has(html, 'id="wl_qty" data-testid="wl-qty" type="number" step="any" inputmode="decimal" value="6"');
    has(html, 'font-weight:700">pcs</span>');
    has(html, 'id="wl_ref" placeholder="docket number, or a note"');
    has(html, 'data-testid="wl-record" onclick="wlActSave(&quot;done&quot;)"');
    has(html, 'Pre-filled with what is left. A negative figure corrects an earlier delivery; nothing is deleted.');
    const over = card(Object.assign({}, ROW, { quantity: 5, delivered: 8, left: -3 }), {}, 'del');
    has(over, 'value="-3"');
    has(over, 'Already 3 pcs over — the negative figure above returns it.');
    has(card(Object.assign({}, ROW, { left: null }), {}, 'del'), 'value=""');
  });

  await say('Add a cost: the catalogue button, the what, how many, unit and amount boxes, the lines already on it and their total', async () => {
    const added = [{ particulars: 'Brake shoe', amount: 100, quantity: 2, unit: 'pcs', by_actor: 'Asha' }, { particulars: 'Labour', amount: 200 }];
    const det = { line_delivery: { l1: { added } } };
    const html = card(ROW, det, 'cost');
    has(html, '>2 added</span>');
    has(html, 'data-testid="wl-open-catalogue" onclick="wlMatOpen()"');
    has(html, '🛒 Take materials from the catalogue</button>');
    has(html, 'id="wl_what" data-testid="wl-what" placeholder="What was it for — brake shoe, labour, call-out"');
    has(html, 'id="wl_cqty" type="number"');
    has(html, 'id="wl_amt" data-testid="wl-amt" type="number" step="any" inputmode="decimal" placeholder="cost in INR"');
    has(html, 'data-testid="wl-addcost" onclick="wlActSave(&quot;cost&quot;)"');
    has(html, 'Already on this line — 2');
    has(html, 'Brake shoe <span style="color:var(--grey)">· 2 pcs</span> <span style="color:var(--grey);font-size:var(--fs-1)">· Asha</span>');
    has(html, '<b>this line, so far</b><b style="font-variant-numeric:tabular-nums">INR 300</b>');
    lacks(card(ROW, {}, 'cost'), 'Already on this line');
    const box = page({ STORE: { catalogue: [{}, {}] } });
    has(box.wlMatPickHTML(), '<span style="color:var(--grey);font-size:var(--fs-1)"> · 2 items</span>');
    lacks(page().wlMatPickHTML(), ' · ');
  });

  await say('Who and when: the people to pick from with the current one chosen (and added when the list lacks them), the due day, Save, and Mark done or Reopen', async () => {
    const actors = [{ actor_id: 'a1', display_name: 'Asha' }, { identity_id: 'a2', name: 'Bob <b>' }];
    const html = card(ROW, {}, 'who', { actors });
    has(html, '<select data-cbsid="RAL002-S01" id="wl_who" data-testid="wl-who-sel" aria-label="Assigned to"');
    has(html, '<option value="">Unassigned</option><option value="a1" selected>Asha</option><option value="a2">Bob &lt;b&gt;</option></select>');
    has(html, 'id="wl_due" data-testid="wl-due-inp" type="date" aria-label="Due date" value="2026-01-05"');
    has(html, 'data-testid="wl-line-save" onclick="wlLineSave()"');
    has(html, 'onclick="wlSetState(&quot;done&quot;)"');
    has(html, '✓ Mark this subtask done</button>');
    const extra = card(Object.assign({}, ROW, { actor_id: 'zz', who: 'Zed' }), {}, 'who', { actors });
    has(extra, '<option value="">Unassigned</option><option value="zz" selected>Zed</option><option value="a1">Asha</option>');
    const done = card(Object.assign({}, ROW, { state: 'done' }), {}, 'who', { actors: null });
    has(done, 'onclick="wlSetState(&quot;open&quot;)"');
    has(done, '↩ Reopen this subtask</button>');
    has(done, '<option value="">Unassigned</option><option value="a1" selected>Asha</option></select>');
  });

  await say('the register and thread sections: a hint when closed, the unit\'s slot when open (channel, party and ids as data, escaped)', async () => {
    const closed = card(ROW);
    has(closed, 'data-testid="wl-sec-raida"');
    lacks(closed, 'wl-msg-thread');
    has(card(ROW, {}, 'raida'), '<span class="spin"></span> reading…');
    has(card(ROW, {}, null, { raidaOff: true }), '>The register is off for your shop.</span>');
    const msg = card(Object.assign({}, ROW, { party_name: 'Bob "B"' }), {}, 'msg');
    has(msg, 'data-testid="wl-msg-thread"></div>');
    has(msg, '&quot;channel&quot;:&quot;internal&quot;,&quot;party&quot;:&quot;Bob \\&quot;B\\&quot;&quot;');
    has(msg, '&quot;ids&quot;:{&quot;text&quot;:&quot;wl-msg-box&quot;,&quot;send&quot;:&quot;wl-msg-add&quot;}');
    const ext = card(Object.assign({}, ROW, { other: 'Cara' }), {}, 'ext');
    has(ext, '&quot;channel&quot;:&quot;external&quot;,&quot;party&quot;:&quot;Cara&quot;');
    has(ext, 'data-testid="wl-ext-thread"></div>');
    const box = page();
    box.WLL.row = null;
    has(box.wlThreadSec('msg', 'Notes', null, false, { hint: 'h' }), 'data-testid="wl-sec-msg"');
    box.WLL.tab = 'msg';
    has(box.wlThreadSec('msg', 'Notes', null, false, { hint: 'h' }), '&quot;channel&quot;:&quot;internal&quot;,&quot;party&quot;:&quot;&quot;');
  });

  await say('wlSec opens one section at a time and closes the one open; opening the register reads it once; wlSecHead shows the caret and tone', async () => {
    const box = page({ modal: () => {}, api: async () => ({}) });
    box.wlPaintCard = (loading) => { box.painted = (box.painted || []).concat([loading]); };
    box.wlRaidaLoad = () => { box.reads = (box.reads || 0) + 1; };
    box.WLL.loading = true;
    box.wlSec('hist');
    assert.strictEqual(box.WLL.tab, 'hist');
    box.wlSec('hist');
    assert.strictEqual(box.WLL.tab, null);
    box.wlSec('raida');
    assert.strictEqual(box.reads, 1);
    box.WLL.raida = { entries: [] };
    box.wlSec('del');
    box.wlSec('raida');
    assert.strictEqual(box.reads, 1, 'a register already read is not read again');
    same(box.painted, [true, true, true, true, true]);
    has(box.wlSecHead('x', 'Name', 'hint', 'var(--disp)'), 'data-testid="wl-sec-x" onclick="wlSec(&quot;x&quot;)"');
    has(box.wlSecHead('x', 'Name', 'hint', 'var(--disp)'), '<span class=arw>▸</span>');
    has(box.wlSecHead('x', 'Name', 'hint', 'var(--disp)'), 'color:var(--disp)">hint</span>');
    box.WLL.tab = 'x';
    has(box.wlSecHead('x', 'Name'), '▾');
    has(box.wlSecHead('x', 'Name'), 'color:var(--grey)"></span>');
  });

  await say('the asked-as note keeps what the customer wrote; the parties line names the roles, marks you, and warns when there is no other party', async () => {
    const asked = card(Object.assign({}, ROW, { raw_phrase: 'two bags', asked_as: 'Rice 5kg', comment: 'by noon', needs_human: true }));
    has(asked, '<div style="font-style:italic;color:var(--warn-3)">“two bags”</div>');
    has(asked, 'asked as <b>Rice 5kg</b>');
    has(asked, '<div style="color:var(--blue-2)">by noon</div>');
    has(asked, '⚠️ flagged for a person to check');
    lacks(card(ROW), 'asked as');
    const det = { header: { all_recipients: [{ role: 'to', display_name: 'Bob', user_id: 'bob@x.test' }, { role: 'to', display_name: 'Bob', user_id: 'bob@x.test' }, { role: 'from', display_name: 'Asha', bridge_id: 'BR-1' }, { role: 'cc' }] } };
    const parties = card(ROW, det);
    has(parties, '>to</span> <b>Bob</b> <span style="color:var(--grey);font-family:ui-monospace,monospace;font-size:var(--fs-1)">bob@x.test</span>');
    assert.strictEqual(parties.split('<b>Bob</b>').length, 2, 'the same person and role once');
    has(parties, '>from</span> <b>Asha</b>');
    has(parties, '<b>—</b>');
    lacks(parties, 'no other party');
    const solo = page({ ccIsSelf: () => true, askedByLine: () => '' });
    solo.WLL.row = ROW; solo.WLL.det = { header: { all_recipients: [{ role: 'to', display_name: 'Me' }] } };
    has(solo.wlParties(solo.WLL.det), '(you)');
    has(solo.wlParties(solo.WLL.det), '⚠️ this chit has no other party — an external message would come back to you');
    const told = page({ ccIsSelf: () => true, askedByLine: () => '<i>via chat</i>' });
    has(told.wlParties({ header: { all_recipients: [{ role: 'to', display_name: 'Me' }], summary_json: { via: { x: 1 } } } }), '<div style="padding-top:2px"><i>via chat</i></div>');
    assert.strictEqual(told.wlParties(null), '');
  });

  await say('wlMoney, wlDateLabel, wlBtn and wlFieldRow: money in the shop\'s currency or nothing, a day as the date with its nearness, a button with its stamp, a wrapping row', async () => {
    const box = page();
    assert.strictEqual(box.wlMoney(''), '');
    assert.strictEqual(box.wlMoney(null), '');
    assert.strictEqual(box.wlMoney(0), 'INR 0');
    assert.strictEqual(page({ fmtMoney: undefined }).wlMoney(5), 'INR 5');
    assert.strictEqual(box.wlDateLabel(''), 'No date');
    const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    same([-2, 0, 1, 5, 20].map((n) => { const r = box.wlDateLabel(day(n)); return [r.rel, r.overdue, r.today]; }), [['Overdue', true, false], ['Today', false, true], ['Tomorrow', false, false], ['This week', false, false], ['Later', false, false]]);
    assert.strictEqual(box.wlDateLabel(day(1)).text, 'Mon 5 Jan');
    same(page({ CBLocale: { date: () => { throw new Error('x'); } } }).wlDateLabel('2026-01-05'), { text: '2026-01-05', rel: '', overdue: false, today: false });
    assert.strictEqual(box.wlBtn('Go', 't1', 'run()', false, ''), '<button class="btn" data-testid="t1" onclick="run()" style="width:auto;flex:0 0 auto;margin:0;padding:0 18px;white-space:nowrap">Go</button>');
    has(box.wlBtn('Go', 't1', 'run()', true, 'CMP007'), '<button data-cbsid="CMP007" data-cbmount="RAL002-U107" class="btn pri" data-testid="t1"');
    has(box.wlBtn('Go', 't1', 'run()', true, 'RAL002-B07'), '<button data-cbsid="RAL002-B07" class="btn pri"');
    assert.strictEqual(box.wlFieldRow('<a>', '<b>'), '<div style="display:flex;gap:8px;align-items:stretch;flex-wrap:wrap"><a><b></div>');
  });

  process.exitCode = failed ? 1 : 0;
  console.log(failed ? failed + ' FAILED' : 'all ok');
})();
