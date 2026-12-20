/**
 * e2e/money-cell-no-ellipsis.test.cjs - a books figure is always shown in full (the owner's rule; A0 walk 20 Dec 2026: the To pay column of Payables ended "A$27,810.…").
 * Cause (measured on a booked box, xero2 shop, 1366): the figure column was 107.6 px wide, the widest figure needs 112 (11 characters, bold mono, 12 px padding each side), and the shared list cell (.cbl-cell: nowrap + overflow hidden + ellipsis) cut it. The column floor is the list's own estimate (list-ctl inkWidths) and was 4 px short.
 * One fix in the shared list, for every list that uses it: a figure cell (.cbl-cell.fig) never carries text-overflow: ellipsis; a figure that is a few px wider than its column runs on into the cell's own padding, in full.
 * Guard, both directions: the shared list's stylesheet must give every .fig cell text-overflow: clip + overflow: visible after the generic ellipsis rule, and no rule of any app stylesheet may put an ellipsis on a figure / amount selector. The MUTATION lines prove each check is red when its fix is undone.
 * CALLED BY .github/workflows/ci.yml (web unit steps)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/list-control
 * Run: node e2e/money-cell-no-ellipsis.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, why) => { if (cond) { pass++; console.log('   ok   ' + name); } else { fail++; console.log('   FAIL ' + name + (why ? '\n          ' + why : '')); } };

/** the rules of a stylesheet text, in order: [{ selector, body }] (media / container wrappers are looked through, not kept) */
function rulesOf(text) {
  const out = [];
  const flat = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(flat))) out.push({ selector: m[1].replace(/[',+\s]+$/g, '').replace(/^[\s',+]+/g, '').trim(), body: m[2] });
  return out;
}
/** does the shared list stylesheet leave a figure cell without an ellipsis: a rule for .cbl-cell.fig that clips, after the generic ellipsis rule */
function figuresClip(css) {
  const rules = rulesOf(css);
  const generic = rules.findIndex((rule) => /\.cbl-cell\b(?!\.)/.test(rule.selector) && /text-overflow:\s*ellipsis/.test(rule.body));
  const fig = rules.findIndex((rule, at) => at > generic && /\.cbl-cell\.fig\b/.test(rule.selector) && /text-overflow:\s*clip/.test(rule.body) && /overflow:\s*visible/.test(rule.body));
  return generic >= 0 && fig > generic;
}
/** a rule of the list stylesheet that puts an ellipsis on a figure / amount selector */
function figureEllipsis(css) {
  return rulesOf(css).filter((rule) => /text-overflow:\s*ellipsis/.test(rule.body) && /\.(fig|amt|money|amount)\b/.test(rule.selector)).map((rule) => rule.selector);
}
const css = read('list-ctl-css.js'), list = read('list-ctl.js');

ok('the shared list: a .cbl-cell.fig clips, never an ellipsis, after the generic cell rule', figuresClip(css));
ok('no rule of the shared list puts an ellipsis on a figure / amount selector', figureEllipsis(css).length === 0, figureEllipsis(css).join(' | '));
ok('MUTATION: the stylesheet without the fig rule is red', !figuresClip(css.replace(/tabular-nums;overflow:visible;text-overflow:clip/, 'tabular-nums')));
ok('MUTATION: an ellipsis on .cbl-cell.fig is red', figureEllipsis(css + "'.cbl .cbl-cell.fig{text-overflow:ellipsis}'").length === 1);
/* the no-ellipsis rule is for a cell that really holds a figure (.cbl-figure, set by the list), never for a long text in a figure column: that keeps its ellipsis, or the list would run sideways (Standards > Works with, C7, 20 Dec) */
const marks = (text, sheet) => /\.cbl-cell\.fig\.cbl-figure:not\(\.cbl-wrap\)\{[^}]*overflow:visible/.test(sheet) && /function markFigures[\s\S]*?isFigureCell\([^)]*\)\)[^\n]*cbl-figure/.test(text) && /markFigures\(ctx\.box\)/.test(text);
ok('the fig rule applies to .cbl-figure cells only, marked by the list', marks(list, css));
ok('MUTATION: a rule on every .fig cell is red', !marks(list, css.replace('.cbl-cell.fig.cbl-figure:not', '.cbl-cell.fig:not')));
ok('MUTATION: a list that never marks its figures is red', !marks(list.replace('markFigures(ctx.box);', ''), css));
/* the column floor: a figure column is sized from a probe laid out in the page; text in a webfont still arriving is measured in the fallback face (4 px short, A$27,810.28 in 107.6 px), so the probe waits for the fonts and measures again (P1, 20 Dec) */
const waits = (text) => /function inkWidths[\s\S]*?fonts\.status === 'loading'[\s\S]*?fonts\.ready\.then\([\s\S]{0,80}paintList\(list\)[\s\S]*?return out;/.test(text);
ok('the figure probe measures again once the webfont has arrived', waits(list));
ok('MUTATION: a probe that does not look at the font state is red', !waits(list.replace("document.fonts.status === 'loading'", 'false')));
ok('MUTATION: a probe that never measures again is red', !waits(list.replace('fonts.ready.then', 'noop.then')));
/* the other list stylesheets: a figure value on its own class never ends in an ellipsis (list the offenders, so a new one is a decision) */
const sheets = fs.readdirSync(path.join(__dirname, '..', 'public', 'app')).filter((name) => /\.css$/.test(name));
const offenders = [];
sheets.forEach((name) => figureEllipsis(read(name)).forEach((selector) => offenders.push(name + ': ' + selector)));
ok('no stylesheet puts an ellipsis on a .fig / .amt / .money / .amount selector', offenders.length === 0, offenders.join(' | '));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
