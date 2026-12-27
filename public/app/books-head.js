/* app/books-head.js — THE ONE LINE at the top of a statement page in a firm seat (the owner, 25 Dec 2026), behind the part 'head' of the books switch (app/books-form.js).
 * OWNS      the line in the acting band (back arrow, page name, the key figure, the period) of the trial balance, profit and loss and balance sheet (a ledger and the Day book stay as they were) · which page is on screen · the press on the ⓘ that opens the registration facts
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
    'html.bf-head #ba_band.bk-headed{align-items:center}html.bf-head #ba_band.bk-headed .ba-reg{display:none}html.bf-head #ba_band.bk-headed .ba-crumbs,html.bf-head #ba_band.bk-headed .ba-acting,html.bf-head #ba_band.bk-headed .bv-slot:empty{display:none}' +
    'html.bf-head #ba_band.bk-headed{position:relative;margin-top:4px;padding-inline-end:44px}html.bf-head #ba_band.bk-headed .bv-slot{order:2}html.bf-head #ba_band.bk-headed .ba-tools{order:3;margin-inline-start:auto}' +
    'html.bf-head .bk-headline{display:flex;flex:1 1 auto;min-width:0;align-items:center;gap:0 12px;flex-wrap:nowrap;overflow:hidden;white-space:nowrap}' +
    'html.bf-head .bk-headline b{font-size:16px}html.bf-head .bk-headline [data-testid=bk-head-fig]{font-size:14px;font-weight:600;white-space:nowrap}' +
    'html.bf-head .bk-headline [data-testid=bk-head-period],html.bf-head .bk-headline [data-testid=bk-head-basis]{font-size:12.5px;color:var(--grey);white-space:nowrap}' +
    'html.bf-head #ba_band.bk-headed #ba_back .ba-back-txt{font-size:0}html.bf-head #ba_band.bk-headed #ba_back .ba-arr{font-size:16px;margin:0}' +
    'html.bf-head .bk-headline [data-testid=bk-head-reg]{border:0;background:none;padding:0 6px;min-height:30px;min-width:30px;font-size:15px;color:var(--grey);cursor:pointer}html.bf-head .bk-headline [data-testid=bk-head-client]{font-size:13px;font-weight:600}' +
    'html.bf-head .bk-facts{position:absolute;inset-inline-end:0;top:100%;z-index:20;background:var(--card,#fffdf8);border:1px solid var(--line-3,#d8ccb0);border-radius:8px;padding:8px 10px;font-size:13px;max-width:min(420px,90vw)}' +
    'html.bf-head body.bk-head-on #bk_body [data-testid=bs-net]{display:none}html.bf-head #ba_band.bk-headed .bv-ro{order:1}' + /* "read only" stands behind the page's name */
    /* the profit and loss with dates typed: one row; the date boxes are smaller and the range line, which then says only the currency, goes */
    '@media (min-width:701px){html.bf-head body.bk-head-on #bk_body [data-testid=pl-bar]:has(input[data-cbdate]){flex-wrap:nowrap!important}' +
    'html.bf-head body.bk-head-on #bk_body [data-testid=pl-bar] input[data-cbdate]{flex:0 0 8em;width:8em;min-width:0}html.bf-head body.bk-head-on #bk_body [data-testid=pl-bar]:has(input[data-cbdate]) select{flex:0 1 auto;min-width:0}' +
    'html.bf-head body.bk-head-on #bk_body [data-testid=pl-bar]:has(input[data-cbdate]) [data-testid=pl-range]{display:none}}' +
    /* the date's arrows and the lifted balance sheet bar keep the look they have on the page */
    'html.bf-head #ba_band.bk-one .bv-slot button{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:9px;min-height:30px;height:30px;padding:0 9px}html.bf-head #ba_band.bk-one .bv-slot button:disabled{opacity:.45}' +
    'html.bf-head #ba_band.bk-one [data-testid=bs-bar]{display:flex;flex-wrap:nowrap;gap:4px;margin:0!important;align-items:center}html.bf-head #ba_band.bk-one [data-testid=bs-range],html.bf-head #ba_band.bk-one [data-testid=bs-balanced]{display:none}' +
    'html.bf-head #ba_band.bk-one [data-testid=bs-bar] select{width:auto!important;min-height:30px;height:30px;padding-block:0}' +
    'html.bf-head #ba_band.bk-headed #ba_back{display:inline-flex;align-items:center;min-height:28px;height:30px;padding:0 9px}' +
    /* the trial balance in one line */
    '@media (min-width:701px){html.bf-head #ba_band.bk-one{gap:0 8px;margin-bottom:7px!important}html.bf-head #ba_band.bk-one .bk-headline{flex:0 0 auto;gap:0 8px}html.bf-head #ba_band.bk-one .ba-reg{display:none}' +
    'html.bf-head #ba_band.bk-one .bv-slot{display:flex;flex:1 1 0;min-width:0;align-items:center;justify-content:flex-start}html.bf-head #ba_band.bk-one .tb-line{flex-wrap:nowrap!important;gap:4px!important}' +
    'html.bf-head #ba_band.bk-one .tb-line button{min-height:30px;height:30px;padding:0 9px}html.bf-head #ba_band.bk-one .tb-line select{min-height:30px;height:30px;padding-block:0;flex:0 0 auto;width:auto!important;max-width:none!important}html.bf-head #ba_band.bk-one #tb_asof{min-width:13.5em}' +
    'html.bf-head #ba_band.bk-one #tb_only:disabled{display:none}html.bf-head #ba_band.bk-one:has(.bk-pill.bad){flex-wrap:wrap!important}html.bf-head #ba_band.bk-one:has(.bk-pill.bad) .bv-slot{flex:1 1 100%;order:9}html.bf-head #ba_band.bk-one:has(#tb_only:not(:disabled)) .tb-line{flex-wrap:wrap!important}' +
    'html.bf-head body.bk-head-on #bk_body .supacts:has([data-testid=tb-heading]){display:none!important}' +
    'html.bf-head body.bk-head-on #bk_body .bk-under{order:2;display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding-top:6px}html.bf-head body.bk-head-on #bk_body .bk-under .bv-bankline{margin:0}' +
    'html.bf-head body.bk-head-on #bk_body .bk-under .bk-basis{min-height:30px;border:0;background:none;padding:0;font-size:12.5px;color:var(--grey)}html.bf-head body.bk-head-on #bk_body .bk-under #tb_export{margin-inline-start:auto;order:9;width:auto}}' +
    'html.bf-head .bk-headline .bk-pill{border:1px solid;border-radius:999px;padding:1px 9px;font-size:13px}html.bf-head .bk-headline .bk-pill.ok{color:var(--ok-2);border-color:var(--ok-2)}html.bf-head .bk-headline .bk-pill.warn{color:var(--warn-2);border-color:var(--warn-2)}html.bf-head .bk-headline .bk-pill.bad{color:var(--red-i);border-color:var(--red-i)}' +
    /* the focus button stands level with the one line; the comparison says its words in full */
    '@media (min-width:701px){html.bf-head body.bk-head-on .fp-btn{margin-top:-7px;min-height:30px}html.bf-head body.bk-head-on:has(#bk_body [data-testid=pl-bar]) .fp-btn{margin-top:4px}html.bf-head body.bk-head-on #bk_body [data-testid=pl-bar] [data-testid=pl_cmp]{flex:0 0 auto!important}}' +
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
    var chip = find('tb-balanced');
    var debit = textOf(find('tb-dr'));
    var balanced = textOf(chip).indexOf('✓') === 0;
    var figure = balanced ? '✓ ' + debit + ' ' + words('both sides') : textOf(chip) + ': ' + debit + ' Dr, ' + textOf(find('tb-cr')) + ' Cr';
    return { figure: debit ? figure : '', tone: balanced ? 'ok' : 'bad', oneLine: true, bar: '[data-testid="tb-line"]' };
  }
  /** the profit and loss: the words and figure of its own bottom row */
  function plHead() {
    var row = find('pl-profit');
    var figure = row ? textOf(row.querySelector('[data-testid="pl-total-profit"]')) : '';
    var word = figure ? textOf(row.querySelector('td')) : '';
    return { figure: figure && !find('plm-income') /* the three figures on the page say it */ ? word + ' ' + figure : '', tone: word === words('Loss') ? 'bad' : 'ok', period: daysOf('pl-range') };
  }
  /** a part of the page's own bar, on the page or already lifted into the band */
  function findHere(testId) { return find(testId) || doc.querySelector('#ba_band [data-testid="' + testId + '"]'); }
  /** amber where the page's chip is amber (the net assets do not agree), red for a sheet that does not balance or negative net assets */
  function sheetTone(chip, balanced) {
    var line = find('bs-net');
    if (!balanced || line && line.classList.contains('bad')) return 'bad';
    return String(chip && chip.getAttribute('style') || '').indexOf('warn') >= 0 ? 'warn' : 'ok';
  }
  /** the balance sheet: its net assets words as the pill, with the chip's own words when it does not balance */
  function bsHead() {
    var line = find('bs-net'), chip = findHere('bs-balanced');
    var net = textOf(line && line.querySelector('b'));
    var balanced = textOf(chip).indexOf('✓') === 0;
    var figure = balanced || !chip ? net : [textOf(chip), net].filter(Boolean).join(': ');
    var oneLine = !onBody('[data-testid="bs-bar"] input[data-cbdate]');
    return { figure: find('bs-cards') ? '' /* the three figures on the page say it, and any fault under them */ : figure, tone: sheetTone(chip, balanced), period: daysOf('bs-range'), oneLine: oneLine, bar: '[data-testid="bs-bar"]' };
  }
  /** the picked word ("Today") carries its day, as the trial balance's picker does, unless the column heads already say the date */
  function sayDay() {
    var pick = doc.querySelector('[data-testid="bs_pick"]');
    var chosen = pick && pick.options && pick.options[pick.selectedIndex];
    var head = find('bs-table') && find('bs-table').querySelector('th.num');
    var day = textOf(findHere('bs-range')).split(' · ')[0].replace(words('as at') + ' ', '');
    if (chosen && day && !/\d/.test(chosen.textContent) && !/\d/.test(textOf(head))) chosen.textContent = chosen.textContent + ', ' + day;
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
  function span(testId, text, tip) { return '<span data-testid="' + testId + '"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + esc(text) + '</span>'; }
  /** what the page on screen says about itself; null = not one of the statement pages */
  function read() {
    var heading = find('tb-heading');
    if (heading) return tbHead(heading);
    if (find('tb-balanced')) return { figure: '', tone: '', oneLine: false, period: '' }; /* the new trial balance says its balance and day in its own row: the line gives the one way back and the name */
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
    fresh.bkHome = fresh.parentNode;
    slot.appendChild(fresh);
  }
  function lifted(band) {
    var slot = band.querySelector('.bv-slot');
    return slot && slot.querySelector(LIFTED);
  }
  function picksGone(band) {
    var stale = lifted(band);
    if (stale) stale.remove();
  }
  /** back to the top of its own page (a narrowed window): nothing is lost */
  function picksBack(band) {
    var node = lifted(band);
    if (node && node.bkHome) node.bkHome.insertBefore(node, node.bkHome.firstChild);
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
      basis.setAttribute('data-cbsid', 'BKS032-B01');
      basis.setAttribute('aria-expanded', 'false');
      basis.addEventListener('click', function () { openBasis(basis); });
      under.appendChild(basis);
      next.parentNode.insertBefore(under, next);
    }
    sayBasis(band, under.querySelector('[data-testid="bk-head-basis"]'));
    move(onBody('.bv-bankline'), under);
    move(onBody('[data-testid="stmt-tools"]'), under);
  }
  /** a press shows the whole registration line in place of the basis words; a second press folds it again */
  function openBasis(button) {
    var open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    button.textContent = button.getAttribute(open ? 'data-full' : 'data-short');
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
    button.setAttribute('aria-label', [words('Tax registration'), said || words('basis not known')].join(': '));
    button.setAttribute('aria-expanded', 'false');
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
  /** a press on the line's ⓘ button opens the registration facts under it; a second press closes them */
  function pressFacts(event) {
    var line = event.currentTarget;
    var button = event.target.closest && event.target.closest('[data-testid="bk-head-reg"]');
    var open = line.querySelector('.bk-facts');
    if (open) open.remove();
    if (!button) return;
    button.setAttribute('aria-expanded', String(!open));
    if (open) return;
    var chip = line.querySelector('.ba-reg');
    var box = doc.createElement('div');
    box.className = 'bk-facts';
    box.setAttribute('data-testid', 'bk-facts');
    box.textContent = chip && chip.getAttribute('title') || '';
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
  /** the client's name, only when the band at the top is not showing it */
  function clientHTML() {
    var badge = doc.querySelector('[data-testid="shell-working"]');
    return badge && badge.offsetParent !== null ? '' : span('bk-head-client', storeOf().name);
  }
  /** the line's ⓘ, a button, where the page's two rows leave the basis in the line */
  function regHTML(band) {
    return band.querySelector('.ba-reg') ? '<button type="button" data-cbsid="BKS032-B02" data-testid="bk-head-reg" aria-expanded="false" aria-label="' + esc(words('Tax registration')) + '" title="' + esc(words('Tax registration')) + '">ⓘ</button>' : '';
  }
  /** the head line's words: the page's name, its figure as a pill (none without a figure), and for a page of two rows the period and basis */
  function headHTML(band, info, code) {
    var pill = info.tone ? ' class="bk-pill ' + info.tone + '"' : '';
    var figure = info.figure ? '<span data-testid="bk-head-fig"' + pill + '>' + esc(info.figure) + '</span>' : '';
    var rest = info.oneLine ? '' : span('bk-head-period', [info.period, code].filter(Boolean).join(' · ')) + span('bk-head-basis', basisOf(band)) + regHTML(band);
    return clientHTML() + '<b role="heading" aria-level="2" data-testid="bk-head-name">' + esc(textOf(doc.getElementById('ba_screen'))) + '</b>' + figure + rest;
  }
  /** the page says nothing (not a statement, or still loading): the band is as it was */
  function unhead(band) {
    if (!band.classList.contains('bk-headed')) return;
    var old = lineOf(band);
    old.textContent = '';
    old.removeAttribute('data-said');
    headed(band, false);
  }
  /** the line is written again only when its words change */
  function writeLine(line, html) {
    if (line.getAttribute('data-said') === html) return;
    line.setAttribute('data-said', html);
    line.innerHTML = html;
  }
  /** draw, or take away, the line for the page on screen; writes only what changed (the watcher sees its own writes) */
  function paint() {
    var band = doc.getElementById('ba_band');
    if (!band || !on()) return;
    if (!isWide()) return narrow(band);
    var info = read();
    if (!info || !info.oneLine) { picksGone(band); band.classList.remove('bk-one'); }
    if (!info) return unhead(band);
    var code = currencyCode();
    var line = lineOf(band);
    writeLine(line, headHTML(band, info, code));
    if (!band.classList.contains('bk-headed')) headed(band, true);
    if (info.oneLine) oneLine(band, code, info.bar);
    else makeRoom(line);
  }
  /** under 701 px the page keeps its own rows */
  function narrow(band) {
    picksBack(band);
    band.classList.remove('bk-one');
    unhead(band);
  }
  /** a statement's top as ONE line */
  function oneLine(band, code, bar) {
    band.classList.add('bk-one');
    picksUp(band, bar);
    sayDay();
    lineUnder(band);
    headCurrency(code);
  }
  /** a window narrowed or widened repaints nothing by itself (ACC-561) */
  function watchWidth() {
    var wide = typeof root.matchMedia === 'function' && root.matchMedia('(min-width:701px)');
    if (wide && wide.addEventListener) wide.addEventListener('change', paint);
  }
  /** watch the page: nothing at all unless this device has the part on */
  function start() {
    if (!doc || typeof root.bookForm !== 'function' || !root.bookForm('head') || typeof root.MutationObserver !== 'function') return false;
    var style = doc.createElement('style');
    style.id = 'bk-head-css';
    style.textContent = headCss;
    doc.head.appendChild(style);
    new root.MutationObserver(paint).observe(doc.body, { childList: true, subtree: true, characterData: true });
    watchWidth();
    return true;
  }
  root.CBBooksHead = { start: start, paint: paint, read: read };
  start();
})(typeof window !== 'undefined' ? window : globalThis);
