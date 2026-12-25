/* cap-finance-cash.js — CB Finance · Cash (round F3): today's cash and bank, then day by day what comes in and goes out for 7 or 30 days, and the FIRST
 * day it goes below zero — in one sentence on top. Loaded by finance.html after cap-finance.js. docs: C:/dev/CB-FINANCE-PLAN.md §4 F3.
 *
 * ⭐ REUSE (CLAUDE.md rule 1, named in the PR): CBList.mount (the one list — the days ARE the table the chart's numbers live in; a11y) · CBList.nextRow (what
 * a day counts: the dues and cheques behind it) · head.notices (the sentence on top, as the Ledger's To-do strip) · bkMoney / bkDate / bkToday /
 * bkPartyLabel (cap-books.js — the M36 money unit; no Dr/Cr here: a shopkeeper reads "short", W32) · finOff (the ledger-off card with the owner's switch) · finDenied (the owner-only sentence,
 * greyed) · the page's .tabs/.tab pills (the 7/30 toggle) and .card (the chart's frame) — finance.html's own styles, no new look.
 * ⭐ THE DAY (F3b): "Today" is the row whose date is the server's asOf — the day the server counted from — not the browser's clock (bkToday is the fallback
 * when the answer has no asOf). The walk injects one clock for the page and the stand-in, so the tab reads the same on any day and across midnight.
 * ⭐ ONE CALCULATION (rule 2): this file computes NO money. Opening, each day's in · out · running balance, the shortfall and every sentence are the
 * server's (GET /api/books/cashflow); the chart draws the server's balance_minor per day and the table shows the same figures. Nothing is added here.
 * ⭐ NEW PATHS (rule 4): cashState (this tab's state) · FC_EP (the one new route) · fcChart (an inline SVG of the running balance — the owner-approved
 * bar/line; theme tokens only, every figure also in the table beneath) — nothing in the app drew a day-by-day balance before.
 * ⚠️ Never error.message on a screen: a failure says what happened and offers Try again. Finance SUGGESTS: there is no button here that posts.
 */
/* OWNS CB Finance, Cash: today's money (cash drawer · UPI and bank), day by day for 7 or 30 days, the first short day
 * CALLED BY cap-finance.js finLoad / finMount on the Cash tab (finance.html loads it after cap-finance.js)
 * FLOW GET /api/books/cashflow -> cashState.r -> the chart + CBList rows -> fcBal / bkMoney
 * CARD 16-finance/cb-finance */
'use strict';

var cashState = { gen: 0, days: 7, r: null, rows: [], state: 'loading', api: null };
var FC_EP = {
  booksCashflow: { m: 'GET', p: '/api/books/cashflow' } /* owner · ?days=7|30 → the cash position (lib/books-cashflow.project) */
};
Object.assign(EP, FC_EP);
var FC_OWNER_ONLY = 'Only the owner may see the cash position.';
/* `gst` is the server's kind for the tax return; its row's name is the pack's own word (GST · BAS · VAT return) — W1-FIN, never "GST" typed here */
var FC_KIND = {
  due_in: 'Bill due',
  due_out: 'Bill to pay',
  cheque_in: 'Cheque in hand',
  cheque_out: 'Cheque written',
  gst: 'Return to pay',
  recurring_in: 'Comes in every time',
  recurring_out: 'Goes out every time' /* R75: the entries that come round (Accounts › Accruals & recurring), counted on their day */
};

