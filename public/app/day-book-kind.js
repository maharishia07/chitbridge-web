/* day-book-kind.js — the Day book's group and party line: ONE rule for the owner's Day book and the auditor's.
 * OWNS      dayBookCountedPart · dayBookSideLines (one side's main account and its line count) · dayBookIsTaxLine (ACC-525: the one "counted as") · cbCount (the ONE count with its noun) · docWordOfSide · docNounOfSide · docNounOfRoles · bkPeriodHead · bkPeriodFrom (the ONE start of a "so far" figure) · cbWholeDays (the ONE age in days) · bkPeriodHolding · bkBooksMonths (DUP-7: the one month-of-a-day and months-of-the-books readers) · DAY_BOOK_KINDS (the rows, in rule order) · dayBookKind (Sales, Receipts, Purchases, Payments, Expenses, Returns, Other) · dayBookPartyLine · dayBookPartyRef · dayBookTotal; moved out of helpers.js (2026-11-17, size ratchet; behaviour unchanged)
 * CALLED BY cap-books.js (the owner Day book) · books-grant-filters.js · books-grant-reports.js (the auditor / firm Day book); loaded by accounts.html, crm.html, finance.html, network.html, tasks.html and app.html, right after helpers.js
 * FLOW      an entry (event_type, source.kind, lines) → dayBookKind → its group; dayBookPartyRef → "Party · document number"
 * CARD      16-finance/cb-accounts
 */
/** ONE rule: which day-book group an entry belongs to — the owner Day book (cap-books.js) and the auditor/firm Day book (books-grant-view.js) both read it (Sales, Receipts, Purchases, Payments, Expenses, Returns, Other) */
/* [group, the event_type pattern, the source.kind it also takes] — the first row that fits wins, so the order is the rule */
/** THE ONE WORD for what many screens say (the owner, 25 Dec: the same thing is said one way): read it, never retype it; tx() at the reader */
var CB_SAID = {
  dispute: 'In dispute', disputeCount: 'in dispute', overdue: 'late', overdueSince: 'late since', ytd: 'This year to date', balanceAsAt: 'Balance as at {date}', youOwe: 'You owe', oldestLate: 'Amounts by each bill’s own age; each customer counted once, by the oldest late bill', /* FIN-193: what is owed in all; "To pay" is only what may be paid now */
  age: { not_due: 'Not due', d0_30: '0–30 days', d31_60: '31–60 days', d61_90: '61–90 days', d90_plus: 'Over 90 days' }
};
/** the disputed part beside what is owed in all, the same words on How we are doing and on the Dues head (FIN-193); the amount is already written */
function cbHeldNote(amount) {
  return tx('includes') + ' ' + amount + ' ' + tx('held in dispute');
}
var DAY_BOOK_KINDS = [
  ['Returns', /return|credit_note|debit_note/, 'credit_note'],
  ['Purchases', /purchase/, null],
  ['Expenses', /expense/, 'expense'],
  ['Sales', /sale|walkin/, 'day'],
  ['Receipts', /received|receipt/, 'receipt'],
  ['Payments', /payment/, 'payment']
];
/** why the age boxes can add up to more than the customers late, the same words on Dues and on Risk & Compliance; the number is the server's */
function cbSeveralAges(count) {
  return txn('{count} customer has bills in more than one age', '{count} customers have bills in more than one age', count);
}
/** ONE rule: the line of a Day book entry that names its party (the first with one): the owner Day book (cap-books.js bkDvParty) and the auditor Day book (books-grant-view.js) both read it */
function dayBookPartyLine(entry) {
  return ((entry && entry.lines) || []).filter(function (line) {
    return line.party_name || line.party_id;
  })[0];
}
/** "Kensington Strata · HP-INV-1": the party and the document number a Day book row stands on (R70: one source for the owner and the auditor); the entry's own words when it has neither (an opening, a hand-keyed journal) */
function dayBookPartyRef(entry) {
  var parts = dayBookRowParts(entry);
  return [parts.party, parts.ref].filter(Boolean).join(' · ') || (entry && entry.narration) || '';
}
/** FW-10, ONE row label for every reader (owner Day book, its three word modes, the statement head, the auditor's Day book): the three things a row is made of — its own word (a walk-in day and a receipt say theirs), WHO (the party line) and WHICH document (source.ref); '' for what the entry does not have */
function dayBookRowParts(entry) {
  var source = (entry && entry.source) || {},
    line = source.kind === 'day' ? null : dayBookPartyLine(entry);
  return { head: dayBookHeadWord(entry, source), party: (line && line.party_name) || dayBookCounterName(entry, source), ref: source.kind === 'day' ? '' : source.ref || '' };
}
/** the line a label falls back to when the counted rule names none (a reversal): the first credit, else the first; no money work, so it is safe where the money helpers are not loaded */
function dayBookCreditLine(lines) {
  return lines.filter(function (line) {
    return line.cr_minor > 0; /* sum-ok: which side the line stands on, no figure is worked out */
  })[0] || lines[0];
}
/** FW3-03: a BANK-STATEMENT row with no party (a line answered to rent or bread) names the LEDGER it counted to instead, the first named line that is not the bank itself; '' for every other row (a sale with no party must not read "Sale · Sales", FW-10) and when the entry names none */
function dayBookCounterName(entry, source) {
  if (source.kind === 'day' || !/^Bank statement/.test((entry && entry.narration) || '')) return '';
  var named = ((entry && entry.lines) || []).filter(function (line) {
    return (line.name || line.account_name) && line.role !== 'bank'; /* FW3-03: an answer the books remembered (rent) may carry the ledger as account_name only */
  }).map(function (line) {
    return Object.assign({}, line, { name: line.name || line.account_name });
  });
  var line = dayBookCountedLine(entry, named) || dayBookCreditLine(named);
  return (line && line.name) || '';
}
/**
 * FW-11, ONE word for a document by whose it is (cb-ux-locale's register): what the shop issues is an Invoice, what it receives is a Bill; a party that is both reads as a Bill (the CRM's rule, crmDocWord);
 * a list that mixes the two says "Invoice or bill". `side` is the page's own word for it: customer / rcv / in (the shop issues) · supplier / pay / out (the shop receives).
 */
