/**
 * e2e/money-cell-no-ellipsis.test.cjs - a books figure is always shown in full (Athi's rule; A0 walk 20 Dec 2026: the To pay column of Payables ended "A$27,810.…").
 * Cause: a figure column is sized from the ink of its widest figure, measured before the web font arrived, so it was 4 px short and the shared list cell (.cbl-cell, nowrap + ellipsis) cut it.
 * One fix in the shared list, for every list that uses it: (1) a figure cell (.cbl-cell.fig) never carries text-overflow: ellipsis, (2) a list measures its columns again once the fonts are ready.
 * Guard, both directions: the shared list's stylesheet must give every .fig cell `text-overflow: clip` after the generic ellipsis rule, and no rule of the list stylesheet may put an ellipsis on a figure/amount selector;
 * the wire file must repaint on fonts.ready. The MUTATION lines prove each check is red when its fix is undone.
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
const css = read('list-ctl-css.js'), wire = read('list-ctl-wire.js');

ok('the shared list: a .cbl-cell.fig clips, never an ellipsis, after the generic cell rule', figuresClip(css));
ok('no rule of the shared list puts an ellipsis on a figure / amount selector', figureEllipsis(css).length === 0, figureEllipsis(css).join(' | '));
ok('a mounted list measures its columns again once the fonts are ready (figure ink measured with a fallback font was 4 px short)', /document\.fonts[\s\S]{0,160}fonts\.ready\.then\([\s\S]{0,80}paintList\(inst\)/.test(wire));
ok('MUTATION: the stylesheet without the fig rule is red', !figuresClip(css.replace(/tabular-nums;overflow:visible;text-overflow:clip/, 'tabular-nums')));
ok('MUTATION: an ellipsis on .cbl-cell.fig is red', figureEllipsis(css + "'.cbl .cbl-cell.fig{text-overflow:ellipsis}'").length === 1);
ok('MUTATION: the wire file without the fonts.ready repaint is red', !/fonts\.ready\.then\([\s\S]{0,80}paintList\(inst\)/.test(wire.replace('paintList(inst)', 'noop(inst)')));
/* the other list stylesheets: a figure value on its own class never ends in an ellipsis (list the offenders, so a new one is a decision) */
const sheets = fs.readdirSync(path.join(__dirname, '..', 'public', 'app')).filter((name) => /\.css$/.test(name));
const offenders = [];
sheets.forEach((name) => figureEllipsis(read(name)).forEach((selector) => offenders.push(name + ': ' + selector)));
ok('no stylesheet puts an ellipsis on a .fig / .amt / .money / .amount selector', offenders.length === 0, offenders.join(' | '));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