function fcIsIn(it) {
  return /_in$/.test(String(it && it.kind));
}
/** WALK2 W32 (FIN-1): a cash balance in a shopkeeper's words — the money, or "short ₹…" below zero; never Dr/Cr, never a minus (bkOwes' rule) */
function fcBal(minor, currency) {
  var amount = Number(minor || 0);
  return amount < 0 ? tx('short') + ' ' + bkMoney(-amount, currency) : bkMoney(amount, currency);
}
/** the places today's money sits, all the server's (books-cashflow.project drawer_minor · bank_minor · in_transit[]): the cash drawer, the bank, and each settlement group (card, UPI ...) APART, "to come", never added into cash here (CARDCASH, Athi 29 Nov); '' on an older server */
function fcWhere(answer, currency) {
  if (!answer || answer.drawer_minor == null || answer.bank_minor == null) return '';
  var transit = (answer.in_transit || [])
    .map(function (group) {
      var owed = Number(group.balance_minor) < 0;
      return '<span data-testid="fc-transit-' + esc(group.role) + '">' + esc(tx(group.name) + ' ' + tx(owed ? 'owed back' : 'to come') + ' ' + bkMoney(Math.abs(Number(group.balance_minor || 0)), currency)) + '</span>';
    })
    .join('');
  return (
    '<div class="sub" data-testid="fc-where" style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:2px"><span data-testid="fc-opening-row"><b>' + esc(tx('Opening')) + '</b> ' + esc(fcBal(answer.opening_minor, currency)) + '</span><span data-testid="fc-drawer">' +
    esc(tx('Cash drawer') + ' ' + fcBal(answer.drawer_minor, currency)) +
    '</span>' +
    '<span data-testid="fc-bank">' +
    esc(tx((typeof packWord === 'function' && packWord('cash')) || 'Bank') + ' ' + fcBal(answer.bank_minor, currency)) +
    '</span>' +
    transit +
    '</div>' +
    fcHeadlineNote(answer)
  );
}
/** the figure that leads: the server's headline (cash alone unless the owner picked settlement groups); an older server has only the opening */
function fcHeadlineMinor(report) {
  return report.headline_minor != null ? report.headline_minor : report.opening_minor;
}
/** the owner picked settlement groups into the headline: say so, and that the running balance below starts from cash only (the forecast is built on dated items, never on a settlement balance) */
function fcHeadlineNote(answer) {
  if (!answer || !(answer.headline_includes || []).length) return '';
  return '<div class="sub" data-testid="fc-headline-note">' + esc(tx('Includes settlements not yet banked. The running balance starts from cash.')) + '</div>';
}

/** a good cash-flow read kept in cashState: only the days that have money (an item) and today are listed; the rest become one line in the head (fcQuietDays) */
function fcKeepReply(reply) {
  cashState.r = reply;
  cashState.rows = ((reply && reply.series) || []).filter(function (d) {
    return (d.items && d.items.length) || d.date === (reply.asOf || bkToday());
  });
  cashState.state = 'ready';
}
/** a failed read: true when a door answered instead of the list (404: the Ledger is off for this shop, M212; 403: the server said who may see it), else the error line is kept */
function fcKeepFailure(failure) {
  var off = !!failure && failure.status === 404, denied = !!failure && failure.status === 403;
  if (off) finOff();
  if (denied) finDenied(FC_OWNER_ONLY);
  if (off || denied) return true;
  cashState.state = 'error';
  cbRefusalSaid(failure, tx('Could not read your cash position.')); /* the api's code rides on the line painted below */
  return false;
}
/** read the cash-flow answer for the chosen number of days and repaint; an older read that returns late is ignored */
async function fcLoad(quiet) {
  var generation = ++cashState.gen;
  if (!quiet) {
    cashState.state = 'loading';
    if (cashState.api) cashState.api.refresh();
  }
  try {
    var reply = await api('booksCashflow', { query: { days: String(cashState.days) } });
    if (generation !== cashState.gen) return;
    fcKeepReply(reply);
  } catch (e) {
    if (generation !== cashState.gen) return;
    if (fcKeepFailure(e)) return;
  }
  fcPaintTop();
  if (cashState.api) cashState.api.refresh();
}
function fcRetry() {
  fcLoad();
}
function fcDays(n) {
  if (cashState.days === n) return;
  cashState.days = n;
  fcPaintTop();
  fcLoad();
}