function docWordOfSide(side) {
  if (side === 'customer' || side === 'rcv' || side === 'in') return 'Invoice';
  return side === 'supplier' || side === 'pay' || side === 'out' ? 'Bill' : 'Invoice or bill';
}
/** FW3-03, ONE heading for a period (the leaders: a P&L is headed with its period, a balance sheet "as at" its day): "<the period's name> · 01 Jul 2026 – 22 Dec 2026"; the name is left out when none is given. The P&L's range line and the Balance sheet's year-profit line both say it here, so the same year never reads as two different spans */
function bkPeriodHead(from, to, name) {
  var say = function (day) { return typeof bkDate === 'function' ? bkDate(day) : typeof CBLocale !== 'undefined' && CBLocale.date ? CBLocale.date(day) : day; }; /* bkDate (cap-books.js) where the page has it, the locale's own date everywhere else (network.html loads this file alone) */
  return (name ? name + ' · ' : '') + say(from) + ' – ' + say(to);
}
/**
 * FW3-04: ONE counting helper that NAMES its noun (Athi, 4 Dec: same value, same helper). A bare digit beside a label ("Documents 5", "5 Do first") never says what was counted; a count worded "<n> <things>" goes through here:
 * cbCount(5, 'document') → "5 documents" · cbCount(1, 'invoice') → "1 invoice" (txn's plural rules). The sales side is invoice, the purchase side bill: both words are in the table, so no screen spells its own. An unknown noun says the bare figure.
 */
