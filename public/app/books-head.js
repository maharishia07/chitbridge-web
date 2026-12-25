/* app/books-head.js — THE ONE LINE at the top of a statement page in a firm seat (the owner, 25 Dec 2026), behind the part 'head' of the books switch (app/books-form.js).
 * OWNS      the line in the acting band (back arrow, page or ledger name, the key figure, the period) · which page is on screen · the press on the ⓘ that opens the registration facts
 * CALLED BY accounts.html loads it after cap-books.js; it watches #content and repaints the line after a page paints; tests/books-head-1225.test.cjs
 * FLOW      a page paints into #bk_body ──▶ its own heading, figure cell and period picker are READ ──▶ the same words in the band ──▶ html.bf-head hides the crumbs, the tag and the net assets box
 * ⭐ NOTHING IS WORKED OUT HERE: every word and figure is the text the page already shows. #bk_body is read only (its panes keep their place: a frozen head needs .bk-scroll as its direct child).
 * ⭐ OFF IS TODAY: no bookForm, the part off, or not a firm seat = nothing is added, moved or renamed.
 * CARD      14-accounting/books
 * ID        BKS032
 * OWNER     cb-accounting
 * RISK      ui (screen form only)
 */
'use strict';
(function (root) {
  var doc = root.document;
  var headCss =
    'html.bf-head #ba_band.bk-headed .ba-crumbs,html.bf-head #ba_band.bk-headed .ba-acting,html.bf-head #ba_band.bk-headed .bv-slot:empty{display:none}' +
    'html.bf-head #ba_band.bk-headed{position:relative;margin-top:4px;padding-inline-end:44px}html.bf-head #ba_band.bk-headed .ba-reg{order:1}html.bf-head #ba_band.bk-headed .bv-slot{order:2}html.bf-head #ba_band.bk-headed .ba-tools{order:3;margin-inline-start:auto}' +
    'html.bf-head .bk-headline{display:flex;flex:1 1 auto;min-width:0;align-items:baseline;gap:0 12px;flex-wrap:nowrap;overflow:hidden;white-space:nowrap}' +
    'html.bf-head .bk-headline b{font-size:16px}html.bf-head .bk-headline [data-testid=bk-head-fig]{font-size:14px;font-weight:600;white-space:nowrap}' +
    'html.bf-head .bk-headline [data-testid=bk-head-period],html.bf-head .bk-headline [data-testid=bk-head-basis]{font-size:12.5px;color:var(--grey);white-space:nowrap}' +
    'html.bf-head #ba_band.bk-headed #ba_back .ba-back-txt{font-size:0}html.bf-head #ba_band.bk-headed #ba_back .ba-arr{font-size:16px;margin:0}' +
    'html.bf-head #ba_band.bk-headed .ba-reg{font-size:0;border:0;padding:0 4px;cursor:pointer;min-height:28px}html.bf-head #ba_band.bk-headed .ba-reg::after{content:"ⓘ";font-size:15px}' +
    'html.bf-head .bk-facts{position:absolute;inset-inline-end:0;top:100%;z-index:20;background:var(--card,#fffdf8);border:1px solid var(--line-3,#d8ccb0);border-radius:8px;padding:8px 10px;font-size:13px;max-width:min(420px,90vw)}' +
    'html.bf-head body.bk-head-on #bk_body [data-testid=bs-net]{display:none}' +
    /* a ledger's name and figure are said in the line: its own title and figures chip go */
    'html.bf-head body.bk-head-on #bk_body .cbl-title:has([data-testid=lg-sum]) h1,html.bf-head body.bk-head-on #bk_body [data-testid=lg-sum]{display:none}' +
    /* the profit and loss with dates typed: one row; the date boxes are smaller and the range line, which then says only the currency, goes */
    '@media (min-width:701px){html.bf-head body.bk-head-on #bk_body [data-testid=pl-bar]:has(input[type=date]){flex-wrap:nowrap!important}' +
    'html.bf-head body.bk-head-on #bk_body [data-testid=pl-bar] input[type=date]{flex:0 0 8.6em;width:8.6em;min-width:0}html.bf-head body.bk-head-on #bk_body [data-testid=pl-bar]:has(input[type=date]) select{flex:0 1 auto;min-width:0}' +
    'html.bf-head body.bk-head-on #bk_body [data-testid=pl-bar]:has(input[type=date]) [data-testid=pl-range]{display:none}}' +
    /* the date's arrows and the lifted balance sheet bar keep the look they have on the page */
    'html.bf-head #ba_band.bk-one .bv-slot button{background:var(--surface);color:var(--ink);border:1px solid var(--line-3);border-radius:9px;min-height:30px;height:30px;padding:0 9px}html.bf-head #ba_band.bk-one .bv-slot button:disabled{opacity:.45}' +
    'html.bf-head #ba_band.bk-one [data-testid=bs-bar]{display:flex;flex-wrap:nowrap;gap:4px;margin:0;align-items:center}html.bf-head #ba_band.bk-one [data-testid=bs-range],html.bf-head #ba_band.bk-one [data-testid=bs-balanced]{display:none}' +
    'html.bf-head #ba_band.bk-one [data-testid=bs-bar] select{width:auto!important;min-height:30px;height:30px;padding-block:0}' +
    'html.bf-head #ba_band.bk-headed #ba_back{min-height:28px;height:30px;padding:0 9px}' +
    /* the trial balance in one line */
    '@media (min-width:701px){html.bf-head #ba_band.bk-one{gap:0 8px;margin-bottom:7px!important}html.bf-head #ba_band.bk-one .bk-headline{flex:0 0 auto;gap:0 8px}html.bf-head #ba_band.bk-one .ba-reg{display:none}' +
    'html.bf-head #ba_band.bk-one .bv-slot{display:flex;flex:1 1 0;min-width:0;align-items:center;justify-content:flex-start}html.bf-head #ba_band.bk-one .tb-line{flex-wrap:nowrap!important;gap:4px!important}' +
    'html.bf-head #ba_band.bk-one .tb-line button{min-height:30px;height:30px;padding:0 9px}html.bf-head #ba_band.bk-one .tb-line select{min-height:30px;height:30px;padding-block:0;flex:0 0 auto;width:auto!important;max-width:none!important}html.bf-head #ba_band.bk-one #tb_asof{min-width:13.5em}' +
    'html.bf-head #ba_band.bk-one #tb_only:disabled{display:none}html.bf-head #ba_band.bk-one:has(#tb_only:not(:disabled)) .tb-line{flex-wrap:wrap!important}' +
    'html.bf-head body.bk-head-on #bk_body .supacts:has([data-testid=tb-heading]){display:none!important}' +
    'html.bf-head body.bk-head-on #bk_body .bk-under{order:2;display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding-top:6px}html.bf-head body.bk-head-on #bk_body .bk-under .bv-bankline{margin:0}' +
    'html.bf-head body.bk-head-on #bk_body .bk-under .bk-basis{min-height:30px;border:0;background:none;padding:0;font-size:12.5px;color:var(--grey)}html.bf-head body.bk-head-on #bk_body .bk-under #tb_export{margin-inline-start:auto;order:9;width:auto}}' +
    'html.bf-head .bk-headline .bk-pill{border:1px solid;border-radius:999px;padding:1px 9px;font-size:13px}html.bf-head .bk-headline .bk-pill.ok{color:var(--ok-2);border-color:var(--ok-2)}html.bf-head .bk-headline .bk-pill.bad{color:var(--red-i);border-color:var(--red-i)}' +
    /* LW25-29: the trial balance's own names sit on the line of their code and amounts */
    'html.bf-head body.bk-head-on #bk_body:has([data-testid=tb-heading]) .bktab td{vertical-align:baseline}';

  function words(text) { return typeof root.tx === 'function' ? root.tx(text) : text; }
  /** is the new head on for this device and this seat */
  function on() {
    return typeof root.bookForm === 'function' && root.bookForm('head') && !!root.CBBooksActing && root.CBBooksActing.isFirm();
  }
  function find(testId) { return doc.querySelector('#bk_body [data-testid="' + testId + '"]'); }
  function textOf(node) { return node ? String(node.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  /** the days a period bar's range text names: its first part with a day in it that is not the comparison */
  function daysOf(testId) {
    var parts = textOf(find(testId)).split(' · ');
    return parts.filter(function (part) { return /\d/.test(part) && part.indexOf(words('against')) !== 0; })[0] || '';
  }
  /** the trial balance: ONE pill with its own debit total while its chip says it balances, else both totals in words; the date box says the day, the column heads the currency */
  function tbHead(heading) {
    var chip = heading.parentNode.querySelector('.tag, span:last-child');
    var debit = textOf(find('tb-dr'));
    var balanced = textOf(chip).indexOf('✓') === 0;
    var figure = balanced ? '✓ ' + debit + ' ' + words('both sides') : textOf(chip) + ': ' + debit + ' Dr, ' + textOf(find('tb-cr')) + ' Cr';
    return { figure: debit ? figure : '', tone: balanced ? 'ok' : 'bad', oneLine: true, bar: '[data-testid="tb-line"]' };
  }
  /** the profit and loss: the words and figure of its own bottom row */
  function plHead() {
    var row = find('pl-profit');
    var figure = row ? textOf(row.querySelector('[data-testid="pl-total-profit"]')) : '';
    return { figure: figure ? textOf(row.querySelector('td')) + ' ' + figure : '', period: daysOf('pl-range') };
  }
  /** the balance sheet: its net assets words as the pill, green while its own chip says it balances; with a day picked from the list its bar joins the line */
  function bsHead() {
    var line = find('bs-net');
    var chip = textOf(find('bs-balanced'));
    var oneLine = !onBody('[data-testid="bs-bar"] input[type="date"]');
    return { figure: textOf(line && line.querySelector('b')) || chip, tone: chip.indexOf('✓') === 0 ? 'ok' : 'bad', period: daysOf('bs-range'), oneLine: oneLine, bar: '[data-testid="bs-bar"]' };
  }
  /** one ledger: the title, the closing part of the figures chip and the period chip of the SAME head box */
  function ledgerHead(sum) {
    var box = (sum.closest && sum.closest('.cbl-title')) || sum.parentNode;
    var parts = textOf(sum).split(' · ');
    return { name: textOf(box.querySelector('h1')), figure: parts[parts.length - 1], period: '' }; /* the period chip stays below: it is the control */
  }
  /** the basis in words, read from the band's own registration facts (app/tax-registration.js): an accountant must see cash or accrual without a press */
  function basisOf(band) {
    var chip = band.querySelector('.ba-reg');
    var said = ((chip && chip.getAttribute('title')) || '').split(' · ');
    var known = [words('cash basis'), words('accrual basis'), words('basis not known')];
    return said.filter(function (part) { return known.indexOf(part) >= 0; })[0] || '';
  }
  /** the currency code of the client's books, kept in the line so a printed or shared screen carries it */
  function currencyCode() {
    return (typeof root.CBBooksActing.current === 'function' && (root.CBBooksActing.current() || {}).currency) || '';
  }
  /** the client being worked in */
  function storeOf() {
    var seat = typeof root.CBBooksActing.current === 'function' && root.CBBooksActing.current();
    return (seat && seat.store) || { name: words('the client') };
  }
  /** where the line has no room, the key figure gives way (the page still shows it); the basis and the currency stay */
  function makeRoom(line) {
    var figure = line.querySelector && line.querySelector('[data-testid="bk-head-fig"]');
    if (!figure) return;
    figure.style.display = '';
    if (line.scrollWidth > line.clientWidth) figure.style.display = 'none';
  }
  function span(testId, text, tip) { return '<span data-testid="' + testId + '"' + (tip ? ' title="' + escape(tip) + '"' : '') + '>' + escape(text) + '</span>'; }
  /** what the page on screen says about itself; null = not one of the statement pages */
  function read() {
    var sum = find('lg-sum');
    if (sum) return ledgerHead(sum);
    var heading = find('tb-heading');
    if (heading) return tbHead(heading);
    if (find('pl-bar')) return plHead();
    return find('bs-table') ? bsHead() : null;
  }
  function onBody(selector) { return doc.querySelector('#bk_body ' + selector); }
  /** a phone keeps its own rows */
  function isWide() { return typeof root.matchMedia !== 'function' || root.matchMedia('(min-width:701px)').matches; }
  function move(node, target) { if (node && target && node.parentNode !== target) target.appendChild(node); }
  /** the page's own controls stand in the band's slot for the period control; the pane (.bk-scroll) stays where it is */
  var LIFTED = '[data-testid="tb-line"],[data-testid="bs-bar"]';
  function picksUp(band, bar) {
    var slot = band.querySelector('.bv-slot');
    var fresh = onBody(bar);
    if (!slot || !fresh) return;
    picksGone(band);
    slot.appendChild(fresh);
  }
  function picksGone(band) {
    var slot = band.querySelector('.bv-slot');
    var stale = slot && slot.querySelector(LIFTED);
    if (stale) stale.remove();
  }
  /** the line UNDER the table: the basis in words (a press opens the registration facts), the bank sign-off, Export at the right end */
  function lineUnder(band) {
    var bank = onBody('.bv-bankline'), foot = onBody('.bk-tb-foot');
    var next = bank || foot || onBody('#bs_chart');
    var under = onBody('[data-testid="bk-head-under"]');
    if (!under) {
      if (!next) return;
      under = doc.createElement('div');
      under.className = 'bk-under';
      under.setAttribute('data-testid', 'bk-head-under');
      var basis = doc.createElement('button');
      basis.setAttribute('type', 'button');
      basis.className = 'bk-basis';
      basis.setAttribute('data-testid', 'bk-head-basis');
      basis.addEventListener('click', function () { basis.textContent = basis.getAttribute(basis.textContent === basis.getAttribute('data-short') ? 'data-full' : 'data-short'); });
      under.appendChild(basis);
      next.parentNode.insertBefore(under, next);
    }
    sayBasis(band, under.querySelector('[data-testid="bk-head-basis"]'));
    move(onBody('.bv-bankline'), under);
    move(onBody('#tb_export'), under);
  }
  /** the basis words on the button; its press shows the whole registration line in their place */
  function sayBasis(band, button) {
    var chip = band.querySelector('.ba-reg');
    var full = ((chip && chip.getAttribute('title')) || '').split(' · ').slice(0, -1).join(' · ');
    var said = basisOf(band);
    var short = said ? said + ' ⓘ' : 'ⓘ';
    if (!button || button.getAttribute('data-full') === full && button.getAttribute('data-short') === short) return;
    button.setAttribute('data-short', short);
    button.setAttribute('data-full', full || short);
    button.textContent = short;
  }
  /** the currency in the money columns' heads, once */
  function headCurrency(code) {
    var cells = code ? doc.querySelectorAll && doc.querySelectorAll('#bk_body table th.num') : null;
    Array.prototype.slice.call(cells || [], 0, 2).forEach(function (cell) {
      if (cell.textContent.indexOf('(' + code + ')') < 0) cell.textContent = cell.textContent.trim() + ' (' + code + ')';
    });
  }
  /** the way back: the arrow first in the line while headed, at its own place otherwise */
  function placeBack(line, headed) {
    var back = line.querySelector('#ba_back');
    if (!back) return;
    var tools = line.querySelector('.ba-tools');
    if (headed && line.firstChild !== back) {
      back.setAttribute('data-was-title', back.getAttribute('title') || '');
      back.setAttribute('title', words('Back to the client'));
      back.setAttribute('aria-label', words('Back to') + ' ' + storeOf().name);
      line.insertBefore(back, line.firstChild);
    } else if (!headed && tools && line.firstChild === back) {
      back.setAttribute('title', back.getAttribute('data-was-title') || '');
      back.removeAttribute('aria-label');
      tools.appendChild(back);
    }
  }
  function escape(text) { return String(text || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /** a press on the ⓘ of the headed line opens the registration facts under it; a second press closes them */
  function pressFacts(event) {
    var line = event.currentTarget;
    var chip = event.target.closest && event.target.closest('.ba-reg');
    var open = line.querySelector('.bk-facts');
    if (open) open.remove();
    if (!chip || open || !line.classList.contains('bk-headed')) return;
    var box = doc.createElement('div');
    box.className = 'bk-facts';
    box.setAttribute('data-testid', 'bk-facts');
    box.textContent = chip.getAttribute('title') || '';
    line.appendChild(box);
  }
  /** the line's own element, made once, before the period slot */
  function lineOf(band) {
    var line = band.querySelector('.bk-headline');
    if (line) return line;
    line = doc.createElement('span');
    line.className = 'bk-headline';
    line.setAttribute('data-testid', 'bk-head');
    band.insertBefore(line, band.querySelector('.bv-slot'));
    band.addEventListener('click', pressFacts);
    return line;
  }
  function headed(band, yes) {
    band.classList.toggle('bk-headed', yes);
    doc.body.classList.toggle('bk-head-on', yes);
    placeBack(band, yes);
  }
  /** draw, or take away, the line for the page on screen; writes only what changed (the watcher sees its own writes) */
  function paint() {
    var band = doc.getElementById('ba_band');
    if (!band || !on()) return;
    var info = read();
    if (!info || !info.oneLine) { picksGone(band); band.classList.remove('bk-one'); }
    if (!info) {
      if (band.classList.contains('bk-headed')) { var old = lineOf(band); old.textContent = ''; old.removeAttribute('data-said'); headed(band, false); }
      return;
    }
    var name = info.name || textOf(doc.getElementById('ba_screen'));
    var code = currencyCode();
    var html = '<b data-testid="bk-head-name">' + escape(name) + '</b>' + '<span data-testid="bk-head-fig"' + (info.tone ? ' class="bk-pill ' + info.tone + '"' : '') + '>' + escape(info.figure) + '</span>' +
      (info.oneLine ? '' : span('bk-head-period', [info.period, code].filter(Boolean).join(' · ')) + span('bk-head-basis', basisOf(band)));
    var line = lineOf(band);
    if (line.getAttribute('data-said') !== html) {
      line.setAttribute('data-said', html);
      line.innerHTML = html;
    }
    if (!band.classList.contains('bk-headed')) headed(band, true);
    if (info.oneLine && isWide()) oneLine(band, code, info.bar);
    else makeRoom(line);
  }
  /** a statement's top as ONE line */
  function oneLine(band, code, bar) {
    band.classList.add('bk-one');
    picksUp(band, bar);
    lineUnder(band);
    headCurrency(code);
  }
  /** watch the page: nothing at all unless this device has the part on */
  function start() {
    if (!doc || typeof root.bookForm !== 'function' || !root.bookForm('head') || typeof root.MutationObserver !== 'function') return false;
    var style = doc.createElement('style');
    style.id = 'bk-head-css';
    style.textContent = headCss;
    doc.head.appendChild(style);
    new root.MutationObserver(paint).observe(doc.body, { childList: true, subtree: true, characterData: true });
    return true;
  }
  root.CBBooksHead = { start: start, paint: paint, read: read };
  start();
})(typeof window !== 'undefined' ? window : globalThis);
