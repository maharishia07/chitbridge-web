/* app/sheet-tab.js — the arrow opens a new tab with ONLY the content (the owner, 26 Dec: "it has to be very precise what should be projected"):
 * whose it is, what it is, its period and currency, then the statement or the chart in the form chosen on screen; Print and File, nothing else of the app.
 * ID        CMP102
 * OWNER     cb-ux-locale
 * RISK      ui (shows what the screen already holds; nothing is read, worked out or changed)
 * OWNS      CBSheetTab.open(sheet) · books() the trial balance, balance sheet and profit and loss (the paper sheet of books-print.js) · offer(host, sheet) a chart's arrow
 * CALLED BY cap-books-focus.js (books) · chart-draw-views.js seriesMount (offer); accounts.html loads it
 * FLOW      the arrow (focus-pop.js) → sheet() → { title, html } → a new tab; a box with nothing to show there opens in the popup as before
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/popup
 */
(function (root) {
  'use strict';
  var STYLE = ':root{color-scheme:light}body{margin:24px;font:14px/1.4 system-ui,sans-serif;color:var(--ink,#1b1b1b);background:var(--card,#fff);--mono:ui-monospace,Consolas,monospace}' +
    'h1{font-size:22px;margin:0}h2{font-size:16px;margin:2px 0 0}p{margin:2px 0;color:var(--grey,#4a4a4a)}table{width:100%;border-collapse:collapse;margin-top:14px}thead{display:table-header-group}tr{break-inside:avoid}' +
    'th,td{padding:3px 6px;border-bottom:1px dotted var(--line,#999);text-align:left;vertical-align:baseline}.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}' +
    'th.top{border:0;padding:0;font-weight:400}th.top.name{font-size:22px;font-weight:700}th.top.title{font-size:16px;font-weight:700}tr.cols th{border-bottom:1px solid;padding-top:8px}tr.strong td{font-weight:700}tr.total td{border-top:1px solid}' +
    'figure{margin:14px 0 0;max-width:1100px}figure svg{width:100%!important;max-width:none!important;height:auto!important}.acts{margin-top:18px;display:flex;gap:10px}.acts button{font:inherit;font-size:13.5px;font-weight:600;min-height:40px;padding:5px 14px;border:1px solid var(--line-3,#d8ccb0);border-radius:9px;background:var(--card,#fffdf8);color:var(--ink,#2b2418);cursor:pointer}' +
    '@media print{.acts{display:none}body{margin:0}}';

  function said(text) {
    return root.tx ? root.tx(text) : text;
  }
  /** "Prepared on 02 Jan 2027 by …": the day of this shop, and who is signed in when the page knows */
  function preparedLine() {
    var day = root.shopDay(new Date().toISOString(), 'full'), who = (typeof SESSION !== 'undefined' && SESSION && SESSION.name) || ''; /* the signed-in person's name, the one the header shows; SESSION is a lexical global of the page: it is not on window */
    return '<p data-testid="sheet-tab-prepared">' + root.esc(said('Prepared on') + ' ' + day + (who ? ' · ' + who : '')) + '</p>';
  }
  /** the whole page of the new tab as one document; every word in it was escaped by whoever wrote sheet.html */
  function page(sheet) {
    return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + root.esc(sheet.title) + '</title><style>' + STYLE + '</style></head><body>' +
      '<main data-testid="sheet-tab">' + sheet.html + preparedLine() + '</main><div class="acts"><button id="st_print" data-cbsid="CMP102-B01">' + root.esc(said('Print')) + '</button>' + (sheet.html.indexOf('<figure>') >= 0 ? '<button id="st_picture" data-cbsid="CMP102-B03">' + root.esc(said('Picture')) + '</button>' : '') + '<button id="st_file" data-cbsid="CMP102-B02">' + root.esc(said('File')) + '</button></div></body></html>';
  }
  /** hand a file to the person, named after the sheet */
  function download(tab, href, title, kind) {
    var link = tab.document.createElement('a');
    link.href = href;
    link.download = String(title).replace(/[^\w\- ]+/g, '').trim() + kind;
    link.click();
  }
  /** the file of the sheet: the same page without its buttons, carrying its name */
  function save(tab, sheet) {
    var copy = tab.document.documentElement.cloneNode(true);
    var acts = copy.querySelector('.acts');
    if (acts) acts.remove();
    download(tab, tab.URL.createObjectURL(new tab.Blob(['<!doctype html>' + copy.outerHTML], { type: 'text/html' })), sheet.title, '.html');
  }
  /** the chart as a picture file: its words above, the drawing, then when it was prepared */
  function picture(opened, sheet) {
    var main = opened.document.querySelector('main'), drawing = main.querySelector('figure svg'), size = drawing.viewBox.baseVal;
    var above = Array.prototype.map.call(main.querySelectorAll('h1,h2,p:not([data-testid])'), function (node) { return { words: node.textContent, big: node.tagName !== 'P' }; });
    var below = main.querySelector('[data-testid="sheet-tab-prepared"]').textContent;
    var wide = 1100, high = Math.round((wide * size.height) / size.width), top = 16 + above.length * 24; /* sum-ok: pixels of a picture, no money */
    var copy = drawing.cloneNode(true);
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copy.setAttribute('width', wide);
    copy.setAttribute('height', high);
    var image = new opened.Image();
    /* once the drawing is read: the words above it, the drawing, the line below, then the file */
    image.onload = function () {
      var canvas = opened.document.createElement('canvas');
      canvas.width = wide + 32; /* sum-ok: pixels of a picture, no money */
      canvas.height = top + high + 36; /* sum-ok: pixels of a picture, no money */
      var brush = canvas.getContext('2d');
      brush.fillStyle = '#fff';
      brush.fillRect(0, 0, canvas.width, canvas.height);
      brush.fillStyle = '#1b1b1b';
      above.forEach(function (line, at) { brush.font = (line.big ? 'bold 18px' : '14px') + ' sans-serif'; brush.fillText(line.words, 16, 28 + at * 24); }); /* sum-ok: pixels of a picture, no money */
      brush.drawImage(image, 16, top);
      brush.font = '14px sans-serif';
      brush.fillText(below, 16, top + high + 22); /* sum-ok: pixels of a picture, no money */
      download(opened, canvas.toDataURL('image/png'), sheet.title, '.png');
    };
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new opened.XMLSerializer().serializeToString(copy));
  }
  /** write the sheet into the tab and give its buttons their work */
  function write(tab, sheet) {
    tab.document.write(page(sheet));
    tab.document.close();
    tab.document.getElementById('st_print').onclick = function () { tab.print(); };
    tab.document.getElementById('st_file').onclick = function () { save(tab, sheet); };
    var picked = tab.document.getElementById('st_picture');
    if (picked) picked.onclick = function () { picture(tab, sheet); };
  }
  /** open what make() gives in a new tab; false when it gives nothing or the browser refused the tab. The tax number is read first when not held yet (books-print.js) */
  function open(make) {
    if (!make || !make()) return false;
    var opened = root.open('', '_blank');
    if (!opened) return false;
    var done = function () {
      var sheet = make();
      if (sheet) write(opened, sheet);
      else opened.close(); /* nothing to show after the tax number was read: no empty opened is left */
    };
    var reading = root.CBBooksSheet && root.CBBooksSheet.read && root.CBBooksSheet.read();
    if (reading && reading.then) reading.then(done, done);
    else done();
    return true;
  }
  /** the books statement on screen, as its paper sheet says it; null on any other tab */
  function statement() {
    return (root.CBBooksSheet && root.CBBooksSheet.sheet()) || null;
  }
  /** the trial balance, balance sheet and profit and loss take the arrow of the Books body; every other tab keeps the popup */
  function books() {
    if (root.CBFocusPop) root.CBFocusPop.takeOver('#bk_body', 'Open large', function () { return open(statement); });
  }
  var charts = false;
  /** a chart's arrow: host carries sheet() of the form it shows now; registered once for every chart */
  function offer(host, name, sheet) {
    if (!root.CBFocusPop || !host.setAttribute) return;
    /* a host with no box of its own (the bank chart's is display:contents) gives the arrow to the box around it */
    if (root.getComputedStyle && root.getComputedStyle(host).display === 'contents') host = host.parentNode;
    host.cbSheet = sheet;
    host.setAttribute('data-cb-sheet', '1');
    host.setAttribute('data-focus', name);
    if (!charts) {
      charts = true;
      root.CBFocusPop.takeOver('[data-cb-sheet]', 'Open on its own page', function (button, box) { return open(box.cbSheet); });
    }
    root.CBFocusPop.mark('[data-cb-sheet]', function (box) { return box.getAttribute('data-focus'); });
  }
  /** a chart's sheet: whose, what, its months and currency, then the drawing or table given; { name, months, currency } */
  function chartPage(chart, drawing) {
    var whose = (root.CBBooksSheet && root.CBBooksSheet.whose()) || {}, name = chart.name || '';
    var currency = chart.currency && root.bkAmountsIn ? root.bkAmountsIn(chart.currency) : chart.currency;
    var lines = [whose.facts, chart.months, currency].concat(chart.notes || []).filter(Boolean).map(function (line) { return '<p>' + root.esc(line) + '</p>'; }).join('');
    return { title: [name, whose.name].filter(Boolean).join(' '), html: (whose.name ? '<h1>' + root.esc(whose.name) + '</h1>' : '') + '<h2>' + root.esc(name) + '</h2>' + lines + drawing };
  }
  /** the drawing inside a box without anything that can be pressed; '' when it has none */
  function drawingOf(host, selector) {
    var svg = host.querySelector(selector || 'svg');
    if (!svg) return '';
    var copy = svg.cloneNode(true);
    Array.prototype.forEach.call(copy.querySelectorAll('a'), function (link) { while (link.firstChild) link.parentNode.insertBefore(link.firstChild, link); link.remove(); });
    Array.prototype.forEach.call(copy.querySelectorAll('[tabindex],[role=button]'), function (node) { node.removeAttribute('tabindex'); node.removeAttribute('role'); });
    return '<figure>' + copy.outerHTML + '</figure>';
  }
  /** THE ARROW FOR A CHART A PAGE DREW ITSELF (CBDraw.bars in a card): chart(box, { name, months, currency }) once the drawing is in the box */
  function chart(host, about, head) {
    var sheet = function () {
      var drawing = drawingOf(host);
      return drawing ? chartPage(about, drawing) : null;
    };
    if (!head) return offer(host, about.name, sheet);
    headArrow(head, sheet);
  }
  /** a card with a head of its own holds the arrow there, so it never lies on the drawing; a redraw keeps the one button */
  function headArrow(head, sheet) {
    var button = head.querySelector('[data-testid=do-large]') || head.appendChild(head.ownerDocument.createElement('button'));
    var words = root.tx ? root.tx('Open on its own page') : 'Open on its own page';
    button.type = 'button';
    button.className = 'btn';
    button.setAttribute('data-cbsid', 'CMP069-B01');
    button.setAttribute('data-testid', 'do-large');
    button.setAttribute('aria-label', words);
    button.title = words;
    button.textContent = '⤢';
    button.onclick = function () { open(sheet); };
  }
  var SHEET_WIDTH = 1100; /* px of the drawing on its own page */
  /** a mounted period chart (root.CBDraw.seriesMount) as it stands, in the form on screen, as a sheet; null when there is nothing drawn */
  function series(host, state, options) {
    var drawing = state.view === 'table' ? sheetTable(state.points, options) : sheetDrawing(host, state, options);
    var months = state.points.length ? [state.points[0], state.points[state.points.length - 1]].map(function (point) { return point.title || point.label; }).join(' – ') : '';
    var notes = options.sheetNotes ? options.sheetNotes(state.points) : [];
    return drawing ? chartPage({ name: options.sheetName || options.aria, months: months, currency: options.currency, notes: notes }, drawing) : null;
  }
  /** the form on screen, drawn again at the width of a sheet, so that amounts stagger only where they would meet; options.sheetAs = what a sheet for others draws differently */
  function sheetDrawing(host, state, options) {
    var box = host.ownerDocument.createElement('div');
    var wide = Object.assign({}, options, { fitWidth: SHEET_WIDTH, width: SHEET_WIDTH, hrefOf: null }, options.sheetAs);
    box.innerHTML = '<div class="cb-cv-body">' + root.CBDraw.series(state.view, state.points, wide) + '</div>';
    return drawingOf(box, '.cb-cv-body svg');
  }
  /** a cell's words without the page's own markup */
  function sheetWords(words) {
    return root.esc(String(words == null ? '' : words).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
  }
  /** the Table view's rows as a plain table */
  function sheetTable(points, options) {
    var rows = (root.CBDraw.seriesRows ? root.CBDraw.seriesRows(points, options) : []).map(function (row) {
      return '<tr><td>' + sheetWords(row.month) + '</td><td class="n">' + root.esc(row.amount || '–') + '</td><td>' + sheetWords(row.note) + '</td></tr>';
    });
    return rows.length ? '<table><tbody>' + rows.join('') + '</tbody></table>' : '';
  }
  root.CBSheetTab = { series: series, open: open, books: books, offer: offer, chart: chart, chartPage: chartPage, drawingOf: drawingOf, page: page };
})(typeof window !== 'undefined' ? window : globalThis);