var CB_NOUNS = {
  invoice: ['{count} invoice', '{count} invoices'], bill: ['{count} bill', '{count} bills'], document: ['{count} document', '{count} documents'], order: ['{count} order', '{count} orders'],
  task: ['{count} task', '{count} tasks'], customer: ['{count} customer', '{count} customers'], payment: ['{count} payment', '{count} payments'], dispute: ['{count} dispute', '{count} disputes']
};
function cbCount(total, noun) {
  var forms = CB_NOUNS[noun];
  return forms ? txn(forms[0], forms[1], total) : String(total);
}
/** FW4-09: ONE age in days, WHOLE days (an age of 0.1 days is not a figure a reader can use; the api measures to a tenth): null stays null (nothing to measure, never a 0), 0.4 reads 0, 12.6 reads 13. Finance › Reports and the folder tiles both read it here */
function cbWholeDays(value) {
  return value === null || value === undefined || !Number.isFinite(Number(value)) ? null : Math.round(Number(value));
}
/** FW4-09: ONE start for a figure that says "so far this year": the period's own start, or the day the client's books begin when that is LATER (a client whose books begin 1 Oct was not trading in July as far as the books can tell); a day not given leaves the period's start as the server sent it. ISO days compare as text */
function bkPeriodFrom(from, booksBegin) {
  var begin = String(booksBegin || '').slice(0, 10), start = String(from || '').slice(0, 10);
  return begin && start && begin > start ? begin : from;
}
/** FW3-03: the same word as a lower-case noun inside a sentence ("Oldest invoice first"), singular or plural; a list that mixes both says "invoices or bills". ONE source: the word above, never a second spelling of it */
function docNounOfSide(side, plural) {
  var noun = docWordOfSide(side).toLowerCase();
  return plural ? noun.replace('invoice', 'invoices').replace('bill', 'bills') : noun;
}
/** the same noun from a party's roles (lower case, inside a sentence) */
function docNounOfRoles(roles, plural) {
  var list = roles || [];
  return docNounOfSide(list.indexOf('customer') >= 0 && list.indexOf('supplier') < 0 ? 'customer' : 'supplier', plural);
}
/** the same word from a party's roles: a customer who is not also a supplier is an Invoice, anything else a Bill */
function docWordOfRoles(roles) {
  var list = roles || [];
  return docWordOfSide(list.indexOf('customer') >= 0 && list.indexOf('supplier') < 0 ? 'customer' : 'supplier');
}
/** FW2-05: an entry the bank page wrote carries "Bank statement 2026-12-02: CRUSTY LOAF BREAD" (the engine writes the day year-first); said for the reader, the day is written as everywhere else ("2 Dec 2026"), the rest unchanged. ONE reader for the owner's and the auditor's Day book */
function dayBookNarration(entry) {
  var words = entry && entry.narration ? String(entry.narration) : '',
    found = /^(Bank statement )(\d{4}-\d{2}-\d{2})(:.*)$/.exec(words);
  if (!found) return words;
  var say = typeof tx === 'function' ? tx : function (word) { return word; },
    day = typeof CBLocale !== 'undefined' && CBLocale && CBLocale.date ? CBLocale.date(found[2]) : found[2];
  return say('Bank statement') + ' ' + day + found[3];
}
/** a line's short words where the date has its own place: the bank's own words without "Bank statement <date>:" and without the numbers a correction writes before them (the whole stays on hover) */
function dayBookBankWords(words) {
  return String(words || '').replace(/^(Correction of \S+ \(reversed by \S+\): )+/, '').replace(/^Bank statement [^:]{6,30}: /, '');
}
/** the entry's own word: a walk-in day and a receipt say theirs, else its narration, what or event type */
function dayBookHeadWord(entry, source) {
  var say = typeof tx === 'function' ? tx : function (word) { return word; };
  if (source.kind === 'day') return say('Walk-in day');
  if (source.kind === 'receipt') return say('Received');
  return (entry && (dayBookNarration(entry) || entry.what || entry.event_type)) || '';
}
/** "Sale · Kensington Strata · HP-INV-1": the row's word, then the party and the document number the word does not already say (FW-10: "Sale · Sales · 2,200.00" named neither) */
function dayBookRowWords(entry) {
  var parts = dayBookRowParts(entry),
    said = function (piece) {
      return !!piece && parts.head.toLowerCase().indexOf(String(piece).toLowerCase()) >= 0;
    };
  return [parts.head, said(parts.party) ? '' : parts.party, said(parts.ref) ? '' : parts.ref].filter(Boolean).join(' · ');
}
function dayBookKind(entry) {
  var type = String((entry && entry.event_type) || ''),
    sourceKind = String((entry && entry.source && entry.source.kind) || '');
  var hit = DAY_BOOK_KINDS.filter(function (row) {
    return row[1].test(type) || (row[2] !== null && row[2] === sourceKind);
  })[0];
  if (hit) return hit[0];
  return sourceKind === 'bill' ? 'Sales' : 'Other';
}

