/* app/duesrow-rows.js — THE ROWS OF THE ONE-LINE DUES PAGE (switch word "duesrow"): from the one dues answer to the four figures, the list, its total and the calendar. It draws nothing.
 * OWNS      window.CBDuesRowRows { AGES, DUE_TILES, customers, suppliers, aheads, tiles, shown, totalOf, apart, days, asCsv }
 * CALLED BY app/place-duesrow.js
 * FLOW      GET /api/books/dues?list=1 ──▶ parties (age_minor, days_late, needs) · band_totals · pay_list (bills, after_minor, tiles) ──▶ rows
 *           EVERY FIGURE IS THE SERVER'S. The only sums made here add the server's own amounts of the rows on screen, through the one money unit (CBUiMoney.sumMinor), for the foot.
 * CARD      16-finance/collections
 * ID        BKS001
 * OWNER     cb-finance
 * RISK      money (what a shop sees it is owed and owes)
 */
'use strict';
(function (root) {
  /* the age words of a bill: customers by how late, suppliers by when it falls due. The keys are the server's (band_totals, pay_list.tiles) */
  var AGES = [['not_due', 'Not due yet'], ['d0_30', 'Due today or up to 30 days late'], ['d31_60', 'Late 31 to 60 days'], ['over60', 'Late over 60 days']];
  var DUE_TILES = [['late', 'Late'], ['week', 'Due in 7 days'], ['month', 'Due in 8 to 30 days'], ['later', 'Due later']];

  function sum(values, currency) {
    return root.CBUiMoney.sumMinor(values, currency, function (value) { return value; }); /* sum-ok: the server's own amounts of the rows on screen */
  }
  function ageValues(row) {
    return AGES.map(function (age) { return Number((row.age_minor || {})[age[0]]) || 0; });
  }
  /** one row per customer who owes: by the age boxes of the bills; without that split, the server's balance, and the age is not known. A customer only paid ahead is not in the list (aheads names it) */
  function customers(parties, currency) {
    return (parties || []).map(function (row) {
      var aged = sum(ageValues(row), currency), unaged = !(Number(aged) > 0); /* sum-ok: a sign only */
      return Object.assign({ id: row.party_id, name: row.name || '', no: row.party_no || '', owed: unaged ? row.balance_minor : aged, unaged: unaged, ages: row.age_minor || {}, days: row.days_late, due: row.oldest_due, needs: row.needs || {}, bills: row.bill_nos || [] }, partyNotes(row));
    }).filter(function (row) { return Number(row.owed) > 0; }); /* sum-ok: a sign only */
  }
  /** what the server may leave out of a party's row: null, never undefined */
  function partyNotes(row) {
    return { pattern: row.pattern || null, ageDays: row.age_days || null, contact: row.last_contact || null, promise: row.promise || null, next: row.next_step || null };
  }
  /** one row per supplier from the server's bill rows (oldest due first): what is owed, the first due day, and what the books hold after the last of its bills */
  function suppliers(payList, needsOf, currency) {
    var byId = {}, order = [];
    ((payList && payList.rows) || []).forEach(function (bill) {
      var key = String(bill.party_id);
      if (!byId[key]) { byId[key] = { id: bill.party_id, name: bill.name || '', no: '', bills: [], needs: needsOf[key] || {} }; order.push(byId[key]); }
      byId[key].bills.push(bill);
    });
    return order.map(function (row) { return supplierRow(row, row.bills, currency, payList); });
  }
  /** the figures of one supplier over the bills given (all of them, or those of one tile) */
  function supplierRow(row, bills, currency, payList) {
    var owed = bills.filter(function (bill) { return bill.kind === 'bill'; }), last = bills[bills.length - 1];
    var trusted = payList.cheques_counted === true && last && last.after_minor != null;
    return Object.assign({}, row, {
      owed: sum(owed.map(function (bill) { return bill.amount_minor; }), currency),
      due: owed.length ? owed[0].due_date : last && last.due_date,
      after: trusted ? last.after_minor : null,
      shownBills: bills
    });
  }
  /** the days of the oldest late bill IN one box, the server's own per age (age_days). A server without them: its one count is the box's own only in the oldest box holding money */
  function daysIn(row, key) {
    if (key === 'not_due') return null;
    if (row.ageDays) return row.ageDays[key];
    var oldest = ['over60', 'd31_60', 'd0_30'].filter(function (age) { return Number(row.ages[age]) > 0; })[0]; /* sum-ok: a sign only */
    return key === oldest ? row.days : null;
  }
  /** customers a press on a figure or a filter leaves; `key` is the pressed figure */
  function byAge(rows, key, currency) {
    if (!key) return rows;
    return rows.filter(function (row) { return Number(row.ages[key]) > 0; }).map(function (row) {
      var days = daysIn(row, key);
      return Object.assign({}, row, { owed: sum([Number(row.ages[key])], currency), days: days, due: null });
    });
  }
  function byDue(rows, key, currency, payList) {
    if (!key) return rows;
    return rows.map(function (row) {
      var bills = row.bills.filter(function (bill) { return bill.tile === key; });
      return bills.length ? supplierRow(row, bills, currency, payList) : null;
    }).filter(Boolean);
  }
  var needs = function (row, filter) {
    if (!filter) return true;
    if (filter === 'bills') return Number(row.needs.bills) > 0; /* "Needs you" */
    return Number(row.needs[filter]) > 0;
  };
  /** the rows on screen: the pressed figure, the filter, the words typed, then the order */
  function shown(rows, ask, currency, payList) {
    var cut = ask.side === 'pay' ? byDue(rows, ask.tile, currency, payList) : byAge(rows, ask.tile, currency);
    var words = String(ask.words || '').trim().toLowerCase();
    cut = cut.filter(function (row) {
      if (!needs(row, ask.filter)) return false;
      return !words || (row.name + ' ' + row.no + ' ' + [row.owed, row.due, row.after, row.days].join(' ') + ' ' + row.bills.map(function (bill) { return typeof bill === 'string' ? bill : bill.bill_no || ''; }).join(' ')).toLowerCase().indexOf(words) >= 0;
    });
    return cut.slice().sort(orderOf(ask.sort));
  }
  function orderOf(sort) {
    var name = function (a, b) { return a.name.localeCompare(b.name); };
    if (sort === 'name') return name;
    if (sort === 'days') return function (a, b) { return (b.days || 0) - (a.days || 0) || String(a.due || '9999').localeCompare(String(b.due || '9999')) || name(a, b); }; /* sum-ok: order only */
    if (sort === 'due') return function (a, b) { return String(a.due || '').localeCompare(String(b.due || '')) || name(a, b); };
    return function (a, b) { return Number(b.owed) - Number(a.owed) || name(a, b); }; /* sum-ok: order only */
  }
  /** the four figures: the server's amount; the number under it is the customers (suppliers) the list then holds */
  function tiles(side, rows, totals, currency, payList) {
    return (side === 'pay' ? DUE_TILES : AGES).map(function (age) {
      var part = (totals || {})[age[0]] || { minor: 0 };
      return { key: age[0], words: age[1], minor: part.minor, count: (side === 'pay' ? byDue(rows, age[0], currency, payList) : byAge(rows, age[0], currency)).length };
    });
  }
  /** the foot: with nothing narrowed, the four figures together (to the cent what stands above); with one figure pressed, that figure; else the rows on screen */
  function totalOf(rows, tileList, ask, currency) {
    if (ask.filter || String(ask.words || '').trim()) return sum(rows.map(function (row) { return row.owed; }), currency);
    var chosen = tileList.filter(function (tile) { return !ask.tile || tile.key === ask.tile; });
    return sum(chosen.map(function (tile) { return tile.minor; }), currency);
  }
  /** do the lines, all of them, differ from the figures above them? */
  function apart(rows, tileList, currency) {
    return Number(sum(rows.map(function (row) { return row.owed; }), currency)) !== Number(sum(tileList.map(function (tile) { return tile.minor; }), currency));
  }
  /** the money paid ahead on one side, the server's own figure, and who paid it */
  function aheads(reply, side, parties) {
    var net = reply && reply.side_net && reply.side_net[side === 'pay' ? 'supplier' : 'customer'];
    var amount = net && Number(net.paid_ahead_minor) > 0 ? net.paid_ahead_minor : null; /* sum-ok: a sign only */
    return amount == null ? null : { minor: amount, parties: parties || [] };
  }
  /** the open supplier bills by the day they are due, in one month "2027-01": day → { minor, count } */
  function days(payList, month, currency) {
    var found = {};
    ((payList && payList.rows) || []).forEach(function (bill) {
      if (bill.kind !== 'bill' || String(bill.due_date || '').slice(0, 7) !== month) return;
      (found[bill.due_date] = found[bill.due_date] || []).push(bill.amount_minor);
    });
    Object.keys(found).forEach(function (day) { found[day] = { minor: sum(found[day], currency), count: found[day].length }; });
    return found;
  }
  /** the rows on screen as CSV text; `cell` escapes one value, `money` writes an amount without symbols */
  function asCsv(rows, side, heads, cell, money) {
    var lines = rows.map(function (row) {
      var last = side === 'pay' ? [row.due || '', row.after == null ? '' : money(row.after)] : [row.days || '', row.due || ''];
      return [row.name, money(row.owed)].concat(last).map(cell).join(',');
    });
    return [heads.map(cell).join(',')].concat(lines).join('\r\n');
  }
  root.CBDuesRowRows = { AGES: AGES, DUE_TILES: DUE_TILES, customers: customers, suppliers: suppliers, aheads: aheads, tiles: tiles, shown: shown, totalOf: totalOf, apart: apart, days: days, asCsv: asCsv };
})(typeof window !== 'undefined' ? window : globalThis);
