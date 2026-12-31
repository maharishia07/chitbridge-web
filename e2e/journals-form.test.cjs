/* journals-form.test.cjs - the journal form on a kept draft, and the list's choosers:
 *   a choice no row carries is let go · a journal with a party or a rate on a line is not opened (it would be lost) · the reversing draft keeps what its line carries ·
 *   a draft somebody else saved is refused in the server's words and the typed lines stay.
 * Covers public/app/books-journal-choose.js, cap-journal-more.js, cap-entry-journal.js. Stand-in page, no browser, no server.
 * Run: node e2e/journals-form.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) { pass++; console.log('  ok  ' + what); } else { fail++; console.log('  XX  ' + what); } };
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const settle = () => new Promise((done) => setTimeout(done, 0));

function choosers() {
  const root = { esc: (text) => String(text) };
  root.window = root; root.globalThis = root;
  vm.runInNewContext(app('books-journal-choose.js'), root);
  const box = {};
  const host = { querySelector: (selector) => (box[selector] = box[selector] || {}) };
  const row = (id, date) => ({ client: { entity_id: id, name: id }, date });
  root.CBJournalChoose.wire(host, () => {});
  const client = box['[data-testid="jn-client"]'];
  client.value = 'b';
  client.onchange();
  ok(root.CBJournalChoose.chosen([row('a', '2026-12-01'), row('b', '2026-12-02')]).length === 1, 'the chosen client is shown');
  root.CBJournalChoose.chosen([]);
  ok(root.CBJournalChoose.chosen([row('a', '2026-12-01'), row('b', '2026-12-02')]).length === 1, 'a list drawn with nothing in it keeps the choice');
  ok(root.CBJournalChoose.chosen([row('a', '2026-12-01')]).length === 1, 'under a tab without that client the choice is let go, not shown as All over an empty list');
}

/** the journal form as far as these modules touch it */
function form(search, answers) {
  const buttons = {}, calls = [], said = { textContent: '', attrs: {}, setAttribute(key, value) { this.attrs[key] = value; }, style: {} };
  const element = () => ({ style: {}, attrs: {}, setAttribute(key, value) { this.attrs[key] = value; if (key === 'data-testid') buttons[value] = this; }, appendChild() {} });
  const acts = { style: {}, querySelector: () => null, querySelectorAll: () => [], appendChild() {} };
  const root = {
    URLSearchParams, location: { search }, EP: {},
    ENTRY_SHEET: { ev: { kind: 'journal' }, v: { date: '2026-12-28', narration: '' }, lines: [{ code: '', side: 'dr', amt: '' }, { code: '', side: 'cr', amt: '' }], step: 2, ref: 'r1' },
    tx: (text) => text, enActs: () => {}, enSteps: () => [1, 2, 3, 4], enPaint: () => {}, enCanSave: () => true,
    bkMoneyMinor: (text) => Math.round(Number(text) * 100), bkMinorText: (minor) => (minor / 100).toFixed(2),
    bkOnce: (key, button, run) => run(), bkWhy: (failure, fallback) => failure.message || fallback,
    api: async (name, sent) => { calls.push({ name, sent }); return answers(name, sent); },
    document: { getElementById: (id) => (id === 'en_acts' ? acts : said), createElement: element }
  };
  root.window = root; root.globalThis = root;
  vm.createContext(root);
  vm.runInContext(app('cap-entry-journal.js'), root);
  vm.runInContext(app('cap-journal-more.js'), root);
  return { root, buttons, calls, said };
}
const draft = (lines) => ({ drafts: [{ draft_id: 'd1', updated_at: 'T1', currency: 'AUD', date: '2026-12-28', narration: 'Accrued electricity', lines }] });

(async () => {
  choosers();

  const party = form('?draft=d1', (name) => (name === 'booksDrafts' ? draft([{ code: '1300', dr_minor: 30000, party: 'p' }, { code: '4000', cr_minor: 30000 }]) : {}));
  party.root.enActs(); await settle(); await settle();
  ok(party.root.ENTRY_SHEET.lines[0].code === '' && /not opened here/.test(party.said.textContent), 'a line that names a party: the journal is not opened in this form, and why is said');

  const stale = form('?draft=d1', (name) => {
    if (name === 'booksDrafts') return draft([{ code: '6020', dr_minor: 30000 }, { code: '2100', cr_minor: 30000 }]);
    if (name === 'booksDraftSave') throw new Error('Somebody else saved this draft since you opened it. Open it again. Nothing was saved.');
    return {};
  });
  stale.root.enActs(); await settle(); await settle();
  ok(stale.root.ENTRY_SHEET.lines[0].amt === '300.00', 'the kept draft fills the form');
  stale.root.ENTRY_SHEET.lines[0].amt = '310.00';
  stale.root.ENTRY_SHEET.lines[1].amt = '310.00';
  stale.root.enActs();
  await stale.buttons['en-draft'].onclick(); await settle(); await settle();
  const sent = stale.calls.filter((call) => call.name === 'booksDraftSave')[0];
  ok(sent && sent.sent.body.updated_at === 'T1' && sent.sent.params.id === 'd1', 'Save writes the same draft with the moment it was read at');
  ok(/Somebody else saved/.test(stale.said.textContent) && stale.said.attrs['data-tone'] === 'error', 'the refusal stands in the server\'s words');
  ok(stale.root.ENTRY_SHEET.lines[0].amt === '310.00' && stale.root.ENTRY_SHEET.lines[1].amt === '310.00', 'what was typed stays');
  ok(!stale.calls.some((call) => call.name === 'booksDraftNew' || call.name === 'booksDraftSend'), 'no second draft is made and nothing is sent');
  stale.said.textContent = '';
  stale.root.enActs(); /* the preview arrives after the answer and draws the buttons again */
  ok(/Somebody else saved/.test(stale.said.textContent), 'the buttons drawn again: the refusal is still said');
  stale.said.textContent = '';
  stale.root.ENTRY_SHEET.lines[0].amt = '320.00';
  stale.root.enActs();
  ok(stale.said.textContent === '', 'other lines typed: nothing old is said about them');

  let kept = null;
  const both = form('', (name, call) => { if (name === 'booksDraftNew' && !kept) { kept = call.body; return { draft_id: 'd2', updated_at: 'T1' }; } return { draft_id: 'd3', updated_at: 'T2' }; });
  both.root.ENTRY_SHEET.step = 4;
  both.root.CBJournalMore.decorate({ querySelector: () => null, appendChild() {} });
  const date = both.buttons['en-reverse-on'];
  date.value = '2027-01-01'; date.onchange();
  both.root.CBJournalDraft.typed = () => ({ date: '2026-12-28', narration: 'Accrual', lines: [{ code: '6020', dr_minor: 30000, rate: '10' }, { code: '2100', cr_minor: 30000 }] });
  await both.root.CBJournalMore.reversal();
  ok(kept === null || kept.date === '2027-01-01', 'the reversing draft takes the chosen day');
  ok(kept && kept.lines[0].cr_minor === 30000 && kept.lines[0].dr_minor === undefined && kept.lines[0].rate === '10' && kept.lines[1].dr_minor === 30000, 'debit and credit are exchanged and what a line carries stays with it');

  console.log('journals-form: ' + pass + ' ok, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