/** ONE rule: a tax line of an entry (the GST / VAT ledgers 2200-2212) */
function dayBookIsTaxLine(line) {
  return /^22(0\d|1[0-2])$/.test(String(line.code));
}
/**
 * ACC-525, ONE answer to "what is this entry counted as" (the Words sentence, the List line, the small account under the reason, the firm's card and a bank row with no party all read it):
 * the ledger the money was FOR, never the tax line while another stands. Money out (Purchases, Expenses, Payments) and a sale return read the DEBIT side; money in, a purchase return and a debit note read the CREDIT side.
 * A reversal keeps the first merged line (right for money out, not for a sale or a receipt: the reversal's line does not say what it reverses; ACC-525 stays open for those). A journal and anything else read the credit side. -> the gist part { name, amt, cr, currency }, or null when the entry has no lines
 */
function dayBookCountedPart(entry, taxName) {
  var lines = (entry && entry.lines) || [],
    line = dayBookCountedLine(entry, lines),
    own = line ? lines.filter(function (other) {
      return dayBookLedgerKey(other) === dayBookLedgerKey(line);
    }) : lines;
  return dayBookGist({ lines: own }, taxName)[0] || null;
}
/** the line that names the entry, out of the lines offered: the first on the side the money was for that is not tax, else a tax line on that side (a tax payment); null for a reversal or when no line stands there */
function dayBookCountedLine(entry, lines) {
  if (!entry || entry.reverses_entry_id || entry.event_type === 'reversal') return null;
  return dayBookSideLines(lines, dayBookReadsDebit(entry) ? 'dr_minor' : 'cr_minor').line;
}
/** the lines on one side (field: dr_minor or cr_minor): the one that names it (the first that is not tax, else a tax one) and how many stand there */
function dayBookSideLines(lines, field) {
  var onSide = lines.filter(function (line) {
    return line[field] > 0; /* sum-ok: which side the line stands on, no figure is worked out */
  });
  return { line: onSide.filter(function (line) {
    return !dayBookIsTaxLine(line);
  })[0] || onSide[0] || null, count: onSide.length };
}
/** the key a line is merged under: its ledger, with every tax ledger as one */
function dayBookLedgerKey(line) {
  return dayBookIsTaxLine(line) ? 'tax' : String(line.code);
}
/** true when the entry's money was for a debit-side ledger: money out, and a sale return; a purchase return and a debit note read the credit side */
function dayBookReadsDebit(entry) {
  var kind = dayBookKind(entry);
  if (kind === 'Returns') return !/purchase_return|debit_note/.test(String(entry.event_type || ''));
  return /^(Purchases|Expenses|Payments)$/.test(kind) || /^(pay_run|loan_repaid|depreciation|write_off)$/.test(String(entry.event_type)); /* accrual is left out: its reversal swaps the sides */
}
/** ONE rule: the entry's lines merged by ledger, credit side first (Sales · GST · Debtors); the GST lines 2200-2212 are one tax line named by the caller (the page's own tax word, GST / VAT; 'Tax' when none). The owner's Day book gist (cap-books.js bkDvGist) and the firm's phone card both read it */
function dayBookGist(entry, taxName) {
  var merged = {},
    order = [];
  ((entry && entry.lines) || []).forEach(function (item) {
    var gst = dayBookIsTaxLine(item),
      key = gst ? 'tax' : String(item.code);
    if (!merged[key]) {
      merged[key] = { name: gst ? taxName || 'Tax' : item.name, lines: [] };
      order.push(key);
    }
    merged[key].lines.push(item);
  });
  var all = order.map(function (key) {
    return dayBookGistPart(merged[key]);
  });
  return all
    .filter(function (part) {
      return part.cr > 0;
    })
    .concat(
      all.filter(function (part) {
        return !(part.cr > 0);
      })
    );
}
/** one merged ledger of the gist: the amount (Dr + Cr) and the net credit (Cr - Dr) of its lines, added through CBUiMoney in the ONE currency its lines name (each api line carries its own); a line with none, or two currencies, or a figure that is not whole, leaves both null (CUR-1 D0: not comparable, never read as the shop's) */
function dayBookGistPart(group) {
  var currencies = group.lines.map(function (line) {
      return line.currency || '';
    }),
    currency = currencies.every(function (one) {
      return one === currencies[0];
    }) ? currencies[0] : '';
  var both = function (op) {
    return CBUiMoney.sumMinor(
      group.lines.map(function (line) {
        return op === 'addWhole' ? CBUiMoney.wholeOp(op, line.dr_minor || 0, line.cr_minor || 0, currency) : CBUiMoney.wholeOp(op, line.cr_minor || 0, line.dr_minor || 0, currency);
      }),
      currency
    );
  };
  return { name: group.name, amt: both('addWhole'), cr: both('diffWhole'), currency: currency || null };
}
/** ONE sentence: 'Counted as Sales A$300.00 Cr' - the ledger of dayBookCountedPart, its amount through the caller's money formatter (the owner's bkMoney, the firm's CBBooksActing.figure); '' when the entry has no lines */
function dayBookCountedAs(entry, money, taxName) {
  var first = dayBookCountedPart(entry, taxName);
  if (!first) return '';
  return txf('Counted as {a} {m} {s}', { a: first.name, m: money(first.amt), s: tx(first.cr > 0 ? 'Cr' : 'Dr') });
}