/* ── the toggle and the chart: the frame is the page's own (.tabs pills · .card) ── */
/** the server's sentence on top at every width: the lowest day, or the day the money runs short (a shortfall is warned in red, good news is plain) */
function fcWordsHtml() {
  if (!(cashState.state === 'ready' && cashState.r)) return '';
  return fcMainWordsHtml() + fcOverdraftHtml();
}
/** 23 Dec 2026 (AE path check): the server's negative-balance sentence (its one reader names a bank "overdrawn" and a cash drawer "short"), drawn as a sentence of its own that wraps at every width: a chip folded into the phone's one "details" chip clipped it at 390 */
function fcOverdraftHtml() {
  var words = cashState.r && cashState.r.overdraft_words;
  return words ? '<p class="sub" data-testid="fc-overdraft" style="margin:6px 20px 0;white-space:normal;overflow-wrap:anywhere;max-width:100%">' + esc(words) + '</p>' : '';
}
/** the sentence itself: the lowest day, or the day the money runs short */
function fcMainWordsHtml() {
  if (!cashState.r.words) return '';
  return '<p class="' + (cashState.r.shortfall ? 'warn' : 'sub') + '" data-testid="fc-words" style="margin:8px 20px 0">' + (cashState.r.shortfall ? '⚠ ' : '') + esc(cashState.r.words) + '</p>';
}
/** R8-12: where today's money sits (Opening, cash drawer, bank, in transit) is a line of its own under the sentence, drawn whenever the page is ready: the chart is skipped on a flat series and used to take this row with it */
function fcWhereHtml() {
  if (!(cashState.state === 'ready' && cashState.r)) return '';
  var row = fcWhere(cashState.r, cashState.r.currency);
  return row ? '<div data-testid="fc-where-top" style="margin:2px 20px 0">' + row + '</div>' : '';
}
/** the cash position head: the day-range buttons and the summary line, drawn from what the read holds */
function fcPaintTop() {
  var el = document.getElementById('fc_top');
  if (!el) return;
  /** One tab button for a look-ahead window of that many days. */
  var pill = function (days) {
    return (
      '<button data-cbsid="FIN003-B01" type="button" class="tab" aria-pressed="' +
      (cashState.days === days ? 'true' : 'false') +
      '" data-testid="fc-days-' +
      days +
      '" onclick="fcDays(' +
      days +
      ')">' +
      esc(txn('{count} day', '{count} days', days)) +
      '</button>'
    );
  };
  el.innerHTML =
    '<div class="tabs" role="group" aria-label="' +
    esc(tx('How far ahead')) +
    '" style="margin:10px 20px 0">' +
    pill(7) +
    pill(30) +
    '</div>' +
    fcWordsHtml() +
    fcWhereHtml() +
    '<div class="card" id="fc_chart" data-testid="fc-chart" style="margin:10px 20px 6px;max-width:none;padding:12px 16px 10px"></div>';
  fcPaintChart();
}
/** the chart is drawn at the card's own width (one SVG unit = one CSS pixel, so no label is stretched); drawn again when the window changes size */
function fcPaintChart() {
  var box = document.getElementById('fc_chart');
  if (!box) return;
  if (!(cashState.state === 'ready' && cashState.r)) {
    box.innerHTML = '<p class="hint">' + esc(cashState.state === 'error' ? tx('Could not read your cash position.') : tx('Loading…')) + '</p>';
    return;
  }
  /* a picture of one level says nothing the sentence above does not: drawn only when at least two days differ */
  var flat = (cashState.r.series || []).every(function (d) {
    return CBUiMoney.wholeOp('diffWhole', d.balance_minor, cashState.r.series[0].balance_minor, cashState.r.currency) === 0; /* one currency, the answer's own: a figure that is not whole is not equal, so the picture is drawn */
  });
  box.innerHTML = flat ? '' : fcChart(cashState.r, Math.max(240, (box.clientWidth || 640) - 32));
  box.style.display = flat ? 'none' : '';
}
window.addEventListener('resize', function () {
  clearTimeout(cashState.rs);
  cashState.rs = setTimeout(fcPaintChart, 150);
});
/**
 * the running balance as bars, one per day (the server's balance_minor — drawn, never worked out here): the accent above zero, red below (a sale
 * at risk is the one red), a zero line, the day under every bar (every 5th on 30 days) and the lowest day labelled. The same numbers are the table.
 */
