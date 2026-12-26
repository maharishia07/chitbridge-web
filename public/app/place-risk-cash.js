/* app/place-risk-cash.js — the Cash part of Risk & Compliance: its tile and its table, both from the cash forecast the page read (GET /cashflow) through CBRiskCash.
 * ID        LIB015
 * OWNER     cb-compliance
 * OWNS      the registration 'cash' (switch word "risk-cash"; this file is fetched only when the word is on, books-places.js)
 * CALLED BY app/books-places.js (fetch) · cap-books-risk.js through CBRiskParts (CBRiskParts.add; risk-parts.js is on the page before any part is fetched)
 * FLOW      word on ──▶ this file adds its part ──▶ tile and table from the page's 30-day read ──▶ a press on 60 or 90 reads that view and redraws the table only
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is worked out here)
 */
'use strict';
(function (root) {
  var read = function (cash) { return cash && !cash.failed ? cash : null; };
  /* 30 days is the page's own read; 60 and 90 are read here when asked, and hold until the page reads again */
  var VIEWS = [30, 60, 90], shown = { days: 30, cash: null, answer: null, ctx: null };

  /** the three views as buttons */
  function buttons(says) {
    return '<p class="rk-days">' + VIEWS.map(function (days) {
      return '<button type="button" class="optchip" data-rk-days="' + days + '" data-cbsid="BKS031-B11" aria-pressed="' + (days === shown.days) + '">' + says.esc(says.txf('{n} days', { n: days })) + '</button>';
    }).join('') + '</p>';
  }

  /** the same spell and the same lowest figure the table's head line says */
  function tile(ctx) {
    var cash = read(ctx.data), says = ctx.say;
    if (!cash) return { big: says.tx('Could not be read'), under: '', bad: false };
    var short = root.CBRiskCash.table(cash).short, lowest = cash.lowest || {};
    if (!short) return { big: says.tx('Nothing short'), under: says.txf('lowest {amount}', { amount: says.money(lowest.balance_minor) }), bad: false };
    return { big: says.txf('{amount} short', { amount: says.money(Math.abs(lowest.balance_minor)) }), under: says.txf('from {date}', { date: says.date(short.from) }), bad: true };
  }
  /** the table, what it does not count; or why there is none */
  function body(ctx) {
    var cash = read(ctx.data), says = ctx.say;
    var hint = function (words) { return '<p class="hint">' + says.esc(words) + '</p>'; };
    if (!cash) return hint((ctx.data && ctx.data.failed) || says.tx('The cash figures could not be read'));
    if (shown.answer !== ctx.answer) shown = { days: 30, cash: null, answer: ctx.answer, ctx: null };
    shown.ctx = ctx;
    return '<div data-rk-cash>' + inner(shown.cash || cash, says) + '</div>';
  }
  /** the balance day by day, above the table: How we are doing's own adapter (MC.cashPoints) through the one drawer (CBDraw.cashLine); nothing is worked out here */
  function chart(cash, writers) {
    if (!root.MC || !root.CBDraw || !root.CBDraw.cashLine || !(cash.series || []).length) return '';
    var deps = { tx: writers.tx, money: root.bkMoney, date: root.CBLocale.date, cur: cash.currency }, drawn = root.MC.cashPoints(cash, deps);
    var host = root.document && root.document.querySelector('.rk');
    var svg = root.CBDraw.cashLine(drawn.points, { width: Math.max(260, (host ? host.clientWidth : 640) - 34), height: 200, currency: cash.currency, id: 'rkcash', tid: 'rk-cashline', title: writers.tx('Cash day by day'), desc: root.MC.cashWords(cash, deps), startWords: drawn.startWords, endWords: drawn.endWords, lowestAt: drawn.lowestAt, lowestWords: drawn.lowestWords });
    return svg ? '<div class="rk-chart" data-testid="rk-chart">' + svg + '</div>' : '';
  }
  /** the buttons, the table of the view asked, what it does not count */
  function inner(cash, writers) {
    var left = cash.uncounted && cash.uncounted.words, hint = function (words) { return '<p class="hint">' + writers.esc(words) + '</p>'; };
    var pressable = writers;
    if (root.CBRiskOpen) {
      root.CBRiskOpen.keep(root.CBRiskCash.table(cash).rows, writers, shown.ctx.answer.summary.next);
      pressable = Object.assign({}, writers, { link: root.CBRiskOpen.link });
    }
    return buttons(writers) + chart(cash, writers) + root.CBRiskCash.html(cash, pressable) + (left ? hint(left) : '') + hint(writers.tx('Wages and super are counted only if entered as bills or entries that repeat.'));
  }
  /** one view asked: read it, then redraw the table only */
  async function view(days) {
    var asked = shown, writers = asked.ctx.say, box = root.document.querySelector('[data-rk-cash]');
    asked.days = days;
    try {
      var cash = days === 30 ? asked.ctx.data : await root.api('booksCashflow', { query: { days: String(days) } });
      if (asked !== shown || asked.days !== days) return;
      asked.cash = cash;
      if (box) box.innerHTML = inner(cash, writers);
    } catch (error) {
      console.warn('risk: cash view not read', error);
      if (box && asked === shown) box.insertAdjacentHTML('afterbegin', '<p class="hint">' + writers.esc(writers.tx('The cash figures could not be read')) + '</p>');
    }
  }
  if (root.document) {
    root.document.addEventListener('click', function (event) {
      var press = event.target.closest && event.target.closest('[data-rk-days]');
      if (press && shown.ctx) view(Number(press.getAttribute('data-rk-days')));
    });
  }

  /** what the bank statement leaves unexplained, a line per currency, as the server gave it from the Bank page's own read */
  function bankLines(ctx) {
    var bank = ctx.kind.bank, says = ctx.say;
    if (!bank) return '';
    var line = function (words) { return '<p class="rk-bank" data-testid="rk-bank">' + words + '</p>'; };
    if (bank.state === 'failed') return line(says.esc(says.tx('The bank difference could not be read')));
    if (!bank.lines.length) return bank.signed_off ? '' : line(says.esc(bank.words ? says.tx(bank.words) : says.tx('Bank difference not looked at: no bank statement has been signed off')));
    return bank.lines.map(function (one) {
      var amount = one.unexplained_minor === null ? says.tx('the figure cannot be worked out, a later statement changed it') : bkMoney(Number(one.unexplained_minor), one.currency);
      var upTo = one.to ? ' · ' + says.txf('statement up to {date}', { date: says.date(one.to) }) : '';
      return line('<b>' + says.esc(says.tx('Bank difference not explained')) + '</b> ' + says.esc(amount + upTo) + ' · <a data-cbsid="BKS031-B15" href="/accounts.html#bank" target="_blank" rel="noopener">' + says.esc(says.tx('Open Bank')) + '</a>');
    }).join('');
  }

  root.CBRiskParts.add({ key: 'cash', order: 2, title: 'Cash', tile: tile, body: body, above: function (ctx) { return bankLines(ctx) + (root.CBRiskDues ? root.CBRiskDues.html('supplier', ctx) : ''); } });
})(typeof window !== 'undefined' ? window : globalThis);