/** THE one "which month holds this day" (DUP-7): the server's month row (period 1-12, never the opening period 0) whose start_date...end_date holds the day, null when the rows do not cover it. The Bank's locked-month notice (bank-lock.js) and the Month lock (cap-books.js) ask here; this file is on every books host, so a second `period >= 1 && start_date <= day` is refused by tests/books-dup-1211.test.cjs. */
function bkPeriodHolding(periods, day) {
  var one = String(day || '').slice(0, 10);
  return (periods || []).filter(function (row) { return Number(row.period) >= 1 && row.start_date && row.end_date && String(row.start_date).slice(0, 10) <= one && one <= String(row.end_date).slice(0, 10); })[0] || null;
}
/** THE one "the months of the books" (DUP-7): the month rows (period 1-12) that are not before the day the books start, by the server's own before_books flag */
function bkBooksMonths(periods) {
  return (periods || []).filter(function (row) { return Number(row.period) >= 1 && !row.before_books; });
}
/** ONE reader: the entry's total, the api's total_minor (DAYBOOK ONE READER, 10 Dec), never a sum of the lines: the owner's Day book, the firm's Day book and the mark sheet all read it; null when the api sent none (nothing is drawn, never a made-up 0) */
function dayBookTotal(entry) {
  var total = entry && entry.total_minor;
  return typeof total === 'number' ? total : null;
}