function fcChart(report, width) {
  var rows = report.series || [];
  if (!rows.length) return '';
  var vals = rows.map(function (item) {
    return Number(item.balance_minor || 0);
  });
  var frame = fcChartFrame(vals, width || 640, report.currency);
  var bars = rows
    .map(function (item, index) {
      return fcBarSvg(item, index, vals[index], frame);
    })
    .join('');
  var size = frame.chartWidth + ' ' + frame.chartHeight;
  return (
    fcChartHead(report, frame.currency) +
    /* inline sizes: the page's icon rule (svg{width:18px;height:18px;stroke:currentColor}) would otherwise shrink the chart to an icon */
    '<svg viewBox="0 0 ' + size + '" role="img" aria-label="' + esc(report.words || '') + '" style="display:block;width:100%;height:' + frame.chartHeight + 'px;overflow:visible;stroke:none;fill:none">' +
    CBDraw.axis.grid(frame.made, frame.y, frame.chartWidth) + /* the month charts' one axis: the amounts at the side, the zero line */
    bars + fcLowLabel(vals.indexOf(Math.min.apply(null, vals)), Math.min.apply(null, vals), frame) + '</svg>'
  );
}
/** the line above the chart: its name and today's balance */
function fcChartHead(report, currency) {
  return (
    '<div class="sec" style="display:flex;justify-content:space-between;gap:8px"><span>' + esc(tx('Running balance')) + '</span><span class="mono" data-testid="fc-opening">' +
    esc(tx('Today') + ' ' + fcBal(fcHeadlineMinor(report), currency)) + '</span></div>'
  );
}
/** the chart's measures for these balances: the size, the bar width and step beside the side amounts, and y(): a balance → its height. The scale is the month charts' one axis, from zero (a bar's length is its amount) */
function fcChartFrame(vals, chartWidth, currency) {
  var count = vals.length, top = 14, bottom = 22, chartHeight = 150;
  var made = CBDraw.axis.frame(vals, { currency: currency }, true);
  var y = function (v) {
    return top + ((made.high - v) / (made.high - made.low)) * (chartHeight - top - bottom);
  };
  var step = (chartWidth - made.gutter) / count;
  return { count: count, made: made, left: made.gutter, step: step, barWidth: Math.max(2, Math.floor(step) - 2), chartHeight: chartHeight, chartWidth: chartWidth, bottom: bottom, y: y, zeroY: y(0), currency: currency };
}
/** one day's bar (accent above zero, red below, today at full strength) with its title and, on every 5th day, the day number under it */
function fcBarSvg(item, index, value, frame) {
  var barHeight = Math.max(1, Math.abs(frame.y(value) - frame.zeroY)), negative = value < 0;
  var barTop = value >= 0 ? frame.zeroY - barHeight : frame.zeroY;
  return (
    '<rect x="' + (frame.left + index * frame.step + (frame.step - frame.barWidth) / 2).toFixed(1) + '" y="' + barTop.toFixed(1) + '" width="' + frame.barWidth + '" height="' + barHeight.toFixed(1) +
    '" rx="2" data-testid="fc-bar-' + esc(item.date) + '" data-neg="' + negative + '"' +
    ' style="fill:' + (negative ? 'var(--red,#C4562F)' : 'var(--accent,#1f5f5b)') + (index === 0 ? '' : ';opacity:.82') + '"><title>' +
    esc(bkDate(item.date) + ' · ' + fcBal(value, frame.currency)) + '</title></rect>' +
    (frame.count <= 7 || index % 5 === 0 || index === frame.count - 1
      ? '<text x="' + (frame.left + index * frame.step + frame.step / 2).toFixed(1) + '" y="' + (frame.chartHeight - 6) +
        '" text-anchor="middle" style="font:10px var(--mono,monospace);fill:var(--muted,#6f6450)">' + esc(String(item.date).slice(8, 10)) + '</text>'
      : '')
  );
}
/** the label on the lowest day: its balance, kept inside the chart and anchored away from the nearer edge */
function fcLowLabel(lowIndex, lowValue, frame) {
  var lowX = frame.left + lowIndex * frame.step + frame.step / 2;
  var lowY = lowValue < 0 ? Math.min(frame.chartHeight - frame.bottom - 2, frame.y(lowValue) + 11) : Math.max(10, frame.y(lowValue) - 4);
  return (
    '<text x="' + lowX.toFixed(1) + '" y="' + lowY.toFixed(1) + '" text-anchor="' + (lowX > frame.chartWidth * 0.8 ? 'end' : lowX < frame.chartWidth * 0.2 ? 'start' : 'middle') +
    '" data-testid="fc-low-label" style="font:600 11px var(--mono,monospace);fill:var(--ink,#2a2418);' + CBDraw.axis.GROUND + '">' + esc(fcBal(lowValue, frame.currency)) + '</text>'
  );
}

