/* app/place-risk-cash.js — the Cash part of Risk & Compliance: its tile and its table, both from the cash forecast the page read (GET /cashflow) through CBRiskCash.
 * ID        LIB015
 * OWNER     cb-compliance
 * OWNS      the registration 'cash' (switch word risk-cash; this file is fetched only when the word is on, books-places.js)
 * CALLED BY app/books-places.js (fetch) · cap-books-risk.js through CBRiskParts (the registration waits in CBRiskQueue until risk-parts.js loads)
 * FLOW      word on ──▶ this file waits in CBRiskQueue ──▶ tile and table from the page's 30-day read ──▶ a press on 60 or 90 reads that view and redraws the table only
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is worked out here)
 */
'use strict';
(function (root) {
  var read = function (cash) { return cash && !cash.failed ? cash : null; };
  /* 30 days is the page's own read; 60 and 90 are read here when asked, and hold until the page reads again */
  var VIEWS = [30, 60, 90], shown = { days: 30, cash: null, answer: null, ctx: null };

  /** the three views as buttons */
  function buttons(say) {
    return '<p class="rk-days">' + VIEWS.map(function (days) {
      return '<button type="button" class="optchip" data-rk-days="' + days + '" data-cbsid="BKS031-B11" aria-pressed="' + (days === shown.days) + '">' + say.esc(say.txf('{n} days', { n: days })) + '</button>';
    }).join('') + '</p>';
  }

  /** the same spell and the same lowest figure the table's head line says */
  function tile(ctx) {
    var cash = read(ctx.data), say = ctx.say;
    if (!cash) return { big: say.tx('Could not be read'), under: '', bad: false };
    var short = root.CBRiskCash.table(cash).short, lowest = cash.lowest || {};
    if (!short) return { big: say.tx('Nothing short'), under: say.txf('lowest {amount}', { amount: say.money(lowest.balance_minor) }), bad: false };
    return { big: say.txf('{amount} short', { amount: say.money(Math.abs(lowest.balance_minor)) }), under: say.txf('from {date}', { date: say.date(short.from) }), bad: true };
  }
  /** the table, what it does not count; or why there is none */
  function body(ctx) {
    var cash = read(ctx.data), say = ctx.say;
    var hint = function (words) { return '<p class="hint">' + say.esc(words) + '</p>'; };
    if (!cash) return hint((ctx.data && ctx.data.failed) || say.tx('The cash figures could not be read'));
    if (shown.answer !== ctx.answer) shown = { days: 30, cash: null, answer: ctx.answer, ctx: null };
    shown.ctx = ctx;
    return '<div data-rk-cash>' + inner(shown.cash || cash, say) + '</div>';
  }
  /** the buttons, the table of the view asked, what it does not count */
  function inner(cash, writers) {
    var left = cash.uncounted && cash.uncounted.words, hint = function (words) { return '<p class="hint">' + writers.esc(words) + '</p>'; };
    var pressable = writers;
    if (root.CBRiskOpen) {
      root.CBRiskOpen.keep(root.CBRiskCash.table(cash).rows, writers, shown.ctx.answer.summary.next);
      pressable = Object.assign({}, writers, { link: root.CBRiskOpen.link });
    }
    return buttons(writers) + root.CBRiskCash.html(cash, pressable) + (left ? hint(left) : '') + hint(writers.tx('Wages and super are counted only if entered as bills or entries that repeat.'));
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

  (root.CBRiskQueue = root.CBRiskQueue || []).push({ key: 'cash', order: 2, title: 'Cash', tile: tile, body: body });
})(typeof window !== 'undefined' ? window : globalThis);
