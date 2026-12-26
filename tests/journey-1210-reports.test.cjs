'use strict';
/* Journey 1210 (reports half; mocks 07 08 09 11 12; walk W6-30..35, P-10..P-14): the P&L by month / quarter columns and their chart, the all-dash share and one-ledger totals (P-11), the payment pattern
   of customers (Receivables and the customer page), the Balance sheet's per-heading chart choice (P-14), and the Dashboard's Chart dropdown. Every figure is the api's: nothing is added here.
   Each check fails when its element is taken out. */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const read = (file) => fs.readFileSync(__dirname + '/../' + file, 'utf8');
/* modules under test: public/app/cap-books-plcols.js · public/app/cap-books-paypattern.js · public/app/cap-books-party.js · public/app/cap-books-overview.js · public/app/cap-books.js
   Layer minimums (DISCIPLINES 7): the theme check below is real (tokens only, so cream and dark themes follow; 1366 and 390 widths and AA contrast are NOT proven here: they wait for the SIT walk of this PR, said plainly);
   the could-not-read words are checked (the chart helper missing is said in words, never a blank box); every word goes through tx() (the string layer: locale follows the shop). */
const strip = (src) => src.replace(/^'use strict';/m, '').replace(/\bconst ([A-Za-z_]+) =/g, 'var $1 =');
const base = { Date, window: {}, esc: String, escJs: String, tx: (v) => v, txf: (v, o) => v.replace(/\{(\w+)\}/g, (m, k) => o[k]), bkMountAttribute: () => '', bkQuiet() {}, bkFig: (m) => (m == null ? '-' : String(m)), bkMoney: (m) => String(m),
  monthNames: () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], bkPartyLabel: (id, name) => name || id, BK_PL: { by: '' }, BK_CTRL: { 1300: { side: 'rcv' } } };

/* 1. P&L columns */
const pl = Object.assign({}, base);
vm.createContext(pl);
const oneLine = (name) => read('public/app/cap-books.js').split('\n').find((line) => line.startsWith('function ' + name + '('));
vm.runInContext(oneLine('bkProfitWord') + '\n' + oneLine('bkProfitShown'), pl); /* plcTable says Profit or Loss through the page's one helper */
vm.runInContext(strip(read('public/app/cap-books-plcols.js')), pl);
const reply = { by: 'month', currency: 'AUD', total_income_minor: 900, total_expense_minor: 400, profit_minor: 500,
  columns: [{ from: '2026-07-01', to: '2026-07-31', income_minor: 600, expense_minor: 100, profit_minor: 500 }, { from: '2026-08-01', to: '2026-08-31', income_minor: 300, expense_minor: 300, profit_minor: 0 }],
  by_line: { income: [{ label: 'Sales', amount_minor: 900, columns_minor: [600, 300], accounts: [{ name: 'Sales', amount_minor: 900, columns_minor: [600, 300] }] }],
    expense: [{ label: 'Rent', amount_minor: 400, columns_minor: [100, 300], accounts: [{ name: 'Rent A', amount_minor: 200, columns_minor: [50, 150] }, { name: 'Rent B', amount_minor: 200, columns_minor: [50, 150] }] },
      { label: 'Wages', amount_minor: 0, columns_minor: [0, 0], accounts: [{ name: 'Wages', amount_minor: 0, columns_minor: [0, 0] }] }] } }; /* two expense heads: the sub-total line is drawn only when the section has more than one head (plcTable: lines.length > 1) */
const table = pl.plcTable(reply, reply.columns, 'AUD');
assert(/Jul 2026/.test(table) && /Aug 2026/.test(table), 'one heading per column, the month said');
assert(/<td class="num">600<\/td><td class="num">300<\/td><td class="num">900<\/td>/.test(table), 'a ledger row is the api\'s columns then its own total');
assert.strictEqual((table.match(/Total Rent/g) || []).length, 1, 'a head with two ledgers has its total line');
assert.strictEqual((table.match(/Total Sales/g) || []).length, 0, 'a head with ONE ledger has no second total line (P-11)');
assert.strictEqual((table.match(/Total Wages/g) || []).length, 0, 'a head with ONE ledger has no second total line, in a section of two heads too (P-11)');
assert.deepStrictEqual(pl.plcPoints(reply, reply.columns).map((p) => [p.label, p.value]), [['Jul 2026', 500], ['Aug 2026', 0]], 'the chart reads the same columns as the table (profit by default)');
assert(/value="quarter"/.test(pl.bkPlByHTML()) && /value="month"/.test(pl.bkPlByHTML()), 'the By dropdown offers month and quarter');