var FC_DASH = '<span style="color:var(--grey)">—</span>';
/* ── the table: the days — every figure is the server's ── */
function fcCols() {
  return [
    fcDateCol(),
    fcFlowCol('in', tx('Coming in'), 3, 'in_minor', 'get'),
    fcFlowCol('out', tx('Going out'), 4, 'out_minor', 'give'),
    fcBalanceCol(),
    fcWhatCol()
  ];
}
/** the shop's currency for the figures of the report on screen */
function fcCurrency() {
  return bkCur(cashState.r && cashState.r.currency);
}
/** the "Day" column: the date, tagged Today on the report's own day */
function fcDateCol() {
  return {
    key: 'date',
    label: tx('Day'),
    prio: 1,
    sort: 'date',
    w: 170,
    html: true,
    /** one day: its date, tagged Today on the report's own day */
    cell: function (d) {
      return (
        '<span data-b="date">' +
        esc(bkDate(d.date)) +
        '</span>' +
        (d.date === ((cashState.r && cashState.r.asOf) || bkToday()) ? ' <span class="tag">' + esc(tx('Today')) + '</span>' : '') +
        ''
      );
    }
  };
}
/** a money-moving column ("in" or "out"): the day's amount in the one money format, or a dash when nothing moves */
function fcFlowCol(key, label, prio, field, side) {
  return {
    key: key,
    label: label,
    prio: prio,
    num: true,
    w: 150,
    html: true,
    cell: function (d) {
      return Number(d[field]) ? '<span class="due ' + side + '" data-b="' + key + '">' + esc(bkMoney(d[field], fcCurrency())) + '</span>' : FC_DASH;
    }
  };
}
/** the "Balance" column: the server's running balance, with a Short tag when it is below zero */
function fcBalanceCol() {
  return {
    key: 'bal',
    label: tx('Balance'),
    prio: 2,
    sort: 'bal',
    num: true,
    w: 190,
    html: true,
    cell: function (d) {
      var v = Number(d.balance_minor || 0);
      return '<b data-b="balance">' + esc(fcBal(v, fcCurrency())) + '</b>' + (v < 0 ? ' <span class="tag red" data-b="short">⚠ ' + esc(tx('Short')) + '</span>' : '');
    }
  };
}
/** the "What" column: the names of the items due that day */
function fcWhatCol() {
  return {
    key: 'what',
    label: tx('What'),
    prio: 5,
    w: 320,
    html: true,
    /** one calendar cell: the names of the items due that day, or a dash */
    cell: function (dayRow) {
      return dayRow.items.length
        ? esc(
            dayRow.items
              .map(function (item) {
                return item.name;
              })
              .join(' · ')
          )
        : FC_DASH;
    }
  };
}
/** the words after an item's name: its kind, the cheque number, and whether it is promised, overdue or due on another day */
function fcItemWhat(item, dayRow) {
  return (
    tx(FC_KIND[item.kind] || item.kind) +
    (item.cheque_no ? ' ' + item.cheque_no : '') +
    (item.promised
      ? ' · ' + tx('promised')
      : item.overdue
        ? ' · ' + tx('overdue')
        : item.due_date && item.due_date !== dayRow.date
          ? ' · ' + tx('due') + ' ' + bkDate(item.due_date)
          : '')
  );
}
/** one item of a day: who and what, and the amount (+ coming in, − going out) */
function fcNextRow(item, dayRow, currency) {
  var party = item.party_id ? bkPartyLabel(item.party_id, item.name) : esc(item.name || '');
  return CBList.nextRow(
    [
      '<span data-b="who">' + esc(party) + '</span> <span class="sub">' + esc(fcItemWhat(item, dayRow)) + '</span>',
      '<span class="due ' + (fcIsIn(item) ? 'get' : 'give') + '">' + esc((fcIsIn(item) ? '+ ' : '− ') + bkMoney(item.amount_minor, currency)) + '</span>'
    ],
    [140]
  );
}
/** what a day counts: the dues and cheques behind it, as the server listed them (the Task table's next level, CBList.nextRow) */
function fcNext(dayRow) {
  var currency = bkCur(cashState.r && cashState.r.currency);
  var rows = (dayRow.items || [])
    .map(function (item) {
      return fcNextRow(item, dayRow, currency);
    })
    .join('');
  return (
    '<div data-testid="fc-next-' +
    esc(dayRow.date) +
    '">' +
    (rows || '<div style="color:var(--grey);font-size:var(--fs-1)">' + esc(tx('Nothing is due this day')) + '</div>') +
    '</div>'
  );
}
/** the sentence on top (the server's words), what is left out, and GST — as the list's own notices and chips */
function fcHead() {
  var reply = cashState.r,
    notices = [],
    chips = [];
  if (reply && cashState.state === 'ready') {
    /* R8-19 (P-J): the server's sentence ("Lowest ... on ..." / the shortfall) is the key figure of this page: it is drawn on top by fcPaintTop at every width, never folded into a phone's one "details" chip */
    var quiet = (reply.series || []).filter(function (d) {
      return !(d.items && d.items.length) && d.date !== (reply.asOf || bkToday());
    }).length;
    if (quiet) chips.push({ tid: 'fc-quiet', text: txf('No money moved on {n} days', { n: quiet }) });
    if (reply.uncounted && reply.uncounted.words) notices.push({ cls: 'warn', keep: true, tid: 'fc-uncounted', text: reply.uncounted.words });
    fcGstChips(reply).forEach(function (chip) {
      chips.push(chip);
    });
  }
  return { title: tx('Cash position'), notices: notices, chips: chips };
}
/** mount the Cash tab into the screen */
function fcMount(frame) {
  var node = document.getElementById('screen');
  if (!node) return;
  ftNav();
  node.className = 'screen flush';
  node.innerHTML = '<div id="fc_top" data-testid="fc-top"></div><div id="fc_list" data-testid="fc-list" style="flex:1 1 auto;min-height:0"></div>';
  fcPaintTop();
  cashState.api = CBList.mount(document.getElementById('fc_list'), fcListConfig());
  if (!frame) fcLoad(cashState.rows.length > 0);
}
/** the day list's setup: rows, columns, search, the two sorts, the Show filter, and a day's next level */
function fcListConfig() {
  return {
    key: 'fin-cash',
    t: tx,
    rows: function () {
      return cashState.rows;
    },
    id: function (d) {
      return d.date;
    },
    rowTid: function (d) {
      return 'fc-row-' + d.date;
    },
    columns: fcCols(),
    defaultCols: ['date', 'in', 'out', 'bal', 'what'],
    cardMax: 4,
    fill: false,
    head: fcHead,
    state: function () {
      return cashState.state;
    },
    error: function () {
      return { title: tx('Could not read your cash position.'), sub: tx('Nothing was lost. Try again.') };
    },
    onRetry: fcRetry,
    empty: { title: tx('No days to show') },
    search: function (d) {
      return [d.date, bkDate(d.date)]
        .concat(
          (d.items || []).map(function (item) {
            return item.name + ' ' + (item.cheque_no || '');
          })
        )
        .join(' ');
    },
    sorts: fcSorts(),
    filters: [fcShowFilter()],
    next: fcNext
  };
}
/** the two sorts of the day list: by day and by balance */
function fcSorts() {
  return [
    {
      key: 'date',
      label: tx('Day'),
      cmp: function (a, b) {
        return String(a.date).localeCompare(String(b.date));
      }
    },
    {
      key: 'bal',
      label: tx('Balance'),
      cmp: function (a, b) {
        return CBUiMoney.amountOrder({ amount_minor: a.balance_minor, currency: cashState.r.currency }, { amount_minor: b.balance_minor, currency: cashState.r.currency });
      }
    }
  ];
}
/** the Show filter: every day, only the days money moves, or only the days the balance is short */
function fcShowFilter() {
  return {
    key: 'show',
    label: tx('Show'),
    all: tx('Every day'),
    options: [
      { v: 'busy', label: tx('Money moving') },
      { v: 'short', label: tx('Short') }
    ],
    match: function (d, v) {
      return v === 'busy' ? d.items.length > 0 : Number(d.balance_minor) < 0;
    }
  };
}
