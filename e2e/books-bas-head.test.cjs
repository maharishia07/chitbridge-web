'use strict';
// @type: unit
/**
 * books-bas-head.test.cjs - the BAS head box (books-form part 'bas'): one arrangement for every quarter, and one short mark for each period's own state.
 * OWNS      the proof that the grid places of the head do not hang on the mark, the shared sentence is out of the card, and every stage keeps its own word
 * CALLED BY ci.yml (the unit checks)
 * NOT HERE  widths and heights: walked on a booked box at 1138, 1920 and 390 and recorded in the PR
 * CARD      14-accounting/books
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const css = app('cap-bas-head.css');
const rules = css.split('\n').filter((line) => line.includes('{'));
const placed = rules.filter((line) => /grid-(row|column):/.test(line));
assert.strictEqual(placed.length >= 4, true);
for (const line of rules) assert.strictEqual(line.includes('pr-due-chip'), false, 'no place or look hangs on the mark: ' + line);
for (const line of placed) assert.strictEqual(line.includes(':has(#pr_s)'), true, 'only the Australian return: ' + line);
assert.strictEqual(css.includes('[data-testid="pr-prepared"]{display:none}'), true, 'the shared sentence is not repeated in the card');
console.log('ok  one arrangement for every period; India, VAT and not registered are left alone');
/* the mark, by the states the server sends */
const source = app('cap-period-close.js');
const from = source.indexOf('/** the period the head'), to = source.indexOf('/** may this return be saved as a file');
const page = { PE_RET: {}, bkDate: (day) => day, tx: (words) => words, txf: (words, vars) => words.replace(/\{(\w+)\}/g, (all, key) => vars[key]), esc: (text) => text,
  peOutsideLabel: () => 'Handled in your earlier system', peBasHeadOn: () => page.head, head: true,
  PE_RET_STATE: { declared_lodged: 'lodged, as you said' } };
/* the page's own stage reader, so the card mark, the print, the copy and the file are proved on ONE answer to "is it running" */
const stageReader = app('cap-period.js').match(/^function peReturnStage\(r\) \{[\s\S]*?^\}/m)[0];
vm.runInNewContext(source.slice(from, to).replace(/^const /gm, 'var ') + '\n' + stageReader, page);
const mark = (period, stage, more) => {
  const html = page.peBasDueChipHTML(Object.assign({ period: Object.assign({ period: 'q', due: '28', ended: true }, period), stage: stage || { code: 'prepared', words: 'Prepared, not lodged' } }, more));
  return (html.includes(' over') ? 'AMBER ' : '') + html.replace(/<[^>]*>/g, '');
};
assert.strictEqual(mark({ ended: false }, { code: 'part', to: '27' }), 'So far, to 27 · due 28');
assert.strictEqual(mark({ ended: false, part_to: '27' }), 'So far, to 27 · due 28', 'the server sends part_to and no stage');
assert.strictEqual(mark({ closed: true }, null), 'Due 28, closed here');
assert.strictEqual(mark({}, null, { closed_state: { closed: true } }), 'Due 28, closed here');
assert.strictEqual(mark({ closed: true, state: 'year_closed' }), 'Due 28, closed with the year');
assert.strictEqual(mark({ overdue: true }, { code: 'overdue', words: 'Overdue' }), 'AMBER Due 28, not closed here');
assert.strictEqual(mark({}), 'Due 28, not closed here', 'ended, not yet due: neutral');
assert.strictEqual(mark({ ended: false }), 'Due 28, not ended', 'not begun');
assert.strictEqual(mark({ state: 'declared_lodged', closed: true }, { code: 'declared_lodged', words: 'Lodged, as you said' }), 'Lodged, as you said');
assert.strictEqual(mark({ handled_outside: true, overdue: true }), 'Handled in your earlier system');
assert.strictEqual(mark({ before_books: true, overdue: true }), 'Before your books');
page.head = false;
assert.strictEqual(mark({}), '', 'head off: no mark');
/* the server sends no stage for a running quarter: print and copy (peReturnStage) say what the mark says */
page.head = true;
const running = { prepared: 'Prepared, not lodged', period: { period: 'q', due: '28', ended: false, part_to: '27' } };
assert.strictEqual(page.peReturnStage(running).word, 'So far, to 27');
assert.strictEqual(page.peReturnStage(running).lodge, false, 'never "lodge it" on a part figure');
assert.strictEqual(page.peBasCanExport(running), true);
/* print, copy and the file write the mark's own words */
assert.strictEqual(page.peBasSays(running), 'So far, to 27 · due 28');
assert.strictEqual(page.peBasSays({ prepared: 'p', closed_state: { closed: true }, stage: { code: 'closed', words: 'Closed' }, period: { period: 'q', due: '28', ended: true } }), 'Due 28, closed here');
page.head = false;
assert.strictEqual(page.peReturnStage(running).word, 'Prepared, not lodged', 'part bas off: as before');
console.log('ok  every stage keeps its own word, amber only when the due day has passed and it is not closed here');
