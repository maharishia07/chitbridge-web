'use strict';
/**
 * tests/traceable-rows-web.test.cjs — PATTERN P-H "no way back", the WEB twin (PATTERNS-2026-11-29): a screen that shows a books row must draw the trace keys the api sends for it.
 * OWNS      the table of web readers of books rows (Day book, statement line, ledger line + its opened facts, TB drill line, adviser entry panel, CRM timeline) and what each MUST draw:
 *           the entry number, the maker (made_by), the instant (recorded_at), the source, the bank line. A reader that stops drawing one fails here.
 *           Known gaps carry an owner; the list only shrinks (a listed gap that is now filled fails: delete it). A reader with `pending` waits for a named open PR and passes in either state.
 * CALLED BY .github/workflows/ci.yml (offline guards) · node tests/traceable-rows-web.test.cjs
 * FLOW      each reader's function text (its `function` line to the next function) + the helpers it names in `via` ──▶ is each key's drawing helper in it? ──▶ compared with `need`
 * CARD      capability/patterns · PM/sim-year/PATTERNS-2026-11-29.md (P-H) · api twin: chitbridge-api tests/traceable-rows.test.cjs (the keys each api reader hands out)
 * FAILS WHEN  the Day book drops made_by / recorded / bank line; the statement line or the ledger line's facts drop the maker, the entry number or the instant; "Made by {name}" is typed in a third place.
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const APP = path.join(__dirname, '..', 'public', 'app');
let pass = 0;
const t = (name, fn) => { try { fn(); pass++; } catch (e) { console.error('FAIL ' + name + '\n  ' + e.message); process.exitCode = 1; } };

/** what "drawn" means for each key: the helper (or the key itself) that puts it on the screen */
const DRAWN = {
  entry_no: /\bentry_no\b|\b(l|item|line)\.ref\b/,
  made_by: /bkPostedByHTML|bkPostedByText|madeByWords|\bmade_by\b/,
  recorded_at: /bkRecordedHTML|\brecorded_at\b/,
  source: /bkEntryHead|bkSourceParts|bkBillPart|\.source\b/,
  bank_line: /bkBankLineHTML|\bbank_line\b/
};
const FN = (name) => new RegExp('^(async )?(  )?function ' + name + '\\(');
/** the text of one function in a file ('' when it is gone) */
function fnText(dir, file, name) {
  const lines = fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/);
  const i = lines.findIndex((l) => FN(name).test(l));
  if (i < 0) return '';
  let j = i + 1;
  while (j < lines.length && !/^(async )?(  )?function \w+\(/.test(lines[j])) j++;
  return lines.slice(i, j).join('\n');
}
/** the keys a reader draws: DRAWN found in its function text plus its `via` helpers */
function drawn(dir, r) {
  if (r.pending && !fnText(dir, r.file, r.fn)) return new Set(); /* the open PR that adds this reader is not in this tree yet */
  assert.ok(fnText(dir, r.file, r.fn), r.file + ': ' + r.fn + ' is gone (the reader moved: update this table)');
  const text = [r.fn].concat(r.via || []).map((n) => fnText(dir, r.file, n)).join('\n');
  return new Set(Object.keys(DRAWN).filter((k) => DRAWN[k].test(text)));
}
/* reader, its file and function, the helpers it calls, what it MUST draw, and the gaps known today (key -> owner and why) */
const READERS = [
  { name: 'Day book row (the Bill cell)', file: 'cap-books.js', fn: 'bkDvBillCell', via: ['bkDvCols'], need: ['entry_no', 'made_by', 'recorded_at', 'source', 'bank_line'], gaps: {} },
  { name: 'Party statement line', file: 'cap-books.js', fn: 'statementHTML', via: ['bkStmtRowHTML', 'bkEntryHead'], need: ['entry_no', 'made_by', 'recorded_at', 'source'], gaps: { bank_line: 'cb-accounting: the api statement line carries no bank_line (only the Day book entry does)' } },
  { name: 'Ledger line (its opened facts)', file: 'cap-books.js', fn: 'bkLgFacts', via: ['bkLgDetails'], need: ['entry_no', 'made_by', 'recorded_at', 'source'], gaps: { bank_line: 'cb-accounting: the api ledger line carries no bank_line (the opened entry is the Day book entry)' } },
  { name: 'Trial balance drill line', file: 'cap-books-drill.js', fn: 'bkDrillBody', via: ['bkDrillEntryNo'], need: [], pendingNeed: ['entry_no'], pending: 'PR #878 (R8-10 draws the entry number on the drill line)', gaps: {} },
  { name: 'Adviser entry panel (made by)', file: 'books-grant-drill.js', fn: 'entryMadeBy', need: [], pendingNeed: ['made_by', 'recorded_at'], pending: 'PR #878 (R8-11 one made-by sentence)', gaps: {} },
  { name: 'Adviser Day book (when and by whom)', file: 'books-grant-reports.js', fn: 'recordedText', need: ['recorded_at'], gaps: {} },
  { name: 'CRM timeline ledger entry', file: 'cap-crm-timeline.js', fn: 'crmLedgerLine', need: [], gaps: { entry_no: 'cb-crm: lib/crm-timeline-rows.js ledgerEntry (a party_item row) sends ref only, no entry_no, so the line cannot link to its entry', made_by: 'cb-crm: the same api row carries no maker and no recorded_at' } }
];
READERS.forEach((r) => {
  const have = drawn(APP, r);
  t(r.name + ' draws ' + (r.need.join(', ') || '(nothing required yet)'), () => assert.deepStrictEqual(r.need.filter((k) => !have.has(k)), []));
  if (!r.pending) t(r.name + ': every listed gap is still a gap (fill it, then delete its line)', () => assert.deepStrictEqual(Object.keys(r.gaps).filter((k) => have.has(k)), []));
  else t(r.name + ': waiting for ' + r.pending + ' (either state passes; once it is in, move pendingNeed to need)', () => assert.ok(r.pendingNeed.length > 0));
  t(r.name + ': every gap names an owner', () => Object.values(r.gaps).forEach((w) => assert.ok(/^cb-[a-z]+/.test(w))));
});
/* the one sentence: "Made by {name}" is typed in ONE reader (bkPostedByText); the acting module's madeByWords (PR #878) is the only other */
t('"Made by {name}" is written once, never in a third file', () => {
  const hits = fs.readdirSync(APP).filter((n) => /\.js$/.test(n)).filter((n) => fs.readFileSync(path.join(APP, n), 'utf8').split('\n').some((l) => /['"`]Made by \{name\}['"`]/.test(l) && !/^\s*(\/\/|\*)/.test(l)));
  assert.ok(hits.length >= 1 && hits.length <= 2, 'Made by {name} is typed in ' + hits.join(', '));
});
/* hostile: the reader must see a dropped key */
t('hostile: a statement painter that stopped drawing the maker is caught', () => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'trw-'));
  fs.writeFileSync(path.join(dir, 'x.js'), 'function statementHTML(r) {\n  return esc(item.entry_no) + bkEntryHead(item);\n}\nfunction other() {}\n');
  const have = drawn(dir, { file: 'x.js', fn: 'statementHTML', via: [] });
  assert.ok(have.has('entry_no') && !have.has('made_by'));
  fs.rmSync(dir, { recursive: true, force: true });
});
console.log(process.exitCode ? 'traceable-rows-web FAILED' : 'traceable-rows-web ok (' + pass + ' checks; ' + READERS.reduce((n, r) => n + Object.keys(r.gaps).length, 0) + ' known gaps)');