/* 2. the all-dash % of income is taken out when income is nil (P-11) */
const cell = (extra) => Object.assign({ colSpan: 1 }, extra);
const mk = (cells) => { const row = { cells, deleteCell(at) { cells.splice(at, 1); } }; return row; };
const rows = [mk([cell(), cell(), cell()]), mk([cell(), cell({ colSpan: 2 })])];
pl.bkPlHideShare({ querySelector: () => ({ rows }) }, { total_income_minor: 0 });
assert.deepStrictEqual([rows[0].cells.length, rows[1].cells[1].colSpan], [2, 1], 'a figure row loses its share cell, a heading row its span by one');
const rows2 = [mk([cell(), cell()])];
pl.bkPlHideShare({ querySelector: () => ({ rows: rows2 }) }, { total_income_minor: 500 });
assert.strictEqual(rows2[0].cells.length, 2, 'with income the share column stays');

/* 3. payment pattern */
const pp = Object.assign({}, base);
vm.createContext(pp);
vm.runInContext(strip(read('public/app/cap-books-paypattern.js')), pp);
const rata = { party_id: 'p1', name: 'Rata Accounting', side: 'customer', balance_minor: 5000, pattern: { tone: 'drifting', usual_days: 9, paid: [{ days_late: 2 }, { days_late: 12 }, { days_late: 7 }], open: [{ days_late: 20 }] } }; /* FW3-04: a pattern is judged from three paid invoices up */
const nobody = { party_id: 'p2', name: 'Kowhai Cafe', side: 'customer', balance_minor: 3000, pattern: { tone: 'no_history', usual_days: null, paid: [], open: [] } };
const listed = pp.payPatternRowsOf([nobody, rata]), cols = pp.payPatternCols('NZD');
const box = listed.map((row) => cols.map((col) => col.cell(row)).join(' ')).join(' | '); /* the list draws these cells; the header and scroll are the CBList's */
assert(/CBList\.mount\(host/.test(read('public/app/cap-books-paypattern.js')) && !/<thead>/.test(read('public/app/cap-books-paypattern.js')), 'the box is a CBList mount, no hand-drawn header');
assert(box.indexOf('Rata Accounting') < box.indexOf('Kowhai Cafe'), 'the one owing most first');
assert(/data-tone="drifting"/.test(box) && /drifting later/.test(box) && /usually 9 days after the due date/.test(box), 'the tone word comes from the api\'s code, never colour alone');
assert(/too few payments to say yet/.test(pp.payPatternWords({ tone: 'well_beyond', usual_days: -15, paid: [{ days_late: -15 }] })) && !/usually/.test(pp.payPatternWords({ tone: 'well_beyond', usual_days: -15, paid: [{ days_late: -15 }] })), 'ONE payment says too few payments to say yet, no usual days (FW3-04)');
assert(/no payment history yet/.test(box) && !/usually null/.test(box), 'a customer with no paid invoice says so, no invented pattern');
assert((pp.payPatternLine(rata.pattern).match(/<circle/g) || []).length === 4 && /fill="var\(--bg/.test(pp.payPatternLine(rata.pattern)), 'one dot per invoice, the open one hollow');
assert.strictEqual(pp.bkPayPatternHTML([Object.assign({}, rata, { side: 'supplier' })]), '', 'a supplier has no pattern');
assert(/pay-pattern-one/.test(pp.bkPayPatternOne(rata.pattern)) && pp.bkPayPatternOne(null) === '', 'the customer page line');

/* 4. wiring: the pages ask the api for each */
const books = read('public/app/cap-books.js');
assert(/by: BK_PL\.by/.test(books), 'the P&L asks ?by=');
assert(/Object\.assign\(\{ pattern: '1' \}, more\)/.test(books) && /pattern: bkPartyKind\(pid\) === 'customer' \? '1'/.test(books), 'Receivables and the customer page ask ?pattern=1');
assert(/bkPayPatternMount\(body, reply\)/.test(books) && /bkPayPatternOne\(answer\.pattern\)/.test(books) && /bkPlColsPaint\(body, reply, currency\)/.test(books), 'the boxes are painted');
assert(/accts\.length > 1 && lines\.length > 1 \? bkStRow\('bk-sub'/.test(books), 'one total line for a one-ledger head, and none for a section of one head (never the same figure twice)');
assert(/cap-books-plcols\.js/.test(read('public/app/accounts-start.js')) && /cap-books-paypattern\.js/.test(read('public/app/accounts-start.js')), 'the modules are loaded');

/* 4b. the columns table and chart (Athi 10 Dec, from the 1366 shot): one total when the section has one head; one full-width chart, one head row (title, Show, type), level figures on the ends only */
const plcSrc = read('public/app/cap-books-plcols.js'), drawSrc = read('public/app/chart-draw-views.js');
assert(/accounts\.length > 1 && lines\.length > 1/.test(plcSrc), 'the columns table shows a head total only when the section holds more than one head');
assert(/valueLabels: 'ends'/.test(plcSrc) && /title: titleOf\(\)/.test(plcSrc) && /headHtml: showHTML\(\)/.test(plcSrc) && /width:100%/.test(plcSrc), 'the P&L chart is full width with its title and selects in one row');
/* the chart standard of 26 Dec (the amount stands at every point, level): the chart no longer keeps only the first, last and highest; 'ends' still makes the one line of room over the plot */
assert(/opts\.valueLabels === 'ends'/.test(drawSrc) && !/function endsOf/.test(drawSrc) && /function columnLevels/.test(drawSrc) && /opts\.headHtml/.test(drawSrc), 'the shared chart writes every amount level, a column at its own end');
/* 4c. the Balance sheet chart is the SAME helper (CBDraw.seriesMount) as the P&L's: full width, title and Show select in the head row, level figures on the ends only; a figure below zero stands beside its point */
const partySrc = read('public/app/cap-books-party.js');
assert(/valueLabels: 'ends', title: cbBsChartTitle\(\), headHtml: cbBsPickHTML\(\)/.test(partySrc) && /data-bsc-view style="width:100%"/.test(partySrc) && /view\.setOptions\(\{ title: cbBsChartTitle\(\), headHtml: cbBsPickHTML\(\) \}\)/.test(partySrc), 'the Balance sheet chart uses the one chart helper');
assert(/CBDraw\.axis\.amounts\(/.test(drawSrc) && /crosses\(marks\[at - 1\], one, spot\)/.test(read('public/app/chart-draw-axis.js')), 'a level figure is placed clear of its point and of the line (chart-draw-axis.js place)');
/* 5. Balance sheet: a heading is a choice beside the three totals (P-14) */
const bs = Object.assign({}, base, { BS_FIGURE: {} });
vm.createContext(bs);
const bsSrc = read('public/app/cap-books-party.js'), from = bsSrc.indexOf('const BS_WHATS'), to = bsSrc.indexOf('/** the last day of a month');
vm.runInContext(strip(bsSrc.slice(from, to)).replace(/var BS_FIGURE = .*/, "var BS_FIGURE = { net: 'net_assets_minor', own: 'total_assets_minor', owe: 'total_liabilities_minor' };"), bs);
const sheet = { net_assets_minor: 70, groups: { assets: [{ code: '1100', name: 'Bank', amount_minor: 100 }], liabilities: [{ code: '2100', name: 'Suppliers', amount_minor: 30 }], equity: [] } };
assert.deepStrictEqual(JSON.parse(JSON.stringify(bs.cbBsHeadChoices(sheet))) /* the vm's own arrays have another prototype: compare their contents */, [['head:assets:1100', 'Bank'], ['head:liabilities:2100', 'Suppliers']], 'the headings of the open sheet');
assert.strictEqual(bs.cbBsFigureOf(sheet, 'head:assets:1100'), 100, 'a heading is the server\'s own head sum');
assert.strictEqual(bs.cbBsFigureOf(sheet, 'head:assets:9999'), 0, 'a heading the date did not hold is nil');
assert.strictEqual(bs.cbBsFigureOf(sheet, 'net'), 70, 'the totals are unchanged');

/* 6. Dashboard: the Chart dropdown */
const ovSrc = read('public/app/cap-books-overview.js');
assert(/OV_VIEWS = \[\['withlast'/.test(ovSrc) && /ovChartSwitch\('ov-sales'/.test(ovSrc) && /ovChartSwitch\('ov-profit'/.test(ovSrc), 'sales and profit pictures carry the Chart dropdown');
assert(/CBDraw\.series\(view/.test(ovSrc) && !/CBDraw\.hbars\(.*ovChartSwitch/.test(ovSrc), 'the other views are drawn by the ONE shared drawer');
/* 7. theme: every colour in the two new modules is a token with a fallback, never a bare hex (cream and dark themes follow) */
['public/app/cap-books-plcols.js', 'public/app/cap-books-paypattern.js'].forEach((file) => {
  const src = read(file).replace(/var\(--[a-z-]+,#[0-9a-fA-F]{3,6}\)/g, '');
  assert(!/#[0-9a-fA-F]{3,6}/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), file + ': a bare hex colour (not theme-safe)');
});
/* 8. could not read: with the chart helper not loaded the P&L says so through the one quiet logger, never a blank box */
const quiet = [];
const plNoChart = Object.assign({}, base, { bkQuiet: (name, failure) => quiet.push([name, String(failure.message)]), document: { createElement: () => ({ setAttribute() {}, innerHTML: '' }) } });
vm.createContext(plNoChart);
vm.runInContext(strip(read('public/app/cap-books-plcols.js')), plNoChart);
plNoChart.plcChartMount({ appendChild() {} }, reply, reply.columns, 'AUD');
assert.deepStrictEqual(quiet, [['pl-chart', 'the chart helper did not load']], 'the helper missing is logged in words');
/* 9. GST owed (W6-31): the tile paints the api's cash.gst as it is; nothing is worked out, nothing when the api sent none */
assert(/var gstTile = function \(cash\)/.test(ovSrc) && /taxLine\.payable_minor/.test(ovSrc) && /gstTile\(cash\)/.test(ovSrc), 'the Dashboard has the tax tile');
assert(/taxLine\.gst_minor/.test(ovSrc) && /taxLine\.gst_label/.test(ovSrc) && !/GST 1A/.test(ovSrc), 'AU: the GST 1A - 1B line comes from the api gst_minor, never worked out here');
assert(!/total_payable|gstPayable|taxReturn/.test(ovSrc), 'the Dashboard computes no tax figure');
/* 10. P-12 second level: a ledger figure in a column opens THAT column's own entries (the page's one drill) */
pl.escJs = (v) => String(v);
const drill = pl.plcDrillCell(600, { code: '4010' }, { from: '2026-08-01', to: '2026-08-31' }, 'AUD');
assert(/bkDrillToggle\(this,'4010','2026-08-01','2026-08-31','pl'/.test(drill), 'the drill reads the own first and last day of the column');
assert(!/bkDrillToggle/.test(pl.plcDrillCell(0, { code: '4010' }, { from: 'a', to: 'b' }, 'AUD')), 'a column with nothing is plain');
/* 11. P-10: a picture's title states its message from the api's own change; no change carried = the plain title */
const ov = Object.assign({}, base, { OV_SAME: { ytd: 'the same dates last year' }, OVERVIEW: { answer: { period: { word: 'ytd' } } }, CBUiMoney: { changePercent: (bp) => (bp / 100) + '%' } });
vm.createContext(ov);
const ovFrom = ovSrc.indexOf('/** P-10: a picture'), ovTo = ovSrc.indexOf('/** the remembered view');
vm.runInContext(ovSrc.slice(ovFrom, ovTo), ov);
assert.strictEqual(ov.ovMessageTitle('Sales by month', { change_bp: 1250 }, 'Sales'), 'Sales up 12.5% on the same dates last year');
assert.strictEqual(ov.ovMessageTitle('Profit by month', { change_bp: -300 }, 'Profit'), 'Profit down 3% on the same dates last year');
assert.strictEqual(ov.ovMessageTitle('Sales by month', { change_bp: null }, 'Sales'), 'Sales by month', 'no change carried: the plain title, never an invented message');
assert(/ovMessageTitle\(title/.test(ovSrc) && /ovMessageTitle\('Profit by month'/.test(ovSrc), 'the sales and profit pictures use it');
assert(/aria: tx\(name\)/.test(ovSrc) && /said \? said \+/.test(ovSrc), 'all losses: the spoken label says Loss by month and the sentence against last year stays');
console.log('journey-1210-reports: ok');
require('./acc-499-chart-dropdown-1214.cases.cjs'); /* ACC-499 (14 Dec 2026): the Chart dropdown on weekday and cash, the flat-cash sentence */
