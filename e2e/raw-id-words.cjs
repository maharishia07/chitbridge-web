// @type: unit
/* raw-id-words.cjs — A RAW ID IS NEVER SHOWN WHERE A NAME BELONGS (R123 Pay sheet bill, R109 timeline "by"; UX-118)
 *
 * cbIsRawId (cb-words.js, the one test) and bkBillNo (cap-books.js, the bill's number or "Bill of <date>") are taken from the
 * real sources with the page's formatters stubbed. The two painters that used to print `e.by` / `against_ref` straight are checked
 * by source: they must go through these two. No browser, no server.
 * Run: node e2e/raw-id-words.cjs        (exit 1 on any failure)
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
const shell = read('cb-words.js'), books = read('cap-books.js'), crm = read('cap-crm-record.js') + read('cap-crm-timeline.js'), bank = read('cap-bank.js') + read('cap-bank-rows.js');
let bad = 0;
const say = (label, ok, detail) => { console.log('  ' + String(label).padEnd(84) + '· ' + (detail || '') + '  ' + (ok ? 'OK' : (bad++, 'FAILED'))); };

/** the source of `function name(…){…}` in `src` — braces counted */
function fnSource(src, name) {
  const at = src.indexOf('function ' + name + '(');
  if (at < 0) return null;
  let i = src.indexOf('{', at), depth = 0;
  for (; i < src.length; i++) { const ch = src[i]; if (ch === '{') depth++; else if (ch === '}') { depth--; if (!depth) return src.slice(at, i + 1); } }
  return null;
}
const ctx = { tx: (s) => s, txf: (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k]), bkDate: (d) => 'D(' + d + ')' };
vm.createContext(ctx);
vm.runInContext((shell.match(/^var CB_RAW_ID_SHAPES = .*;$/m) || ['var CB_RAW_ID_SHAPES = [];'])[0] + '\n', ctx); /* the id shapes cbIsRawId reads: one list in cb-words.js, taken from the same source */
for (const [src, name] of [[shell, 'cbIsRawId'], [books, 'bkIsClientKey'], [books, 'bkBillNo']]) {
  const s = fnSource(src, name);
  if (!s) { say(name + '() exists', false, 'not found'); continue; }
  vm.runInContext(s + '\nthis.' + name + ' = ' + name + ';', ctx);
}
const UUID = '778d9977-c082-4ccb-a5b6-3a3e1a8f12ee';
if (ctx.cbIsRawId && ctx.bkBillNo) {
  say('a uuid is a raw id', ctx.cbIsRawId(UUID) === true);
  say('"pay:<hex>" is a raw id', ctx.cbIsRawId('pay:0d102689-aaaa-bbbb-cccc') === true);
  say('a bill number and a person are not', !ctx.cbIsRawId('SG-1022') && !ctx.cbIsRawId('Kaveri (owner)') && !ctx.cbIsRawId(''));
  say('R123: a bill with a number shows the number', ctx.bkBillNo('SG-1022', UUID, '2026-10-12') === 'SG-1022');
  say('R123: no number, a uuid ref, a date → "Bill of D(2026-10-12)", never the id', ctx.bkBillNo('', UUID, '2026-10-12') === 'Bill of D(2026-10-12)');
  say('R123: no number, a uuid ref, no date → "Bill"', ctx.bkBillNo(null, UUID, null) === 'Bill');
  say('R123: no number, a readable ref → the ref', ctx.bkBillNo('', 'b1', '2026-10-12') === 'b1');
}
say('Pay sheet BILL column goes through bkBillNo', /esc\(bkBillNo\(item\.bill_no, item\.against_ref/.test(books));
say('Bank rec "Bills" goes through bkBillNo', /bkBillNo\(entry\.bill_no, entry\.ref_chit_id/.test(bank));
const whoSource = fnSource(crm, 'crmWho');
if (whoSource && ctx.cbIsRawId) {
  vm.runInContext(whoSource + '\nthis.crmWho = crmWho;', ctx);
  say('R109: a shop uuid as "by" says nothing; a name stays; empty stays empty', ctx.crmWho(UUID) === '' && ctx.crmWho('Kaveri (owner)') === 'Kaveri (owner)' && ctx.crmWho(null) === '');
} else say('crmWho() exists', false, 'not found');
say('CRM timeline: change row, stage move and history-of-changes "by" go through crmWho', (crm.match(/crmWho\((e|x)\.by\)/g) || []).length >= 3);
say('crmIsRawId is gone (one test, not two)', !/function crmIsRawId/.test(crm) && !/crmIsRawId\(/.test(crm));
/* FIN-173 / INV-new-1 / CRM-new-1 / DR-2 (circle walk 13 Dec): the same helpers on the other doors */
const EV = 'ev:sale_invoice:web-mxlw15t8-608b1e8c6700c942';
if (ctx.cbIsRawId && ctx.bkBillNo) {
  say('FIN-173: a books event id (ev:sale_invoice:web-...) is a raw id', ctx.cbIsRawId(EV) === true);
  say('FIN-173: no number + an ev: ref -> "Bill of D(...)", never the ev: id', ctx.bkBillNo('', EV, '2026-12-13') === 'Bill of D(2026-12-13)');
}
/* FW7-03 (Fable walk 7, 23 Dec): the Receive screen listed an invoice as its page-made client key "web-mxzybwly-ef62..."; no number + that key -> "Invoice of D(...)" on the sale side, "Bill of D(...)" on the bill side, never the key */
const WEBKEY = 'web-mxzybwly-ef62c0de11aa22bb';
if (ctx.cbIsRawId && ctx.bkBillNo) {
  say('FW7-03: the page\'s own client key (web-<base36>-<hex>) is a client key; a number is not', ctx.bkIsClientKey(WEBKEY) === true && !ctx.bkIsClientKey('web-shop-1') && !ctx.bkIsClientKey('INV-0042'));
  say('FW7-03: Receive, no number + a client key -> "Invoice of D(...)"', ctx.bkBillNo('', WEBKEY, '2026-12-22', true) === 'Invoice of D(2026-12-22)');
  say('FW7-03: Pay, no number + a client key -> "Bill of D(...)"; the number wins when there is one', ctx.bkBillNo('', WEBKEY, '2026-12-22') === 'Bill of D(2026-12-22)' && ctx.bkBillNo('INV-0042', WEBKEY, '2026-12-22', true) === 'INV-0042');
}
say('FW7-03: no shown label is a raw machine key: the pay sheet rows, the held-bills marks and the advice rows all pass the side to bkBillNo', (books.match(/bkBillNo\([^)]*docWordOfSide\(PAY_FORM\.kind\) === 'Invoice'\)/g) || []).length >= 3);
/* FW7-03 render level: the Receive sheet's own row (payBillRowHtml), given the EXACT key the walker saw in the INVOICE column, in the number field and in the ref field */
{
  const rowSrc = fnSource(books, 'payBillRowHtml');
  if (rowSrc) {
    const KEY = 'web-my028929-aaf16854931bea9d';
    const rctx = { esc: (x) => String(x), tx: (x) => x, txf: (x, v) => String(x).replace(/\{(\w+)\}/g, (_, k) => v[k]), bkDate: (d) => 'D(' + d + ')', bkMoney: (m) => String(m), bkBillFlags: () => '', bkMoneyInput: () => '<input>', docWordOfSide: () => 'Invoice', PAY_FORM: { kind: 'customer' }, bkIsClientKey: ctx.bkIsClientKey, cbIsRawId: ctx.cbIsRawId, bkBillNo: ctx.bkBillNo };
    vm.createContext(rctx);
    vm.runInContext(rowSrc + '\nthis.payBillRowHtml = payBillRowHtml;', rctx);
    const asNo = rctx.payBillRowHtml({ bill_no: KEY, against_ref: 'ev:sale_invoice:' + KEY, due_date: '2026-12-23', open_minor: 44000, apply_minor: 44000 }, 0);
    const asRef = rctx.payBillRowHtml({ bill_no: null, against_ref: KEY, due_date: '2026-12-23', open_minor: 44000, apply_minor: 44000 }, 0);
    const real = rctx.payBillRowHtml({ bill_no: 'INV-0042', against_ref: KEY, due_date: '2026-12-23', open_minor: 44000, apply_minor: 44000 }, 0);
    say('FW7-03: the Receive row never shows the client key (key in the number field)', !/web-my028929/.test(asNo) && /Invoice of D\(2026-12-23\)/.test(asNo));
    say('FW7-03: the Receive row never shows the client key (key in the ref field)', !/web-my028929/.test(asRef) && /Invoice of D\(2026-12-23\)/.test(asRef));
    say('FW7-03: a real number still shows', /INV-0042/.test(real));
  } else say('payBillRowHtml() exists', false, 'not found');
}
const remindSource = fnSource(books, 'bkRemindOpen') || '', targetSource = fnSource(books, 'bkRemindTarget') || '';
say('INV-new-1: the Remind heading carries the bill number through bkBillNo, the draft through bkRemindWords', (remindSource.match(/bkBillNo\(target\.bill\.bill_no, target\.bill\.against_ref/g) || []).length === 1 && /bkRemindWords\(name, target\.bill/.test(remindSource) && !/bill_no \|\| ''/.test(remindSource));
const wordsSource = fnSource(books, 'bkRemindWords');
if (wordsSource && ctx.cbIsRawId) {
  ctx.bkMoney = (n) => 'AED ' + n; ctx.shopDay = (day) => 'D(' + day + ')'; vm.runInContext(wordsSource + '\nthis.bkRemindWords = bkRemindWords;', ctx);
  const withNo = ctx.bkRemindWords('Harbour Cafe', { bill_no: 'INV-0042', against_ref: EV, due_date: '2026-12-13', due_minor: 100000 }, 'AED', false);
  const noNo = ctx.bkRemindWords('Harbour Cafe', { bill_no: '', against_ref: EV, due_date: '2026-12-13', due_minor: 100000 }, 'AED', false);
  say('INV-new-1: with a number the draft says "bill INV-0042 for"', /a reminder: bill INV-0042 for AED 100000 is due on D\(2026-12-13\)/.test(withNo), withNo);
  say('INV-new-1: without one it says "your bill of D(...) for", never "bill Bill of"', /a reminder: your bill of D\(2026-12-13\) for AED/.test(noNo) && !/bill Bill/.test(noNo) && !/ev:/.test(noNo), noNo);
} else say('bkRemindWords() exists', false, 'not found');
say('INV-new-1: a books bill (ev:) is never read as a chit and gets no thread to fail', /isChit = cbIsChitId\(bill\.against_ref\)/.test(targetSource) && /if \(!target\.chit_id\) return bkRemindPlainFile\(\)/.test(remindSource));
/* a typed or moved-in bill (its own number for a reference) is not a chit: no thread, its own window (cap-books-remind.js) with the words, WhatsApp and Call. The page's own functions are run */
const remindFile = read('cap-books-remind.js');
const chitSource = fnSource(shell, 'cbIsChitId');
const plainSources = ['bkRemindDigits', 'bkRemindWhatsApp', 'bkRemindCall', 'bkRemindDue', 'bkRemindForLine', 'bkRemindCopyButton', 'bkRemindBody'].map((name) => fnSource(remindFile, name));
if (chitSource && plainSources.every(Boolean) && remindSource && wordsSource) {
  let shown = '', mounted = [];
  const rctx = { tx: (s) => s, txf: ctx.txf, esc: (s) => String(s), bkDate: ctx.bkDate, shopDay: (day) => 'D(' + day + ')',bkMoney: (n) => 'AUD ' + n, bkToday: () => '2026-12-26', bkBillNo: ctx.bkBillNo, cbIsRawId: ctx.cbIsRawId, encodeURIComponent,
    bkDialogMount: () => '', bkMountAttribute: () => '', ui: { dialog: (o) => { shown = o.body; } }, CBThread: { mount: (id, o) => mounted.push(o.chit_id) },
    bkRemindPlainFile: () => ({ then: (loaded) => loaded() }), show: (html) => { shown = html; } };
  vm.createContext(rctx);
  vm.runInContext([chitSource, wordsSource, remindSource].concat(plainSources).join('\n') + '\nfunction bkRemindPlain(target, words) { show(bkRemindBody(target, words)); }\nthis.open = bkRemindOpen; this.isChit = cbIsChitId;', rctx);
  say('a chit id is one; a bill number, a books event and nothing are not', rctx.isChit(UUID) && !rctx.isChit('SC-1083') && !rctx.isChit(EV) && !rctx.isChit(''));
  const bill = { bill_no: 'SC-1083', against_ref: 'SC-1083', due_date: '2026-12-01', due_minor: 125000 };
  rctx.open({ chit_id: '', bill: bill, currency: 'AUD', party: 'Harbour Cafe', reach: true, phone: '0491 570 006' });
  say('a typed bill: no thread is mounted, a promise can be noted, Call is offered with the number', mounted.length === 0 && /remind_nothread/.test(shown) && /Note a promise to pay/.test(shown) && !/message thread/.test(shown) && /Nothing can be sent from here for this bill\./.test(shown) && /data-testid="remind_copy"/.test(shown) &&/data-testid="remind_call"[^>]*>Call 0491 570 006/.test(shown) && !/sees this/.test(shown), shown);
  say('a number without + and the country code gives no WhatsApp, says why and leads to the record', /data-testid="remind_whatsapp" disabled/.test(shown) && /needs the number with \+/.test(shown) && /data-testid="remind_fix"/.test(shown), shown);
  rctx.open({ chit_id: '', bill: bill, currency: 'AUD', party: 'Harbour Cafe', reach: true, phone: '+61 491 570 006' });
  say('a number with + and the country code offers WhatsApp and names the number first', /data-testid="remind_whatsapp" onclick[^>]*>WhatsApp \+61 491 570 006/.test(shown), shown);
  rctx.open({ chit_id: '', bill: bill, currency: 'AUD', party: 'Harbour Cafe', reach: false, phone: '' });
  say('a typed bill with no number offers no Call', !/remind_call/.test(shown), shown);
  rctx.open({ chit_id: UUID, bill: bill, currency: 'AUD', party: 'Harbour Cafe', reach: true, phone: '0491 570 006' });
  say('a bill sent on the network keeps its thread, unchanged', mounted.join() === UUID && /id="remind_thread"/.test(shown) && !/remind_call/.test(shown), shown);
} else say('cbIsChitId() and the functions of the reminder window exist', false, 'not found');
/* a bill's title reads its number through bkMarkedNo (a doubled bill's mark, else bill_no, else ref) and then hides a raw id: the owner's standing yes of 28 Dec 2026 for a form changed on purpose */
const titleParts = ['bkMarkedNo', 'bkDoubledWords', 'bkBillTitle'].map((name) => fnSource(books, name) || '');
if (titleParts.every(Boolean) && ctx.cbIsRawId) {
  vm.runInContext(titleParts.join('\n') + '\nthis.bkBillTitle = bkBillTitle;', ctx);
  say('FIN-173: a bill whose only number is a raw id shows none of it', ctx.bkBillTitle({ ref: UUID, date: '2026-12-01' }) === 'D(2026-12-01)' && ctx.bkBillTitle({ ref: EV }) === '', ctx.bkBillTitle({ ref: UUID, date: '2026-12-01' }));
} else say('bkBillTitle() and the number it reads exist', false, 'not found');
say('FIN-173: the bill part, the title and the paid list hide a raw id', /s\.ref && !cbIsRawId\(s\.ref\)/.test(books) && /return \(row\.duplicate && row\.duplicate\.label\) \|\| row\.bill_no \|\| row\.ref;/.test(books) && /number && !cbIsRawId\(number\)/.test(books) &&/bkBillNo\(item\.bill_no, item\.against_ref, item\.date \|\| item\.due_date(, docWordOfSide\(PAY_FORM\.kind\) === 'Invoice')?\);\s*\}\),/.test(books));
const crmMain = read('cap-crm.js'), pickSource = fnSource(crmMain, 'crmFuPicker') || '', candSource = fnSource(crmMain, 'crmFuCandidates');
say('CRM-new-1: the follow-up picker searches the Parties list AND the leads (crmFuCandidates)', /crmFuCandidates\(\)/.test(pickSource) && !/CRM\.rows\s*\.filter/.test(pickSource) && !!candSource);
if (candSource) {
  const crmCtx = { CRM: { rows: [{ party_id: 'p1', display_name: 'Harbour Cafe' }] }, LEADS: { rows: [{ party_id: 'l1', display_name: 'Lead Anbu' }, { party_id: 'p1', display_name: 'Harbour Cafe' }] } };
  vm.createContext(crmCtx); vm.runInContext(candSource + '\nthis.out = crmFuCandidates();', crmCtx);
  say('CRM-new-1: a lead is a candidate, a party on both lists once', crmCtx.out.length === 2 && crmCtx.out.some((x) => x.party_id === 'l1'));
}
say('CRM-new-1: the picker loads the one leads read (crmLeadsEnsure), no second list', /crmLeadsEnsure\(\)/.test(crmMain));
for (const f of ['bank-demo.js', 'bank-preview-ui-parts.js'])
  say('DR-2: ' + f + ' reads the shop day (CBShopTime.today), the UTC cut only as a marked fallback', /CBShopTime\.today\(\)/.test(read(f)) && !/new Date\(\)\.toISOString\(\)\.slice\(0, 10\)(?![^\n]*utc-ok)/.test(read(f)));
process.exit(bad ? 1 : 0);
