'use strict';
// @type: unit
/**
 * daybook-search-no-jump.test.cjs - CC-1 (counted circle run 17 Dec 2026, step C25, UX-251): at 390 px, opening the Day book search moved the first entry from 351 px to 403 px (52 px) in all four countries.
 *
 * OWNS      the proof that the open search takes NO room in the toolbar row: the focused search is not a row of its own (no flex-basis 100%, no order) and its input is drawn over the tools row (absolute, inset 0)
 *           while the icon box keeps its place in the row.
 * CALLED BY ci.yml (the unit checks): node e2e/daybook-search-no-jump.test.cjs
 * FLOW      read public/app/cap-daybook.css -> pick the rules whose selector holds .cbl-search:focus-within -> assert on their declarations
 * CARD      26-reporting-mis-and-bi (Day book, UX-251)
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-daybook.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
const open = rules.filter((r) => /#bk_dvlist[^,{]*\.cbl-search:focus-within/.test(r.sel));
const wrapper = open.find((r) => /\.cbl-search:focus-within$/.test(r.sel)), input = open.find((r) => /:focus-within input$/.test(r.sel));
assert(wrapper && input, 'both the open-search wrapper rule and the open-search input rule are in cap-daybook.css');
assert(!/flex\s*:\s*1\s+1\s+100%/.test(wrapper.body) && !/flex-basis\s*:\s*100%/.test(wrapper.body), 'the open search is NOT a full-width flex item (it wrapped to a row of its own: +52 px)');
assert(!/(^|[;\s])order\s*:/.test(wrapper.body), 'the open search is not re-ordered into a new row');
assert(/position\s*:\s*absolute/.test(input.body) && /inset\s*:\s*0/.test(input.body), 'the open input is drawn over the tools row (absolute, inset 0)');
const tools = rules.find((r) => /#bk_dvlist[^,{]*\.cbl-tools$/.test(r.sel) && /position\s*:\s*relative/.test(r.body));
assert(tools, 'the tools row is the containing block of the open input');
console.log('ok  Day book search opens over the toolbar row and takes no room (CC-1)');
