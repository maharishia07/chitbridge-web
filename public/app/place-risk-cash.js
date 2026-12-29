/* app/place-risk-cash.js — the Cash part of Risk & Compliance: its tile and its table, both from the cash forecast the page read (GET /cashflow) through CBRiskCash.
 * ID        LIB015
 * OWNER     cb-compliance
 * OWNS      the registration 'cash' (switch word "risk-cash"; this file is fetched only when the word is on, books-places.js)
 * CALLED BY app/books-places.js (fetch) · cap-books-risk.js through CBRiskParts (CBRiskParts.add; risk-parts.js is on the page before any part is fetched)
 * FLOW      word on ──▶ this file adds its part ──▶ tile and table from the page's 30-day read ──▶ the box of days reads 60 or 90 and paints again; Curve shows the same days as a line
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is worked out here)
 */
'use strict';
(function (root) {
  var read = function (cash) { return cash && !cash.failed ? cash : null; };
  /* 30 days is the page's own read; 60 and 90 are read here when asked, and hold until the page reads again */
  var VIEWS = [30, 60, 90], shown = { days: 30, cash: null, answer: null, ctx: null, curve: false, failed: false };

  /** one small box: its choices as [value, words] */
  function box(name, label, choices, chosen, says) {
    return '<select class="inp" data-testid="rk-' + name + '" data-rk-box="' + name + '" data-cbsid="BKS031-B11" aria-label="' + says.esc(says.tx(label)) + '">' + choices.map(function (one) {
      return '<option value="' + one[0] + '"' + (String(one[0]) === String(chosen) ? ' selected' : '') + '>' + says.esc(one[1]) + '</option>';
    }).join('') + '</select>';
  }
  /** a new answer of the page starts again at 30 days; the card's head is drawn before its body, so both ask here */
  function fresh(ctx) {
    if (shown.answer !== ctx.answer) shown = { days: 30, cash: null, answer: ctx.answer, ctx: null, curve: shown.curve, failed: false };
    shown.ctx = ctx;
  }
  /** the title is the box of days; beside it, table or curve */
  function head(ctx) {
    var says = ctx.say;
    fresh(ctx);
    var days = VIEWS.map(function (n) { return [n, says.txf('The next {n} days', { n: n })]; });
    var forms = [['table', says.tx('Table')], ['curve', says.tx('Curve')]];
    return { title: '', box: box('days', 'Days ahead', days, shown.days, says) + box('view', 'Table or curve', forms, shown.curve ? 'curve' : 'table', says) };
  }
  /** the same spell and the same lowest figure the table's head line says */
  function tile(ctx) {
    var cash = read(ctx.data), says = ctx.say;
    if (!cash) return { big: says.tx('Could not be read'), under: '', bad: false };
    var short = root.CBRiskCash.table(cash).short, lowest = cash.lowest || {};
    if (!short) return { big: says.tx('Nothing short'), under: says.txf('lowest {amount}', { amount: says.money(lowest.balance_minor) }), bad: false };
    return { big: says.txf('{amount} short', { amount: says.money(Math.abs(lowest.balance_minor)) }), under: says.txf('from {date}', { date: says.date(short.from) }), bad: true };
  }
  /** the table or the curve, one sentence about what is not counted; or why there is none */
  function body(ctx) {
    var cash = read(ctx.data), says = ctx.say;
    if (!cash) return '<p class="hint">' + says.esc((ctx.data && ctx.data.failed) || says.tx('The cash figures could not be read')) + '</p>';
    fresh(ctx);
    var failed = shown.failed ? '<p class="hint">' + says.esc(says.tx('The cash figures could not be read')) + '</p>' : '';
    return failed + inner(shown.cash || cash, says) + bankLines(ctx);
  }
  /** what MC's adapters are given: the page's one text, money and date makers */
  function adapterDeps(cash, writers) { return { tx: writers.tx, money: root.bkMoney, date: root.CBLocale.date, cur: cash.currency }; }
  /** card or UPI money still on the way is not in the forecast, and is said in How we are doing's own words; '' when none */
  function onTheWay(cash, writers) { return root.MC ? root.MC.transitWords(cash, adapterDeps(cash, writers)) : ''; }
  /** the balance day by day, above the table: How we are doing's own adapter (MC.cashPoints) through the one drawer (CBDraw.cashLine); nothing is worked out here */
  function chart(cash, writers) {
    if (!root.MC || !root.CBDraw || !root.CBDraw.cashLine || !(cash.series || []).length) return '';
    var deps = adapterDeps(cash, writers), drawn = root.MC.cashPoints(cash, deps);
    var host = root.document && root.document.querySelector('.rk');
    var svg = root.CBDraw.cashLine(drawn.points, { width: Math.max(260, (host ? host.clientWidth : 640) - 34), height: 200, currency: cash.currency, id: 'rkcash', tid: 'rk-cashline', title: writers.tx('Cash day by day'), desc: root.MC.cashWords(cash, deps), startWords: drawn.startWords, endWords: drawn.endWords, lowestAt: drawn.lowestAt, lowestWords: drawn.lowestWords });
    return svg ? '<div class="rk-chart" data-testid="rk-chart">' + svg + '</div>' : '';
  }
  /** the view asked, and what it does not count */
  function inner(cash, writers) {
    var pressable = writers;
    if (root.CBRiskOpen) {
      root.CBRiskOpen.keep(root.CBRiskCash.table(cash).rows, writers, shown.ctx.answer.summary.next);
      pressable = Object.assign({}, writers, { link: root.CBRiskOpen.link });
    }
    var drawn = shown.curve ? chart(cash, writers) : root.CBRiskCash.html(cash, pressable);
    var left = [cash.uncounted && cash.uncounted.words, writers.tx('Wages and super count once entered.')].filter(Boolean).join(' ');
    return drawn + '<p class="hint" data-testid="rk-uncounted">' + writers.esc([onTheWay(cash, writers), left].filter(Boolean).join(' · ')) + '</p>';
  }
  /** one view asked: read it, then paint again */
  async function view(days) {
    var asked = shown;
    asked.days = days;
    asked.failed = false;
    try {
      var cash = days === 30 ? asked.ctx.data : await root.api('booksCashflow', { query: { days: String(days) } });
      if (asked !== shown || asked.days !== days) return;
      asked.cash = cash;
    } catch (error) {
      console.warn('risk: cash view not read', error);
      if (asked !== shown) return;
      asked.failed = true;
      asked.days = asked.cash ? asked.cash.days : 30; /* the box says the days of the table still shown */
    }
    rkPaint();
  }
  if (root.document) {
    root.document.addEventListener('change', function (event) {
      var chosen = event.target.getAttribute && event.target.getAttribute('data-rk-box');
      if (!chosen || !shown.ctx) return;
      if (chosen === 'days') return view(Number(event.target.value));
      shown.curve = event.target.value === 'curve';
      rkPaint();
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
      return line('<b>' + says.esc(says.tx('Bank difference not explained')) + '</b> ' + says.esc(amount + upTo) + ' · <a data-cbsid="BKS031-B15" href="/accounts.html#bank" target="_blank" rel="noopener">' + says.esc(says.tx('Open Bank')) + '</a>'); /* sum-ok: joins words: the server's unexplained figure, formatted, and the date words */
    }).join('');
  }

  root.CBRiskParts.add({ key: 'cash', order: 2, title: 'Cash', tile: tile, head: head, body: body });
})(typeof window !== 'undefined' ? window : globalThis);
