/* cap-books.js — THE LEDGER: parties, statements, payments, day book, trial balance, P&L, balance sheet, dues, month
 * lock, handover packs. Loaded on demand (ensureCap('books')). Contract: C:\dev\SPEC-books-v2.md §4–§5.
 *
 * ⚠️⚠️ STANDING RULE (Athi, 2026-09-28): this is NEVER called "accounting" or "books of account" on a screen. The door
 * says Ledger; the tabs say Day book, Ledgers, Trial balance, P&L, Balance sheet, Dues, Month lock, Packs.
 * ⭐ Every figure is the SERVER's (routes/books.js reads stored balances); this file never adds up entries itself —
 * a second opinion about what somebody owes is exactly what must not exist. Money arrives in integer MINOR units
 * and is shown through CBMoney.decimals + CBLocale.money, never rounded here.
 * ⭐ The two panels Athi named are the way in for parties (Customers / Suppliers): partyBooksHTML and
 * partyDueChipHTML are called from app.html's own row and detail painters, only once this file has loaded.
 *
 * OWNS the Ledger screens (parties, statements, day book, reports, month lock, packs) and the books money helpers bkMoney / bkCur / bkYearStart
 * CALLED BY accounts.html, app.html, crm.html, finance.html, tasks.html (ensureCap('books') or a script tag); cap-finance*.js and cap-crm*.js use its bkMoney
 * FLOW ensureCap('books') -> BK from GET /health (currency, year) -> each tab paints the server's figures -> money through bkMoney -> fmtMoney (no money stated: the bare amount)
 * CARD 16-finance/cb-finance */
'use strict';
var CB_SAID = globalThis.CB_SAID || { age: {} }; /* the shared words (day-book-kind.js); a page without that file does not throw */
if (typeof EP !== 'undefined') {
  Object.assign(EP, {
    booksAccounts: { m: 'GET', p: '/api/books/accounts' },
    booksAccountAdd: { m: 'POST', p: '/api/books/accounts', idem: 'attempt' },
    booksDaybook: { m: 'GET', p: '/api/books/daybook' },
    booksLedger: { m: 'GET', p: '/api/books/ledger/:account' },
    booksBankRail: {
      m: 'GET',
      p: '/api/books/bank/rail'
    } /* BR1: what the other parties already TOLD us (their payment advices) + the bank questions asked — the statement itself never goes */,
    booksTB: { m: 'GET', p: '/api/books/trial-balance' },
    booksPL: { m: 'GET', p: '/api/books/pl' },
    booksBS: { m: 'GET', p: '/api/books/bs' },
    booksLoans: { m: 'GET', p: '/api/books/loans' } /* the bank line's loan picker: ref, lender, opening, what is still owed (the api owns the figures) */,
    booksGstLodged: { m: 'GET', p: '/api/books/gst/lodged' } /* the net each tax close of a year declared lodged carried, per period (closed_at is the close day, never a lodgement date) */,
    booksLoanEmi: { m: 'POST', p: '/api/books/loans/:ref/emi', idem: 'attempt' } /* M-06: a loan instalment, the bank's split as given (the api owns the route) */,
    booksPayRecord: { m: 'POST', p: '/api/books/payments', idem: 'attempt' /* FIN-63: one key per attempt */ },
    booksPayPreview: { m: 'POST', p: '/api/books/payments/preview' } /* M26: the bills table + the duplicate warnings; writes nothing */,
    booksLock: { m: 'POST', p: '/api/books/periods/:fy/:p/lock' },
    booksUnlock: { m: 'POST', p: '/api/books/periods/:fy/:p/unlock' },
    booksReopenMonth: { m: 'POST', p: '/api/books/periods/:fy/:p/reopen' } /* the owner opens the LAST hard-locked month again, with a reason (the server refuses any other in words) */,
    booksPeriods: { m: 'GET', p: '/api/books/periods' } /* every month of every year, with its status — the twelve rows of Month lock */,
    booksOpening: { m: 'POST', p: '/api/books/opening' },
    booksPacks: { m: 'GET', p: '/api/books/packs' },
    booksPackBuild: { m: 'POST', p: '/api/books/packs' },
    booksPackGet: { m: 'GET', p: '/api/books/packs/:id' },
    booksPackFile: { m: 'GET', p: '/api/books/packs/:id/file' } /* the zip itself — fetched as bytes (bkPackGet), never through api() */,
    booksPackAck: { m: 'POST', p: '/api/books/packs/:id/ack' },
    booksCheques: { m: 'GET', p: '/api/books/cheques' } /* the cheques still held, each with the steps it may take next */,
    booksChequeStep: { m: 'POST', p: '/api/books/cheques/:id/status' },
    booksRetry: { m: 'POST', p: '/api/books/outbox/retry' },
    booksTodo: { m: 'GET', p: '/api/books/todo' } /* what the owner has to do next — the API lists the checks; the To-do page only draws them */,
    booksEntryPost: {
      m: 'POST',
      p: '/api/books/entries'
    } /* F4: the owner's journal — Pay's early-pay discount sends the server's ready body (against_ref settles the bill) */
  });
}
/** the first columns of an account ledger: Date, then Mark (when the auditor's marks are on) and Party (a control account's) */
function bkLgLeadCols(ctrl) {
  var cols = [
    {
      key: 'date',
      label: tx('Date'),
      prio: 1,
      sort: 'date',
      w: 112,
      html: true,
      cell: function (line) {
        return bkNoWrap(esc(bkDvFmt(String(line.date).slice(0, 10), { day: '2-digit', month: 'short', year: '2-digit' })));
      }
    }
  ];
  if (BK.mk && BK.mk.state().may)
    cols.push({ key: 'mark', label: tx('Mark'), prio: 2, w: 120, html: true, cell: function (l) { return l.entry_id == null ? '' : BK.mk.chip(l.entry_id); }, value: function (l) { var m = l.entry_id == null ? null : BK.mk.row(l.entry_id); return m ? m.label || '' : ''; } }); /* ACC-358 */
  if (ctrl)
    cols.push({
      key: 'party',
      label: tx('Party'),
      prio: 2,
      sort: 'party',
      w: 250,
      html: true,
      cell: function (line) {
        var partyName = line.party_id ? bkPartyLabel(line.party_id, line.party_name) : line.party_name || '';
        return partyName ? '<b class="lg-party">' + esc(partyName) + '</b>' : '<span class="lg-noparty" style="color:var(--grey)">' + esc(tx(BK_NO_PARTY)) + '</span>';
      }
    });
  return cols;
}
/** hand the pack's bytes to the browser as a download (the file name is the server's Content-Disposition, else ledger-pack-<id>.zip) */
function bkPackDownload(res, blob, id) {
  var disposition = '';
  try {
    disposition = res.headers.get('Content-Disposition') || '';
  } catch (failure) {
    bkQuiet('pack-disposition', failure);
  }
  var named = /filename="?([^";]+)"?/.exec(disposition);
  var node = document.createElement('a');
  node.href = URL.createObjectURL(blob);
  node.download = (named && named[1]) || 'ledger-pack-' + id + '.zip';
  node.setAttribute('data-testid', 'pack-download-link');
  document.body.appendChild(node);
  node.click();
  setTimeout(function () {
    URL.revokeObjectURL(node.href);
    node.remove();
  }, 1500);
}
/** the manifest shown beside the zip: its files with their fingerprints, and why the Tally file is absent or unchecked (the server's own sentence) */
function bkPackManifestHtml(reply) {
  var files = (reply && reply.manifest && reply.manifest.files) || [],
    tally = reply && reply.manifest && reply.manifest.tally;
  return (
      '<div data-testid="pack-manifest"><b>' + esc(tx('Manifest')) + '</b> · ' + files.length + ' ' + tx('files') + '<br>' + files
        .map(function (item) {
          return '<span class="mono">' + esc(item.name) + ' · ' + esc(String(item.sha256 || '').slice(0, 12)) + '</span>';
        })
        .join('<br>') +
      /* CX2 (A9): why the Tally file is absent or unchecked — the server's own sentence (not_for_country outside India · unverified), never a silent gap */
      (tally && tally.why
        ? '<div data-testid="pack-tally-why" style="color:var(--grey);margin-top:4px">' + esc(tx('Tally')) + ' · ' + esc(tx(tally.why)) + '</div>'
        : '') + '</div>'
  );
}
/**
 * ⚠️⚠️ ONE TAP, ONE RECORD (2026-09-30, review M11). Two taps on Next recorded two payments; opening balances pressed
 * twice doubled every balance. Two halves, both needed:
 *   · bkOnce — the button is dead while its call is out, and a second call with the same key is dropped
 *   · bkRef  — every form that records money carries ONE client_ref from the moment it opens: sent again on a retry
 *              (so the server answers with what it already kept), replaced only after the server said yes
 */
/* UX-137 IDENTITY: each control below carries data-cbsid, the code of its component element in the one register (CMP001/3/4/5/6/7/9/10/12/14 reused,
   CMP040..CMP044 the books' own). The mount is the screen's code (from the screen chip) + U1nn, nn = the component number; none on a page without the chip. */
/* the tap rule for a control the books still draw themselves (ui.js tap: 32 px on a desktop, 44 on a phone); none where ui.js is not loaded */
function bkTapAttribute() {
  return typeof ui !== 'undefined' && ui && typeof ui.tap === 'function' ? ui.tap('bookaction') : '';
}
function bkMountAttribute(component) {
  var chip = document.querySelector('[data-testid="screen-id"][data-cbsid]');
  var screen = chip ? chip.getAttribute('data-cbsid') : '';
  return /^[A-Z]{3}\d{3}$/.test(screen || '') ? ' data-cbmount="' + screen + '-U1' + String(component).slice(-2) + '"' : '';
}
/** the mount code of a popup this file opens through ui.dialog: the host screen's code (the screen chip) + -U2<n>; BKS001 (Accounts) when no chip is painted yet. n: 1 day bills, 2 party edit, 3 pay, 4 remind */
function bkDialogMount(n) {
  var chip = document.querySelector('[data-testid="screen-id"][data-cbsid]');
  var screen = chip ? chip.getAttribute('data-cbsid') : '';
  return (/^[A-Z]{3}\d{3}$/.test(screen || '') ? screen : 'BKS001') + '-U2' + n;
}
/* ⭐ M64: WIDENED into CBAction (app/accounts-shell.js) — the guard every page shares; bkOnce keeps its name for its callers */
function bkOnce(key, btn, fn) {
  return CBAction.once(key, btn, fn);
}
/** FW7-03: true for a key bkRef made (web-<time>-<random>): the page's own client_ref, never a number to show. cbIsRawId (cb-words.js) is the till master's copy and does not know this shape; its shape list moves there with the till master (cb-counter) */
function bkIsClientKey(text) {
  return /^web-[a-z0-9]{6,}-[0-9a-f]{4,}/i.test(String(text || ''));
}
/* a fresh random client_ref for one money-recording form (web-<time>-<random>) */
function bkRef() {
  var suffix = '';
  try {
    var bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    suffix = Array.prototype.map
      .call(bytes, function (byte) {
        return ('0' + byte.toString(16)).slice(-2);
      })
      .join('');
  } catch (_) {
    suffix = Math.floor(Math.random() * 1e12).toString(16);
  }
  return 'web-' + Date.now().toString(36) + '-' + suffix;
}
/* a failure this screen survives: recorded through the page's cbQuiet when it has one, and the fallback handed back so the catch stays one line */
function bkQuiet(where, failure, fallback) {
  if (typeof cbQuiet === 'function') cbQuiet('books:' + where, failure);
  return fallback;
}
/* the Ledgers head (#lg_out): its laptop and phone rules, apart so bkCss stays within its size */
var LG_HEAD_CSS = [
    /* the Ledgers head on a laptop pane (#lg_out: list-ctl writes .cbl as .cbl:not(#_), id weight, so these name the id too): the title row and the tools row share ONE row (the tools sit at the right, folded to search · Filters · View · count), the column header is the second line */,
    '@container lt (min-width:621px){#bk_lt #lg_out{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto minmax(0,1fr)}#bk_lt #lg_out > *{grid-column:1/-1}#bk_lt #lg_out > .cbl-title{grid-column:1;grid-row:1}#bk_lt #lg_out > .cbl-tools{grid-column:2;grid-row:1;flex-wrap:nowrap;align-items:center;border-bottom:1px solid var(--line-soft,var(--line));padding-inline:0 12px;gap:6px}#bk_lt #lg_out > .cbl-title{padding-inline:16px;gap:4px 8px;flex-wrap:wrap}#bk_lt #lg_out > .cbl-title h1{flex:1 1 100%;min-width:0}#bk_lt #lg_out > .cbl-title .cbl-chip{flex:0 1 auto}#bk_lt #lg_out > .cbl-tools .cbl-search{flex:0 0 144px;width:144px}#bk_lt #lg_out > .cbl-tools .cbl-search input{text-overflow:ellipsis}#bk_lt #lg_out .cbl-hc{padding-block:2px}#bk_lt #lg_out > .cbl-list{grid-row:2}}',
    /* a phone: search · Filters · View · count on ONE line (the party ledger's head was 36% of the window) */,
    '@container lt (max-width:620px){#bk_lt #lg_out .cbl-tools{flex-wrap:nowrap}#bk_lt #lg_out .cbl-tools .cbl-search{flex:1 1 60px;min-width:0}#bk_lt #lg_out .cbl-tools .cbl-count{flex:0 0 auto}/* the figures chip is text, not a button: it needs no 44 px tap height (it was a third row of the head) */#bk_lt #lg_out .cbl-title > span.cbl-chip{min-height:0}}'
].join('\n');
/* the tables' look, once, the way cap-categories does it (cbcatCss) */
function bkCss() {
  if (typeof document === 'undefined' || document.getElementById('bk_css')) return;
  var node = document.createElement('style');
  node.id = 'bk_css';
  node.textContent = [
    '.bktab th{font-size:var(--fs-1);color:var(--grey);font-weight:600;text-transform:uppercase;text-align:start;padding:5px 7px;border-bottom:1px solid var(--line)}',
    '.bktab td{padding:5px 7px;border-bottom:1px dashed var(--line);vertical-align:top}',
    '.bktab .num{text-align:end;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.bktab tfoot td{border-top:1px solid var(--ink);border-bottom:0}',
    /* ZEBRA (Athi, 2026-10-09) — the ledger and statement tables, the same one rule as CBList's rows: every other body row, from the theme's --zebra (else the ink mixed 4% into the card) */
    '.bktab tbody tr:nth-child(even){background:var(--zebra,color-mix(in srgb,var(--ink) 9%,var(--card)))}',
    '.bktab tr.bkentry td{border-top:1px solid var(--line);font-weight:600}',
    '#bk_body input[type=date].inp,#bk_body select.inp,#bk_body .supacts .inp{width:auto}',
    '@media(max-width:700px){#bk_body .supacts{flex-wrap:wrap}#bk_body .supacts .tb-line{flex:1 1 100%;flex-wrap:nowrap}#bk_body .supacts .tb-line select{min-width:0;flex:1 1 0}}' /* ACC-471/485: the Trial balance's controls are ONE line on a phone (the selects shrink), the heading and the chip wrap below */,
    /* the primary button of a pane's action row (Pay · Receive · Edit · Lock …) — once here, so accounts.html, crm.html and the app read the same */
    '.supacts button.supact-pri,#bk_body .supacts button.supact-pri{background:var(--accent);border-color:var(--accent);color:var(--accent-ink,var(--on-accent))}',
    /* FW-33: a primary button the server greys (Close before the quarter ends) LOOKS grey: the filled accent never shows on a disabled one, and the sentence under it says why */
    '#bk_body .supacts button:disabled,#bk_body .supacts button.supact-pri:disabled{background:var(--card);border:1px dashed var(--line);color:var(--grey);cursor:not-allowed;filter:none}',
    /* ⭐ THE MONEY INPUT (bkMoneyInput): the symbol sits inside the field, the figure runs to the end; the box is the field's, so the symbol never wraps off */
    '.mi{display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;width:auto;max-width:100%;min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:9px;background:var(--card);color:var(--ink)}',
    '.mi:focus-within{border-color:var(--blue)}',
    '.mi .mi-sym{color:var(--grey);flex:0 0 auto}',
    '.mi input.mi-in,#entrysheet .mi input.mi-in{flex:1 1 auto;min-width:0;width:12ch;min-height:0;height:auto;padding:8px 0;border:0;border-radius:0;outline:0;background:none;color:inherit;font:inherit;text-align:end;font-variant-numeric:tabular-nums;box-shadow:none}',
    /* the strip's chips: .optchip is inline-flex, which swallows the whitespace between its text and the figure */
    '.bkchip{gap:4px}',
    /* the day's to-do: one card per line on a narrow pane (flex-basis folds them at ~620px), tappable, phone first */
    '.bktodo{flex:1 1 240px;min-width:0;display:flex;align-items:center;gap:8px;border:1px solid var(--line);background:var(--card);border-radius:12px;padding:10px 12px;font-size:var(--fs-2);font-weight:600;cursor:pointer;text-align:start;color:inherit}',
    '.bktodo b{font-variant-numeric:tabular-nums;font-size:var(--fs-3);color:var(--warn-2)}',
    '.bktodo .bkgo{margin-inline-start:auto;color:var(--grey)}',
    /* the Day book's toolbar: the Day / Week / Month switch beside list-ctl's search · filters · sort. The ROWS are the Task table (list-ctl.js tbl*) — nothing here draws a row. */
    '.bkdv-bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:8px 0}',
    '.bkdv-segs{display:inline-flex;gap:0}',
    '.bkdv-seg[aria-pressed=true]{background:var(--blue-tint);color:var(--blue-d);border-color:var(--blue-d);font-weight:700}',
    '.bkdv-count{color:var(--grey);font-size:var(--fs-1);margin:6px 0}',
  ].concat(bkCssLedgersPage()).join('\n');
  document.head.appendChild(node);
}
/** the Ledgers page rules of bkCss (the two panes, the tree, the ledger page and its phone layout), in the order they apply */
function bkCssLedgersPage() {
  return bkCssLedgersPanes().concat(bkCssLedgersTree());
}
/** the Ledgers page rules, first part: the container, the tree pane with its tools, the resizer and the list pane */
function bkCssLedgersPanes() {
  return [
    /* ⭐ THE LEDGERS PAGE (docs/design/ledgers-page, 2026-10-03): two panes — the ledger tree and the list (CBList) — inside one container, so the PANE decides phone or laptop, not the window.
       Tokens only; the tree is its own pane (more panes, not denser), the list is the Task table. */
    '#bk_lt{container:lt/inline-size;position:relative;display:flex;height:100%;min-height:min(50vh,480px)}',
    '#bk_lt .lt-tree{width:min(var(--lt-w,320px),30%);min-width:min(200px,100%);flex:0 0 auto;display:flex;flex-direction:column;min-height:0;background:var(--page,var(--paper,#FCFAF5));border-top:1px solid var(--line)}',
    '#bk_lt.folded .lt-tree,#bk_lt.folded .lt-rz{display:none}',
    '#bk_lt .lt-tools{display:flex;gap:6px;align-items:center;padding:8px 10px 8px 16px}',
    '#bk_lt .lt-search{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--card);border-radius:9px;padding:0 10px;height:34px;font-size:var(--fs-2)}',
    '#bk_lt .lt-search input{border:0;outline:0;background:none;flex:1;min-width:0;font:inherit;color:var(--ink);padding:0;margin:0;height:auto;box-shadow:none}',
    '#bk_lt .lt-search:focus-within{border-color:var(--blue);outline:2px solid var(--accent);outline-offset:2px}',
    '#bk_lt .lt-btn{height:34px;min-height:0;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:9px;padding:0 10px;font:inherit;font-size:var(--fs-2)}',
    '#bk_lt .lt-ico{width:34px;padding:0}',
    '#bk_lt .lt-list{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:2px 6px 24px 8px}',
    '#bk_lt .lt-rz{flex:0 0 9px;margin-inline:-4px;position:relative;z-index:6;cursor:col-resize;border:0;background:none;padding:0;min-height:0}',
    '#bk_lt .lt-rz::after{content:"";position:absolute;inset-inline-start:4px;top:0;bottom:0;width:1px;background:var(--line)}',
    '@container lt (max-width:1100px) and (min-width:621px){#bk_lt{position:relative}#bk_lt:not(.folded) .lt-tree{position:absolute;inset:0 auto 0 0;z-index:30;width:min(var(--lt-w,320px),70%);box-shadow:var(--shadow,0 10px 28px rgba(0,0,0,.16));border-inline-end:1px solid var(--line)}#bk_lt:not(.folded) .lt-rz{display:none}#bk_lt.has-sel:not(.folded) .lt-pane{pointer-events:none}}',
    '#bk_lt .lt-rz:hover::after,#bk_lt .lt-rz:focus-visible::after,#bk_lt .lt-rz.drag::after{width:3px;inset-inline-start:3px;background:var(--blue)}',
    '#bk_lt .lt-pane{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}',
    '#bk_lt #lg_out{flex:1 1 auto;min-height:0}',
    '#bk_lt .lt-pane > .empty,#bk_lt .lt-pane > div:not(#lg_out):not(#lg_chart){margin:24px auto}',
    '#bk_lt .lt-empty{padding:24px 12px;color:var(--grey);text-align:center;font-size:var(--fs-2)}',
  ];
}
/** the Ledgers page rules, second part: a tree node, the opened entry, the ledger head and the phone layout */
function bkCssLedgersTree() {
  return [
    /* a node: ONE line — a name that cannot fit WRAPS (never clipped); the figure is one fixed column so every figure lines up; the chosen one a 3 px bar and a light tint */
    '#bk_lt .tn{display:grid;grid-template-columns:16px minmax(0,1fr) auto;align-items:start;gap:0 6px;width:100%;border:0;background:none;text-align:start;border-radius:8px;padding:6px 8px 6px calc(6px + var(--lvl,0) * 14px);position:relative;color:var(--ink);min-height:34px;font:inherit;font-size:var(--fs-2);cursor:pointer}',
    '#bk_lt .tn:hover{background:var(--panel)}',
    '#bk_lt .tn .tw{width:16px;text-align:center;line-height:1.45}',
    '#bk_lt .tn .nm{min-width:0;overflow-wrap:anywhere;line-height:1.35;padding-top:1px}' /* ACC-470 (W6-16, replaces F-58's two-line cut): a name wraps to as many lines as it needs and is never cut; the full name stays the tooltip */,
    '#bk_lt #lg_chart{padding:8px 10px;border-bottom:1px solid var(--line,#DDD6C6)}',
    '#bk_lt .lt-asof{padding:6px 10px 2px;font-size:var(--fs-1);color:var(--grey)}',
    '#bk_lt .lt-segs{display:flex;gap:4px;padding:2px 8px 6px}',
    '#bk_lt .lt-seg{flex:1 1 0;min-height:32px;border:1px solid var(--line,#d8dee6);background:none;border-radius:8px;font:inherit;font-size:var(--fs-1);color:var(--grey);cursor:pointer;white-space:nowrap}',
    '#bk_lt .lt-seg.on{background:var(--blue-tint-bg,var(--blue-t,#E4EEFA));color:var(--blue-2,var(--blue-i,#174A87));font-weight:600;border-color:var(--blue-2,var(--blue-i,#174A87))}',
    '#bk_lt .tn .am.over{color:var(--red,#b3261e)}',
    '#bk_lt .tn .am{font-family:var(--f-num,"IBM Plex Mono",ui-monospace,monospace);font-variant-numeric:tabular-nums;font-size:calc(var(--fs-2) * .95);color:var(--grey);white-space:nowrap;text-align:end;min-width:var(--am-w,12ch);padding-top:2px}',
    '#bk_lt .tn .am.nil{color:var(--faint,var(--grey));opacity:.8}',
    '#bk_lt .tn .ck{color:var(--green);font-weight:700;margin-inline-end:4px}',
    '#bk_lt .tn.band{font-size:var(--fs-1);font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--grey);margin-top:10px}',
    '#bk_lt .tn.band:first-child{margin-top:2px}',
    '#bk_lt .tn.band .am,#bk_lt .tn.grp .am{font-family:var(--f-num,"IBM Plex Mono",monospace);letter-spacing:0;text-transform:none;font-weight:400;min-width:0}',
    '#bk_lt .tn.grp{font-weight:600;color:var(--grey)}',
    '#bk_lt .tn.party .nm{color:var(--grey)}',
    '#bk_lt .tn.on{background:color-mix(in srgb,var(--blue-tint-bg,var(--blue-t,#E4EEFA)) 60%,transparent);color:var(--blue-2,var(--blue-i,#174A87));font-weight:600}',
    '#bk_lt .tn.on::before{content:"";position:absolute;inset-inline-start:0;top:6px;bottom:6px;width:3px;border-radius:3px;background:var(--blue-2,var(--blue-i,#174A87))}',
    '#bk_lt .tn.on .nm,#bk_lt .tn.on .am{color:inherit}',
    '#bk_lt .tn mark{background:var(--amber-t,var(--warn-tint,#FDF3DC));color:inherit;border-radius:3px;box-shadow:0 0 0 1px var(--amber-b,#EFD39A)}',
    '#bk_lt .tn:focus-visible,#bk_lt .lt-btn:focus-visible,#bk_lt .lt-rz:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}',
    /* the opened entry: its journal never scrolls sideways (a long ledger name wraps) and its quiet facts line */
    '#bk_lt .cbl-nrow > span:first-child{white-space:normal!important;overflow:visible!important;text-overflow:clip!important;overflow-wrap:break-word}#bk_lt .cbl-next{overflow-x:hidden}#bk_lt .cbl-row[aria-expanded]>.cbl-cell:first-child{display:flex;align-items:center;gap:6px;white-space:nowrap}#bk_lt .cbl-row[aria-expanded]>.cbl-cell:first-child .cbl-tw{flex:0 0 auto}#bk_lt .cbl-title h1{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;min-width:0}',
    '#bk_lt .lg-facts{display:flex;flex-wrap:wrap;gap:2px 0;color:var(--grey);font-size:var(--fs-1);margin:8px 0 0}',
    '#bk_lt .lg-facts > span:not(:last-child)::after{content:"·";margin:0 7px;opacity:.7}', LG_HEAD_CSS,
    /* phone: the tree is page one, the ledger page two (list → detail → back); no squeezed side panel */
    '@container lt (max-width:620px){#bk_lt .lt-asof{padding:4px 10px 0}#bk_lt .lt-segs{padding:2px 8px 4px}#bk_lt .lt-seg{min-height:28px}}',   /* a phone's page one keeps its head to 30% of the window: the "Balance at" line and the switch (ACC-367) are one slim band */
    '@container lt (max-width:620px){#bk_lt .lt-tree{width:100%;border-top:0}#bk_lt .lt-rz,#bk_lt [data-lt="fold"]{display:none}#bk_lt.has-sel .lt-tree{display:none}#bk_lt:not(.has-sel) .lt-pane{display:none}#bk_lt .tn{min-height:44px;padding-block:10px}#bk_lt .tn.band{min-height:40px}#bk_lt .lt-tools{padding:8px 16px}#bk_lt .cbl-nrow > span:not(:first-child){width:auto!important;min-width:76px;padding-inline-start:10px;white-space:nowrap}',
    /* the ledger page's title row on a phone: ‹ title … bell · home · avatar on line one (R06: the bell takes ~36 px of it); the period, the figures and the notice on line two (the slot dissolves so each of its buttons takes its own place) */
    '#bk_lt .cbl-title .cbl-slot{display:contents!important}#bk_lt .cbl-title h1{flex:1 1 calc(100% - 186px);min-width:0;order:0}#bk_lt .cbl-title .cbb-btn{min-width:0;height:34px;padding:0 6px;font-size:15px;line-height:1}#bk_lt .cbl-title [data-lt="back"]{order:-1}#bk_lt .cbl-title .who{order:1}#bk_lt .cbl-title [data-lt="statement"],#bk_lt .cbl-title > .cbl-anchor,#bk_lt .cbl-title > .cbl-chip{order:2}}',
    /* on a phone the tapped view covers the rail — the way back must be visible (cb-design: .dback is desktop-hidden) */
    '#bk_back{display:none}',
    '.appwrap.m .panel.showdetail #bk_back{display:block;padding:10px 13px 0}'
  ];
}
bkCss();
/* ── money and dates: through the engines, never by hand ── */
/* the ledger's currency and its decimals: the money field's own (app/ui-money.js, CMP055-I05) — N1: none known -> undefined, never INR */
function bkCur(currency) {
  return CBUiMoney.currency(currency);
}
function bkDec(currency) {
  return CBUiMoney.decimals(currency);
}
/** a minor-unit amount as the shop's money (A$1,234.50): the ONE formatter, fmtMoney with the currency's own decimals */
function bkMoney(minor, currency) {
  var major = Number(minor || 0) / Math.pow(10, bkDec(currency));
  try {
    return fmtMoney(major, bkCur(currency));
  } catch (_) {
    return major.toFixed(bkDec(currency));
  }
}
/** a hidden figure is not a zero: a money value the server answers as null is said as "hidden"; a real 0 stays 0. A key the server did not send is the caller's case, as before */
function bkMoneyShown(minor, currency) { return minor === null ? tx('hidden') : bkMoney(minor, currency); }
/** BF-F-01: ONE wording of what the api's dues balance says, for Unpaid bills and Payables alike. The api's sign: + they owe you, - you owe them. Read, never recomputed:
 *  a supplier balance that is + is a supplier credit (paid ahead), never "owed to suppliers"; a customer balance that is - is a customer credit. */
function bkDuesWords(side, minor, c) {
  var n = Number(minor) || 0,
    money = bkMoney(Math.abs(n), c),
    supplier = side === 'supplier';
  if (!n) return '';
  if (supplier) return money + ' ' + (n < 0 ? tx('is owed to suppliers in your books') : tx('is a supplier credit (paid ahead) in your books'));
  return money + ' ' + (n > 0 ? tx('is owed to you in your books') : tx('is a customer credit (paid ahead) in your books'));
}
/** a foreign line's figure: "AUD 350.00 @ 54.60" — the code and the number (no second symbol), the rate with at least 2 places (more if it has them), in the reader's number marks */
function bkFxText(fx) {
  var places = bkDec(fx.currency);
  var given = (String(fx.rate).split('.')[1] || '').length;
  var written = function (n, lo, hi) {
    return typeof CBLocale !== 'undefined' && CBLocale.number ? CBLocale.number(n, { minimumFractionDigits: lo, maximumFractionDigits: hi }) : Number(n).toFixed(lo);
  };
  return fx.currency + ' ' + written(CBUiMoney.minorToMajor(fx.foreign_minor || 0, fx.currency), places, places) + ' @ ' + written(Number(fx.rate), 2, Math.max(2, given));
}
/** a balance the way a ledger writes it: the amount, then Dr or Cr — never a minus sign (the server's figure is Dr − Cr) */
function bkDrCr(v, c) {
  if (v === null) return tx('hidden'); else v = Number(v || 0);
  return bkMoney(Math.abs(v), c) + (v ? ' ' + tx(v > 0 ? 'Dr' : 'Cr') : '');
}
/** ⭐ A BALANCE IN WORDS, never a minus (spec T59; R30): the server's dues figure is signed, + they owe you. Chips and sentences say it; a ledger table says Dr/Cr (bkDrCr above). */
function bkOwes(v, c) {
  if (v === null) return tx('hidden'); else v = Number(v || 0);
  return v ? tx(v > 0 ? 'they owe you' : 'you owe') + ' ' + bkMoney(Math.abs(v), c) : tx('settled');
}
function bkToMinor(v, c) {
  var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
  return isFinite(n) ? Math.round(n * Math.pow(10, bkDec(c))) : NaN;
}
/**
 * ⭐⭐ THE ONE MONEY INPUT (M36 · R16 · T16): every amount a person TYPES goes through bkMoneyInput, and every amount SHOWN goes through bkMoney / bkDrCr / bkOwes.
 * The input and its readers LIVE in app/ui-money.js (CMP055-I05; ui.field({ kind: 'money' }) draws the same field); these names are one-line wrappers so no caller changed.
 * The unit owns three things and does no money arithmetic: the SYMBOL (CBLocale.symbol), the DECIMALS (CBMoney.decimals via bkDec — 2 for INR, 0 for JPY, 3 for OMR) and
 * MINOR UNITS out (bkMoneyRead — digits are joined as text, never multiplied). A typed amount is KEPT as typed and REFUSED with a sentence when it is a wrong mark, an extra place, a sign or too large (ACC-347).
 * A bare <input inputmode="decimal"> anywhere in CB Accounts or CB CRM fails the build (e2e/money-input-guard.cjs).
 *   o: { id, tid?, minor? | text?, cur?, ph?, on? (inline js run on input), extra? (raw attrs on the input), w? (css width of the whole field) }
 */
function bkMinorText(minor, c) {
  return CBUiMoney.minorText(minor, c);
}
/** MSC: an amount as PLAIN decimal text ("." mark, no symbol, no grouping) for a CSV cell or a search string: string arithmetic in CBUiMoney, never a divide and toFixed */
function bkPlainMinor(minor, currency) {
  return CBUiMoney.minorText(minor, currency, { mark: "." });
}
function bkMoneyClamp(el) {
  return CBUiMoney.clamp(el);
}
function bkSymbol(code) {
  return CBUiMoney.symbol(code);
}
function bkMoneyInput(o) {
  return CBUiMoney.input(o);
}
/** the text a money field holds → minor units: an integer, or NaN when it is empty or REFUSED (a wrong mark, an extra place, a sign, above 2^53) */
function bkMoneyMinor(text, c) {
  return CBUiMoney.minor(text, c);
}
/** the minor units a money field (by id or element) holds — its own currency, read from the field. Quiet on purpose (the pay line reads it on every key): the refusal sentence is said under the field when focus leaves it */
function bkMoneyRead(idOrEl) {
  var el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
  return el ? CBUiMoney.read(el).value : NaN;
}
/** the bill's own number for a row; a bill that has none says "Bill of 24 Oct" (its date) or "Bill", never its id (R123). `invoice` true (what the shop issued, FW7-03): "Invoice of 24 Oct" / "Invoice" */
function bkBillNo(no, ref, date, invoice) {
  if (no && !cbIsRawId(no) && !bkIsClientKey(no)) return no; /* FW7-03: the api can answer the page's own client key in the number field */
  if (ref && !cbIsRawId(ref) && !bkIsClientKey(ref)) return ref;
  if (invoice) return date ? txf('Invoice of {date}', { date: bkDate(date) }) : tx('Invoice');
  return date ? txf('Bill of {date}', { date: bkDate(date) }) : tx('Bill');
}
/** a bill that shares its number with another is read by its mark (CB-120-01), the server's `duplicate`; any other by its number (bill_no, else its ref). ONE helper for every bill list. */
function bkMarkedNo(row) {
  return (row.duplicate && row.duplicate.label) || row.bill_no || row.ref;
}
/** under a bill's Still owed: the money on account the server counted against it (from_account_minor), '' when none. ONE helper for every list of a party's bills */
function bkFromAccountHTML(minor, currency) {
  return Number(minor) > 0 ? '<small class="hint" data-b="from-account" style="display:block">' + esc(txf('{amt} from money on account', { amt: bkMoney(Number(minor), currency) })) + '</small>' : '';
}
/** the words beside a doubled bill, '' for any other */
function bkDoubledWords(row) {
  return row.duplicate && row.duplicate.words ? tx('Seems duplicated') : '';
}
function bkDate(d) {
  if (!d) return '—';
  try {
    return CBLocale.date(d);
  } catch (_) {
    return String(d).slice(0, 10);
  }
}
/** a period said in words (the screen is the product: a money figure names the days it covers). ONE helper for the Sold figure of every books screen:
 *  "Sold this week so far · 16 Nov – 22 Nov". The days are the server's (period.from / period.to), written by CBLocale.date; a period it did not send is
 *  named by its words alone, never guessed. Each phrase is a literal tx key so the hi / ar packs carry it. */
function bkSoldLabel(period) {
  var by = {
    week: 'Sold this week so far · {from} – {to}',
    mtd: 'Sold this month so far · {from} – {to}',
    quarter: 'Sold this quarter so far · {from} – {to}',
    ytd: 'Sold this year to date · {from} – {to}',
    today: 'Sold today'
  };
  var word = period && period.word,
    key = by[word];
  if (!key) return tx('Sold');
  if (word === 'today') return tx(key);
  if (!period.from || !period.to) return tx(key.split(' · ')[0]);
  return txf(key, { from: bkDate(period.from), to: bkDate(period.to) });
}
/** the SHOP's day — the browser's local calendar day (F3b, 2026-10-13: toISOString() is the UTC day, which for an Indian shop between midnight and
 *  05:30 is YESTERDAY — the entry date, the dues as-of and the Cash tab's Today tag were all a day behind every early morning). Same day as crmLocalISO / peYmd. */
function bkToday() {
  return CBShopTime.today(); /* the shop's day in the shop's zone (entity.timezone → CB_SHOP_TZ), YYYY-MM-DD; the one maker is shop-time.js */
}
/* ── CB Finance · Terms (F2): the words for a term and for a change to one — read by the Finance Terms tab AND the CRM record (one wording, two screens) ── */
var BK_TERM_FIELD = { credit_days: 'Credit days', credit_limit_minor: 'Credit limit', interest: 'Interest', early: 'Early pay', allowed: 'Over limit allowed' };
/* the words for one term value (credit limit as money, interest as its rate text, the rest as typed) */
function bkTermVal(field, value, currency) {
  if (value == null || value === '') return tx('not set');
  if (field === 'credit_limit_minor' || field === 'allowed') return bkMoney(Number(value), currency);
  if (field === 'interest' || field === 'early') return bkTermJsonWords(field, value);
  return String(value);
}
/** the interest / early-pay terms (a JSON string or the object) as words; a value that cannot be read is shown as it is */
function bkTermJsonWords(field, value) {
  try {
    var terms = typeof value === 'string' ? JSON.parse(value) : value;
    return field === 'interest'
      ? (terms.on ? terms.rate_pct + '%' : tx('off')) + (terms.grace_days ? ' · ' + txf('{n} days grace', { n: terms.grace_days }) : '')
      : terms.pct + '% ' + txf('within {n} days', { n: terms.within_days });
  } catch (_) {
    return String(value);
  }
}
/** the change events the server lists (newest first): date · what · from → to; `extra(x, index)` may add html to a row (FIN-46: the Terms tab's Undo) */
function bkTermEvents(list, currency, testId, extra) {
  if (!list || !list.length) return '<div class="hint" data-testid="' + testId + '-none">' + esc(tx('No changes yet')) + '</div>';
  return list
    .map(function (x, index) {
      var field = String(x.field || '').replace(/^(customer|supplier)./, '');
      return (
        '<div class="kv" data-testid="' + testId + '-' + index + '"><b style="flex:0 0 96px">' + esc(bkDate(x.at)) + '</b><span>' + esc(tx(BK_TERM_FIELD[field] || field)) + ': ' + esc(bkTermVal(field, x.old, currency)) + ' → ' + esc(bkTermVal(field, x.new, currency)) + '</span>' + (extra ? extra(x, index) : '') + '</div>'
      );
    })
    .join('');
}
/** ⭐ ONE door for a failure's words: the app's verdict table (friendlyErr, app.html) first, the screen's own fallback
 *  when the server said nothing — never a second table here, never a raw message pasted into a pane. */
function bkWhy(e, fallback) {
  var m = (e && e.message) || '';
  if (!m) return fallback || tx('Could not be read');
  return typeof friendlyErr === 'function' ? friendlyErr(e) : m;
}
function bkErr(e) {
  return esc(bkWhy(e, tx('Could not be read')));
}
/** STAFF-BOOKS: a view the server refuses this seat (403: the money reads are the owner's and the auditor's) says so in the server's own sentence, in the ONE empty/refused state (emptyState), never a raw error and never a blank pane.
 *  Any other failure keeps bkErr's words. `what` names the view. */
function bkRefused(e, what) {
  if (!e || e.status !== 403) return bkErr(e);
  return emptyState('🔒', tx(what || 'Not for this sign-in'), esc((typeof CBRoles !== 'undefined' ? CBRoles.refusal(e.code === 'COST_BLIND' ? 'costs' : 'books') : '')) /* UX-224: the one refusal (CBRoles), not the api's long list of who may read; AG-F-06's "ask the owner" is its last words */); /* AG-F-06: a person called Bookkeeper by job title alone has no seat; the answer says what to ask for */
}

/* ══ 1 · THE PANELS' HALF — a chip on each row, a block in each detail pane ═══════════════════════════════════ */
var BK = { dues: null, duesAt: 0, stmt: {}, owed: {}, tab: 'daybook' };
/** the /dues answer becomes the party map (party_id → no · name · balance) every screen reads — one place stores it */
function bkDuesStore(answer) {
  BK.duesRaw = answer; /* the answer as the server sent it: the Day book's to-do counts read it when it lands */
  BK.dues = {};
  BK.duesCur = (answer && answer.currency) || null;
  BK.duesAt = Date.now(); if (typeof window !== 'undefined' && typeof window.cbDuesNav === 'function') window.cbDuesNav(); /* UX-211: the menu may fold Dues into its one side */
  ((answer && answer.parties) || []).forEach(function (item) {
    BK.dues[item.party_id] = item;
  });
  return BK.dues;
}
/** ⭐ A ROW NAMES ITS PARTY (Athi, 2026-10-02): "P-0007 · Chola Auto Care" from the dues map; the name alone if there is no number; never the bare id */
function bkPartyLabel(partyId, fallbackName) {
  var d = partyId && BK.dues && BK.dues[partyId];
  var name = (d && d.name) || fallbackName || '',
    no = d && d.party_no;
  return CBLineWords.partyWords(no, name);
}
/** the balances arrived: the open Dues list and the party lists paint again (each on its own, a failure is logged, never thrown) */
function bkDuesRepaintLists() {
  try {
    var duesList = document.getElementById('bkl_dues') && CBList.get('dues'); /* W15-117: the rows are read again, a cleared party drops off ⚑ Needs you */
    if (duesList) {
      bkNeedsHead();
      duesList.refresh();
    }
  } catch (failure) { bkQuiet('repaint-dues', failure); }
  try {
    if (typeof paintCustList === 'function' && document.getElementById('cu_rows')) paintCustList();
  } catch (failure) { bkQuiet('repaint-customers', failure); }
  try {
    if (typeof paintSupList === 'function' && document.getElementById('sup_rows')) paintSupList();
  } catch (failure) { bkQuiet('repaint-suppliers', failure); }
}
/** the open party block was painted before the balances arrived — repaint that pane (never a modal) */
function bkDuesRepaintOpenParty() {
  try {
    if (document.querySelector('#detailpane [data-testid^="party-books-"]') && typeof paintCustDetail === 'function' && UI.nav === 'customers')
      paintCustDetail();
    if (document.querySelector('#supslide [data-testid^="party-books-"]') && typeof paintSupSlide === 'function') paintSupSlide();
  } catch (failure) { bkQuiet('repaint-open-party', failure); }
}
/** the balances arrived: every list and pane that shows a chip paints again */
function bkDuesRepaint() {
  bkDuesRepaintLists();
  bkDuesRepaintOpenParty();
}
function bkDuesPages(readAskOne) { return CBPageMore.readAllChecked(readAskOne, 'parties', { size: 200, carry: 'asOf', idKey: 'party_id' }); } /* ⭐ PG-1: EVERY dues read goes through here: ONE page of parties (200, then `next`) with the whole set's totals, joined and checked against `total` (page-more.js), nothing summed */
/** ⭐ ONE READ for every row's chip: /dues answers all parties at once (stored balances, not a scan) */
async function booksDuesLoad(force) {
  if (!force && BK.dues && Date.now() - BK.duesAt < 30000) return BK.dues;
  try {
    bkDuesStore(await bkDuesPages(function (more) { return api('booksDues', { query: more }); })); /* WX-P2P-02: no asOf — the server's today is the shop's day */
  } catch (failure) {
    BK.dues = BK.dues || {};
    bkFailedRead('dues', failure, tx('Could not read what parties owe.'), {}); /* the chips stay as they were; the toast says why */
  }
  bkDuesRepaint();
  return BK.dues;
}
/** the chip's colours: warn when they owe you, blue when you owe them */
function partyDueTint(owes) {
  return owes
    ? 'background:var(--warn-tint);color:var(--warn-2);border-color:var(--warn-2)'
    : 'background:var(--blue-tint);color:var(--blue-d);border-color:var(--blue-d)';
}
/** the row chip: what this party owes you (or you them), and the oldest due date */
function partyDueChipHTML(partyId, opts) {
  var owing = BK.dues && BK.dues[partyId];
  if (!owing) return '';
  var no = opts && opts.noNo ? '' : esc(owing.party_no || '') + ' · '; /* CB CRM names the party in the same row: its number is not said twice */
  var balance = Number(owing.balance_minor || 0);
  if (!balance) return '<span class="optchip" data-testid="party-due-' + esc(partyId) + '" style="color:var(--grey)">' + no + tx('settled') + '</span>';
  var owes = balance > 0;
  return (
    '<span class="optchip" data-testid="party-due-' + esc(partyId) + '" title="' + esc(owes ? tx('They owe you') : tx('You owe them')) + (owing.oldest_due ? ' · ' + esc(tx('oldest due')) + ' ' + esc(bkDate(owing.oldest_due)) : '') + '"' + ' style="' + partyDueTint(owes) + '">' + no + esc(bkOwes(balance, BK.duesCur)) + '</span>'
  );
}
/** one label-and-value line of the party block (an empty value reads as a dash) */
function partyKvRow(label, value) {
  return (
    '<div class="kv" style="display:flex;gap:8px;padding:9px 13px;border-bottom:1px dashed var(--line);font-size:var(--fs-2)"><b style="min-width:112px;color:var(--grey);font-weight:600;font-size:var(--fs-1);text-transform:uppercase">' + label + '</b><span style="font-weight:600;flex:1">' + (value == null || value === '' ? '—' : value) + '</span></div>'
  );
}
/** the party block's identity lines (the ledger section only): party no, legal name, nickname, tax ids */
function partyIdentityHTML(dues, partyRow) {
  var taxText = (partyRow.tax_ids || [])
    .map(function (item) {
      return esc(item.scheme) + ' <span class="mono">' + esc(item.value) + '</span>';
    })
    .join(' · ');
  return (
    partyKvRow(tx('Party no'), '<span class="mono" data-testid="party-no">' + esc(dues.party_no || partyRow.party_no || '—') + '</span>') + partyKvRow(tx('Legal name'), esc(partyRow.legal_name || '')) + partyKvRow(tx('Nickname'), esc(partyRow.nickname || '')) + partyKvRow(tx('Tax ids'), taxText)
  );
}
/** the party block's action row: Edit, and Receive (a customer) / Pay (a supplier) */
function partyActionsHTML(kind, partyId) {
  return (
    '<div class="supacts" style="display:flex;gap:7px;padding:9px 13px;flex-wrap:wrap">' + '<button data-cbsid="CMP012-B01"' + bkMountAttribute('CMP012') + ' data-testid="party-edit" onclick="partyEditOpen(\'' + kind + "','" + escJs(partyId) + '\')">' + tx('Edit') + '</button>' + '<button data-cbsid="CMP042-B01"' + bkMountAttribute('CMP042') + ' class="supact-pri" data-testid="party-pay" onclick="payOpen(\'' + kind + "','" + escJs(partyId) + '\')">' + (kind === 'supplier' ? tx('Pay') : tx('Receive')) + '</button></div>'
  );
}
/** the Credit line of a party: its credit days and limit, or a dash for days not set */
function partyCreditWords(partyRow) {
  return (
    (partyRow.credit_days != null ? txf('{n} days', { n: partyRow.credit_days }) : '—') + (partyRow.credit_limit_minor != null ? ' · ' + tx('limit') + ' ' + esc(bkMoney(partyRow.credit_limit_minor)) : '')
  );
}
/** the party's balance in the Ledger block: bold, greyed and light when nothing is owed */
function partyBalanceHtml(balance) {
  return '<b data-testid="party-balance"' + (balance ? '' : ' style="color:var(--grey);font-weight:400"') + '>' + esc(bkOwes(balance, BK.duesCur)) + '</b>';
}
/** the party's oldest due day in words; a dash when nothing is due */
function partyOldestWords(dues) {
  return dues.oldest_due ? esc(bkDate(dues.oldest_due)) : '—';
}
/**
 * ⭐ THE PARTY BLOCK in the Customer detail and the Supplier record: who they are for the ledger (party no, legal
 * name, nickname, tax ids, credit terms), what stands between you (balance, oldest due), their statement, and the
 * one action — Receive (a customer) / Pay (a supplier).
 */
function partyBooksHTML(kind, partyId, row, moneyOnly) {
  /* moneyOnly (the CRM record, C5/C19): the section already has its title, the head has Edit and Pay/Receive - this block is the money and the statement */
  if (!partyId) return '';
  var dues = (BK.dues && BK.dues[partyId]) || {};
  var partyRow = row || {};
  var balance = Number(dues.balance_minor || 0);
  setTimeout(function () {
    partyStatementLoad(partyId);
  }, 0);
  return (
    (moneyOnly ? '' : '<div class="sec">' + tx('Ledger') + '</div>') + '<div class="itab" data-testid="party-books-' + esc(partyId) + '" style="border:1px solid var(--line);border-radius:12px;overflow:hidden;margin-bottom:12px">' + (moneyOnly ? '' : partyIdentityHTML(dues, partyRow)) + partyKvRow(tx('Credit'), partyCreditWords(partyRow)) + partyKvRow(tx('Balance'), partyBalanceHtml(balance)) + partyKvRow(tx('Oldest due'), partyOldestWords(dues)) + (moneyOnly ? '' : partyActionsHTML(kind, partyId)) + '<div id="bk_stmt_' + esc(partyId) + '" data-testid="party-statement" style="padding:9px 13px;font-size:var(--fs-1);color:var(--grey)">' + tx('Reading…') + '</div>' + '</div>'
  );
}
/* fetch a party's statement once and paint it into its box (a second call finds data-done and leaves) */
async function partyStatementLoad(partyId) {
  var box = document.getElementById('bk_stmt_' + partyId);
  if (!box || box.getAttribute('data-done') === '1') return;
  box.setAttribute('data-done', '1');
  if (BK.stmt[partyId]) {
    box.style.color = '';
    box.innerHTML = statementHTML(BK.stmt[partyId]);
    return;
  }
  try {
    var reply = await api('booksStatement', { params: { id: partyId } });
    BK.stmt[partyId] = reply;
    box = document.getElementById('bk_stmt_' + partyId);
    if (!box) return;
    box.style.color = '';
    box.innerHTML = statementHTML(reply);
  } catch (e) {
    box = document.getElementById('bk_stmt_' + partyId);
    if (box) box.innerHTML = bkErr(e);
  }
}
/**
 * ⭐ WHERE AN ENTRY CAME FROM (Athi, 2026-10-01, the first real entry: "where is it referenced to the sale record, how do I
 * connect to the sale record, who has done it?"). The server's `source` (routes/books.js sourceOf) becomes the parts after
 * the entry's word: "Bill C2/26-27/0002 · Counter C2 · Athi" — the number is a link that opens the chit; a walk-in day
 * reads "12 bills · Counter C2". A part the server did not know is left out, never guessed. No source → ''.
 */
/** a walk-in day's "N bills": opens the bills it covers, each one a link to its chit (the server names them in source.bills; without them it is only the count) */
function bkDayBillsLink(s, tid) {
  var word = esc(txn('{count} bill', '{count} bills', s.count));
  if (!s.bills || !s.bills.length) return word;
  var BKD = (BK.dayBills = BK.dayBills || {});
  BKD[tid] = s.bills;
  return (
    '<a data-cbsid="CMP044-C01"' + bkMountAttribute('CMP044') + ' href="#" data-testid="' + esc(tid) + '-bills" onclick="event.stopPropagation();bkDayBillsOpen(\'' + escJs(tid) + '\');return false">' + word + '</a>'
  );
}
/* open the popover listing the bills one day-book entry settled */
function bkDayBillsOpen(testId) {
  var bills = (BK.dayBills || {})[testId] || [];  /* where-used: out-of-scope the mount is bkDialogMount(n): the host screen's own code plus -U2n, so it cannot be one literal */
  ui.dialog({
    mount: bkDialogMount(1),
    pop: 'POP093',
    titleText: txn('{count} bill', '{count} bills', bills.length),
    titleTestid: 'daybills_title',
    body:
      '<div data-testid="daybills_list" style="max-height:54vh;overflow-y:auto">' + bills
        .map(function (item, index) {
          return '<div style="padding:6px 0">' + bkBillPart({ ref: item.ref, chit_id: item.chit_id }, 'daybills-' + index) + '</div>';
        })
        .join('') + '</div>',
    actions: [{ name: 'close', options: { mount: bkDialogMount(1), testid: 'daybills_close' } }]
  });
}
/** a long payment reference, readable: its first and last four (4421…9931) — the full one is on the chit */
function bkShortRef(r) {
  var text = String(r == null ? '' : r).trim();
  return text.length > 10 ? text.slice(0, 4) + '…' + text.slice(-4) : text;
}
var BK_SRC_WORD = { bill: 'Bill', purchase: 'Bill', receipt: 'Receipt', payment: 'Payment', credit_note: 'Credit note', expense: 'Expense', income: 'Income' };
/** the person who serviced it IS the shop itself (an owner, not a counter hand) — the shop's own name, as the session knows it */
function bkIsShopName(n) {
  if (typeof SESSION === 'undefined') return false;
  var shop = SESSION.entity || (SESSION.role === 'entity' ? SESSION.name : '');
  return !!shop && String(n || '').trim() === String(shop).trim();
}
/** the bill's number as a link that opens the chit sheet, with its time — "Bill C2/26-27/0002 12:30" (the word is the caller's) */
function bkBillPart(s, tid, noTime) {
  if (!s || !(s.ref || s.chit_id)) return '';
  var no = s.ref && !cbIsRawId(s.ref) ? '<span class="mono">' + esc(s.ref) + '</span>' : esc(tx('Open')); /* FIN-173: a machine id is never the bill's number */
  var link = s.chit_id
    ? '<a data-cbsid="CMP044-C02"' + bkMountAttribute('CMP044') + ' href="#" data-testid="' + esc(tid) + '" onclick="event.stopPropagation();openChitSheet(\'' + escJs(s.chit_id) + '\');return false">' + no + '</a>'
    : no;
  return link + (s.doc_at && !noTime ? ' <span data-testid="' + esc(tid) + '-at">' + esc(bkTime(s.doc_at)) + '</span>' : '');
}
/* ⭐ HOW IT WAS PAID (Athi, 2026-10-01: "clearly segregate credit, cash, UPI") — a day: each tender with its amount */
function bkHowPart(text, testId, currency) {
  if (!text) return '';
  if (text.kind === 'day' && text.split && text.split.length)
    return text.split
      .map(function (x) {
        return esc(tx(x.how)) + ' ' + esc(bkMoney(x.amount_minor, currency));
      })
      .join(' · ');
  if (text.how)
    return (
      '<span data-testid="' + esc(testId) + '-how">' + esc(tx(text.how)) + (text.how_ref ? ' <span class="mono">' + esc(bkShortRef(text.how_ref)) + '</span>' : '') + '</span>'
    );
  return '';
}
/* ⭐ the person who rang it up is NOT the party (2026-10-02: a 1300 row read as if the shop owed itself) — "rung by", and last. V2-03: an entry carrying the api's posted_by says who made it through the ONE formatter (CBBooksActing.madeByWords), never the till's source.by (a sign-in handle); only a reader with no stamp yet (ledger, statement line) keeps the till's person */
function bkRungPart(source, entry) {
  return source && source.by && !(typeof CBBooksActing !== 'undefined' && CBBooksActing.madeByWho(entry)) ? esc(tx('rung by')) + ' ' + esc(source.by) + (bkIsShopName(source.by) ? ' ' + esc(tx('(owner)')) : '') : '';
}
/* the bill/day part of an entry's source: a walk-in day's bills link, or the kind word (once) and the bill number; '' when it names neither */
function bkSourceBillPart(source, testId, lead) {
  /* ⭐ the kind word ONCE (2026-10-03: "Expense · Expense C2/…"): when the entry's own word already says it, only the number follows */
  var text = BK_SRC_WORD[source.kind] ? tx(BK_SRC_WORD[source.kind]) : '',
    said =
      !!text &&
      String(lead || '')
        .trim()
        .toLowerCase() === text.toLowerCase();
  if (source.kind === 'day') return source.count != null ? bkDayBillsLink(source, testId) : '';
  if (source.ref || source.chit_id) return (text && !said ? esc(text) + ' ' : '') + bkBillPart(source, testId);
  return '';
}
/* the words that say where an entry came from: the kind word once, then its number and who made it */
function bkSourceParts(source, testId, currency, lead, entry) {
  if (!source) return [];
  var out = [];
  var billPart = bkSourceBillPart(source, testId, lead);
  if (billPart) out.push(billPart);
  var howPart = bkHowPart(source, testId, currency);
  if (howPart) out.push(howPart);
  if (source.counter) out.push(esc(counterWord(source.counter)));
  var rung = bkRungPart(source, entry);
  if (rung) out.push(rung);
  return out;
}
/** the entry's own word: Walk-in day · Received · else its narration, what or event type */
function bkEntryHeadWord(entry) {
  return esc(dayBookRowParts(entry).head);
}
/** the entry's own word, then its source: "Sale · Bill … · Counter C2 · Athi" — a walk-in day says "Walk-in day" */
function bkEntryHead(e, tid, cur, party) {
  var s = e && e.source;
  var head = bkEntryHeadWord(e);
  return [head].concat(party ? [esc(party)] : [], bkSourceParts(s, tid, cur, head, e)).join(' · ') + bkRecordedHTML(e, tid);
}
/** the bill's own time of day, in the shop's zone (CBLocale.time) — "beside the bill number" */
function bkTime(ts) {
  try {
    return CBLocale.time(ts) || '';
  } catch (failure) {
    return bkQuiet('time', failure, '');
  }
}
/** the small line under a Day book entry: who made it, from the api's posted_by stamp (V2-03): "Made by Ravi (staff)", "Made by the owner (name not recorded)", "Made automatically", "Maker not recorded" */
function bkPostedByHTML(e) {
  var words = bkPostedByText(e);
  return words ? '<div class="sub" data-testid="db-posted-by">' + esc(words) + '</div>' : '';
}
/** P-H / V2-03: the words of who made an entry, for every row that carries the api's posted_by (Day book; a ledger or statement line whose reader sends none says nothing); ONE writer of the sentence: the shared CBBooksActing.madeByWords, shared with the practice door */
function bkPostedByText(e) {
  return typeof CBBooksActing !== 'undefined' ? CBBooksActing.madeByWords(e) : '';
}
/** a day as the shop's locale writes it; the plain ISO day when the locale cannot */
function bkLocaleDay(value, options) {
  try { return CBLocale.date(value, options); } catch (_) { return String(value).slice(0, 10); }
}
/** the ledger took the entry on another day than the document or the posting date */
function bkEnteredLate(doc, post, rec) {
  return !!((doc && post && doc !== post) || (doc && rec && bkLocaleDay(rec) !== bkLocaleDay(doc)));
}
/**
 * ⭐ BOTH TIMES (Athi, 2026-10-01: "the time the bill was made or the time the entry was accepted? both should be there").
 * The row is the bill's (its date, its time beside the number); when the ledger took it on ANOTHER day — a late bill, a
 * buyer's acceptance days after the invoice — "recorded 01 Oct" follows, muted. Same day → nothing more to say.
 */
function bkRecordedHTML(e, testId) {
  if (!e) return '';
  var source = e.source || {},
    doc = e.doc_date || null,
    post = e.posting_date || e.date || null,
    rec = source.recorded_at || e.recorded_at || null; /* P-H: a typed entry has no source: the api's recorded_at (when the ledger took it) stands in */
  if (!bkEnteredLate(doc, post, rec)) return '';
  return (
    ' <span data-testid="' + esc(testId) + '-rec" style="color:var(--grey);font-weight:400;white-space:nowrap">' + esc(txf('recorded {date}', { date: bkLocaleDay(rec || post, { day: '2-digit', month: 'short', year: '2-digit' }) })) + '</span>'
  );
}
/** opening · each movement with its running balance · closing — the shape every statement has */
/* ── M29 · Reverse from the row ──
 * A statement line names its entry (entry_id, M29 api), so the ONE confirm (cap-entry.js enReverse) runs from the row without a Day book read; the
 * answer repaints THIS row — "reversed by MJ/… — reason" — and the toast says the bills reopened (the API's words). Both statement painters
 * (the CRM record's table, the ledger's CBList) read the same line object, so the row that was pressed is the row that changes. */
/** may this line be reversed from its row: it names its entry, is not already reversed, and is not itself a reversal */
function bkCanReverse(l) {
  return !!(l && l.entry_id && !l.reversed_by && !l.reverses_entry_id && l.event_type !== 'reversal');
}
/* reverse one statement line through the shared reverse dialog, then show the reversal on that line */
function bkReverseLine(line, partyId) {
  if (!bkCanReverse(line) || typeof enReverse !== 'function') return;
  enReverse(line.entry_id, line.entry_no || line.ref, false, function (r, why) {
    bkLineMarkReversed(line, r, why);
    bkReversedRepaintStatement(line, partyId);
    bkReversedRepaintLedger(line);
  });
}
/** a reversed statement line: say which entry reversed it and why, and clear what a payment line still had unapplied */
function bkLineMarkReversed(line, reversal, why) {
  line.reversed_by = (reversal && reversal.entry_no) || '—';
  line.reversed_why = why || null;
  if (line.payment_id) line.unapplied_minor = 0;
}
/** repaint the party's statement box when it holds the line that was just reversed */
function bkReversedRepaintStatement(line, partyId) {
  var st = partyId ? BK.stmt[partyId] : null,
    box = partyId ? document.getElementById('bk_stmt_' + partyId) : null;
  if (st && box && (st.lines || []).indexOf(line) >= 0) box.innerHTML = statementHTML(st, partyId);
}
/** refresh the ledger table when it holds the line that was just reversed */
function bkReversedRepaintLedger(line) {
  if (BK.lt && BK.lt.r && (BK.lt.r.lines || []).indexOf(line) >= 0 && BK.lt.api) BK.lt.api.refresh();
}
function bkStmtReverse(partyId, i) {
  var st = BK.stmt[partyId];
  bkReverseLine(st && st.lines && st.lines[i], partyId);
}
/** the chips a line carries after M29: "reversed by MJ/… — reason" · the advice state (M30: CBAdvice's words — none → nothing) · the Advice button on a payment line */
function bkLineChips(line, testId) {
  return bkReversedChip(line, testId) + bkAdviceChip(line, testId) + bkAdviceButton(line, testId);
}
/** the reversal chip of a ledger line: "Reversed by MJ/… — reason" on the reversed line, "Reverses MJ/…" on its reversal, each number a link to the other line (bkRevLinkHTML) */
function bkReversedChip(line, testId) {
  return line ? bkRevLinkHTML(line, { near: BK.lt.r && BK.lt.r.lines, go: 'bkLgGoto', box: testId + '-rev', chip: true }) : '';
}
/** bring the ledger line of an entry number into view (the reversal, or the entry it reverses), or say it is not on the page */
function bkLgGoto(no) {
  var line = ((BK.lt.r && BK.lt.r.lines) || []).filter(function (item) { return (item.entry_no || item.ref) === no; })[0], node = line ? document.querySelector('[data-testid="stmt-what-' + line._ix + '"]') : null;
  if (node) node.scrollIntoView({ block: 'center' }); else toast(bkNotShownWords(BK.lt.r && BK.lt.r.next));
}
/** the advice-state chip (CBAdvice's words); '' when the line has no advice state or it is none */
function bkAdviceChip(line, testId) {
  if (!(line && line.advice && line.advice.state && line.advice.state !== 'none')) return '';
  return ' <span class="cbl-chip" data-testid="' + esc(testId) + '-adv">' + esc(bkAdviceWords(line.advice)) + '</span>';
}
/** M30: every recorded payment line offers the advice (send on rail · share off rail); whether THIS login may is the server's answer, painted by the unit */
function bkAdviceButton(line, testId) {
  if (!(line && line.payment_id && !line.reversed_by && !line.reverses_entry_id && typeof CBAdvice !== 'undefined')) return '';
  return (
    ' <button data-cbsid="CMP042-B20"' + bkMountAttribute('CMP042') + ' type="button" class="cbl-btn" data-testid="' + esc(testId) + '-advbtn" data-adv="' + esc(line.payment_id) + '" onclick="event.stopPropagation();bkAdviceToggle(this)">✉ ' + esc(tx('Advice')) + '</button>'
  );
}
/** the chip words for an advice state — the unit's own (one vocabulary on the row and under the outcome) */
function bkAdviceWords(a) {
  return typeof CBAdvice !== 'undefined' ? CBAdvice.stateWords(a) : a && a.state ? tx('advice') + ' ' + tx(a.state) : '';
}
/** the page the advice unit sits in: accounts · crm · app */
function bkAdviceHostPage() {
  if (typeof ACCOUNTS_PAGE !== 'undefined') return 'accounts';
  return typeof CRM !== 'undefined' ? 'crm' : 'app';
}
/**
 * M30 · the Advice button on a statement row: mounts CBAdvice (app/rail-advice.js) right under the row's details, once; a second press folds it.
 * The unit reads GET /payments/:id/advice itself and paints Send / Share with the server's may; its cb:rail / onDone flips THIS row's chip
 * locally (every line object that is this payment, on the CRM table and the ledger list alike), never the screen.
 */
function bkAdviceToggle(btn) {
  var pid = btn && btn.getAttribute('data-adv');
  if (!pid) return;
  var cell = btn.closest('td,div') || btn.parentNode,
    host = cell.querySelector('[data-adv-host="' + pid + '"]');
  if (host) {
    host.remove();
    return;
  }
  host = document.createElement('div');
  host.setAttribute('data-adv-host', pid);
  host.setAttribute('data-testid', 'adv-host');
  host.style.marginTop = '6px';
  btn.insertAdjacentElement('afterend', host);
  var party = BK.lt && BK.lt.sel && BK.lt.sel.party ? bkPartyLabel(BK.lt.sel.party) : '';
  CBAdvice.mount(host, {
    payment_id: pid,
    party: party || undefined,
    context: { host: bkAdviceHostPage() },
    onDone: function (res) {
      bkAdviceFlip(pid, res, cell);
    }
  });
}
/** every line object that is this payment — on the CRM statement tables and on the ledger list alike */
function bkLinesOfPayment(pid) {
  var lines = [];
  Object.keys(BK.stmt || {}).forEach(function (item) {
    ((BK.stmt[item] && BK.stmt[item].lines) || []).forEach(function (entry) {
      if (entry.payment_id === pid) lines.push(entry);
    });
  });
  ((BK.lt && BK.lt.r && BK.lt.r.lines) || []).forEach(function (item) {
    if (item.payment_id === pid) lines.push(item);
  });
  return lines;
}
/** the row after an advice went: the line objects remember the state, the chip beside the button repaints — no re-read */
function bkAdviceFlip(pid, res, cell) {
  var lines = bkLinesOfPayment(pid);
  lines.forEach(function (item) {
    item.advice = Object.assign({}, item.advice || {}, res);
  });
  var chip = cell && cell.querySelector('[data-testid$="-adv"]'),
    node = cell && cell.querySelector('[data-adv="' + pid + '"]');
  var words = bkAdviceWords(res);
  if (chip) chip.textContent = words;
  else if (node && words) {
    chip = document.createElement('span');
    chip.className = 'cbl-chip';
    chip.setAttribute('data-testid', (node.getAttribute('data-testid') || '').replace(/-advbtn$/, '-adv'));
    chip.textContent = words;
    node.insertAdjacentElement('beforebegin', chip);
    node.insertAdjacentText('beforebegin', ' ');
  }
}
/** the "Reverse" button on a statement line that is a payment which may be reversed; nothing otherwise */
function bkStmtReverseLink(item, index, pid) {
  return (
    pid && item.payment_id && bkCanReverse(item) && typeof enReverse === 'function'
      ? ' <button data-cbsid="CMP042-B21"' + bkMountAttribute('CMP042') + ' type="button" class="cbl-btn" data-testid="stmt-reverse-' + index + '" onclick="event.stopPropagation();bkStmtReverse(\'' + escJs(pid) + "'," + index + ')">↩ ' + esc(tx('Reverse')) + '</button>'
      : ''
  );
}
/** the click-to-open attribute of a statement row: a line that came from a chit opens its sheet */
function bkStmtRowOpenAttrs(item) {
  return item.source_chit_id ? ' style="cursor:pointer" onclick="openChitSheet(\'' + escJs(item.source_chit_id) + '\')"' : '';
}
/** the money text of a statement debit or credit cell: empty when the line has none on that side */
function bkStmtAmountText(minor, currency) {
  return minor === null ? esc(tx('hidden')) : minor ? esc(bkMoney(minor, currency)) : '';
}
/** one line of a party's statement: date, what (entry, who posted it, chips, Reverse link), debit, credit and the running balance */
function bkStmtRowHTML(item, index, statement, partyId) {
  var currency = statement && statement.currency,
    pid = partyId || (statement && statement.party_id) || '';
  var reversed = bkStmtReverseLink(item, index, pid);
  return (
    '<tr' + bkStmtRowOpenAttrs(item) + '><td data-l="' + esc(tx('Date')) + '">' + esc(bkDate(item.date)) + '</td><td data-l="' + esc(tx('What')) + '" data-testid="stmt-what-' + index + '">' + bkEntryHead(item, 'stmt-src-' + index, currency, bkPartyLabel(item.party_id || partyId || (statement && statement.party_id), item.party_name)) + bkPostedByHTML(item) /* P-H: who made it, from made_by in the api answer */ + (item.ref ? ' <span class="mono">' + esc(item.ref) + '</span>' : '') + bkLineChips(item, 'stmt-' + index) + reversed + '</td>' + '<td class="num" data-l="' + esc(tx('Debit')) + '">' + bkStmtAmountText(item.dr_minor, currency) + '</td><td class="num" data-l="' + esc(tx('Credit')) + '">' + bkStmtAmountText(item.cr_minor, currency) + '</td><td class="num" data-l="' + esc(tx('Balance')) + '"><b>' + esc(bkDrCr(item.running_minor, currency)) + '</b></td></tr>'
  );
}
/* the statement table of one party: lines with their running balance, reverse links and chips */
function statementHTML(statement, partyId) {
  var currency = statement && statement.currency,
    pid = partyId || (statement && statement.party_id) || '';
  var rows = ((statement && statement.lines) || [])
    .map(function (item, index) {
      return bkStmtRowHTML(item, index, statement, partyId);
    })
    .join('');
  return (
    '<table class="bktab" style="width:100%;border-collapse:collapse;font-size:var(--fs-1)"><thead><tr><th>' + tx('Date') + '</th><th>' + tx('What') + '</th><th class="num">' + tx('Debit') + '</th><th class="num">' + tx('Credit') + '</th><th class="num">' + tx('Balance') + '</th></tr></thead><tbody>' + '<tr><td></td><td><i>' + tx('Opening') + '</i></td><td></td><td></td><td class="num" data-l="' + esc(tx('Balance')) + '" data-testid="stmt-opening">' + esc(bkDrCr(statement && statement.opening_minor, currency)) + '</td></tr>' + rows + '<tr><td></td><td><b>' + tx('Closing') + '</b></td><td></td><td></td><td class="num" data-l="' + esc(tx('Balance')) + '" data-testid="stmt-closing"><b>' + esc(bkDrCr(statement && statement.closing_minor, currency)) + '</b></td></tr></tbody></table>'
  );
}
/* ══ 2 · RECEIVE / PAY — ONE unit (M27, SPEC-payments §1.1 · §5): the amount, how, the bills table, the band, Record, the outcome ══
   One call (booksPayRecord, M26) posts the payment and settles the bills together; /payments/preview paints the bills table and the
   duplicate band. There is no "Later": "Keep it as an advance" is a switch that says what it does. The words of every warning and of
   the outcome come from the server; this unit paints them. */
var PAY_FORM = null;
/** the name for the sheet title: the row's own string when it handed one, else the { name } of a prefill object, else "" (CB Finance hands { name, after }: the row's name AND the list to re-read) */
function payNameOf(rowName, prefill) {
  return rowName || (typeof prefill.name === 'string' ? prefill.name : '');
}
/**
 * The third argument (every other door calls payOpen(kind, partyId) as before) is ONE of:
 *   a name (string) — the Dues / CB Finance row's own name, for pages that load no party lists (WX-O2C);
 *   pre — BR1's payment advice the Bank page read: { amount_minor, mode, reference, name, bills } (payPrefill);
 *   opt (F4) — { offer, after }: offer = the server's early-pay offer for one bill (GET /dues?side=supplier&finance=1 → payable.early: { words,
 *          pay_minor, record, gst_note, valid }) — its sentence sits under Amount, the amount starts at the server's pay_minor, and after Record the
 *          discount is offered as the owner's journal (record.body, sent as given) beside a GST credit note button the server greys with its sentence.
 *          Nothing here works out a discount. after = called when this form wrote something (a payment, a discount) — CB Finance re-reads its list.
 */
/** the state of one opened Receive / Pay form: who, a fresh ref, no acknowledgements yet, the offer and what follows it */
function payFresh(kind, partyId, name, offer, opened) {
  return { kind: kind, partyId: partyId, name: name, ref: bkRef(), seq: 0, ack: [], advice: false, preview: null, offer: offer, after: opened.after || null };
}
/** the sheet's body: Amount · date · How · Reference · cheque fields · advance switch · the band, the left line, the bills table and the why line */
function payFormHtml(kind, offer) {
  return (
    '<label>' + tx('Amount') + '' + bkMoneyInput({ id: 'pay_amt', on: 'payPreviewSoon()', minor: offer ? offer.pay_minor : null, extra: 'required data-required-msg="' + esc(tx('Type the amount')) + '"' }) + '</label>' + (offer ? '<div data-testid="pay_offer" style="font-size:var(--fs-1);color:var(--grey)">' + esc(offer.words) + '</div>' : '') + payDateField(kind) + '<label>' + tx('How') + '<select data-cbsid="CMP041-S01"' + bkMountAttribute('CMP041') + ' class="inp" id="pay_mode" data-testid="pay_mode" onchange="payModePaint()"><option value="cash">' + tx('Cash') + '</option>' + payModeOpts() + '<option value="bank">' + tx('Bank') + '</option><option value="card">' + tx('Card') + '</option><option value="cheque">' + tx('Cheque') + '</option></select></label>' + (typeof CBPayInto !== 'undefined' ? CBPayInto.slot() : '') + '<label>' + tx('Reference') + '<input data-cbsid="CMP040-I01"' + bkMountAttribute('CMP040') + ' class="inp" id="pay_ref" data-testid="pay_ref" style="width:100%"></label>' + '<div id="pay_chq" hidden style="gap:6px"><input data-cbsid="CMP040-I01"' + bkMountAttribute('CMP040') + ' class="inp" id="pay_chqno" data-testid="pay_chqno" placeholder="' + esc(tx('Cheque no')) + '"><input data-cbsid="CMP040-I01"' + bkMountAttribute('CMP040') + ' class="inp" id="pay_bank" placeholder="' + esc(tx('Bank')) + '"><input data-cbsid="CMP040-I02"' + bkMountAttribute('CMP040') + ' class="inp" id="pay_chqdate" type="date" data-cbdate></div>' + '<div style="display:flex;gap:8px;align-items:center"><input data-cbsid="CMP040-I03"' + bkMountAttribute('CMP040') + ' type="checkbox" id="pay_adv" data-testid="pay_adv" onchange="payAdvToggle()"><label for="pay_adv" style="display:inline;margin:0">' + tx('Keep as advance') + '</label></div>' + '<div id="pay_band" data-testid="pay_band" role="alert" hidden class="payband" style="border:1px solid var(--warn-2);border-radius:6px;padding:8px;font-size:var(--fs-1)"></div>' + '<div data-testid="pay_left" id="pay_left" style="font-size:var(--fs-1)"></div>' + '<div id="pay_bills" data-testid="pay_bills"></div>' + '<div id="pay_why" data-testid="pay_why" style="color:var(--warn-2);font-size:var(--fs-1)"></div>' + ''
  );
}
/** the sheet's footer: Cancel · Record (· "Not paid yet — remind me" on Receive) */
function payFootHtml(kind) {
  return (
    '<button data-cbsid="CMP003-B01"' + bkMountAttribute('CMP003') + ' onclick="closeModal()">' + tx('Cancel') + '</button><button data-cbsid="CMP042-B02"' + bkMountAttribute('CMP042') + bkTapAttribute() + ' class="pri" data-testid="pay_record" data-sheet-save onclick="payRecord()">' + tx('Record') + '</button>' + (kind === 'supplier' || (typeof bkMayRemind === 'function' && !bkMayRemind()) ? '' : '<button data-cbsid="CMP042-B03"' + bkMountAttribute('CMP042') + bkTapAttribute() + ' data-testid="pay_remind" onclick="payRemind()">' + tx('Not paid yet — remind me') + '</button>')
  );
}
/** the row the ONE dues read holds for a party, or an empty row */
function payDueRow(partyId) {
  return (BK.dues && BK.dues[partyId]) || {};
}
/** what the opener handed over when it is an object carrying an offer or an after-callback; else an empty object */
function payGivenOf(prefill) {
  return prefill && typeof prefill === 'object' && ('offer' in prefill || 'after' in prefill) ? prefill : {};
}
/** the name the pay sheet opens with: the party row's, else the dues row's, else the one the row handed, else none */
function payOpenName(partyRow, dueRow, typedName) {
  return partyNameOf(partyRow) || dueRow.name || typedName || '';
}
/** open the payment sheet for a party: its kind, who it is, and the amount the page pre-fills */
function payOpen(kind, partyId, prefill) {
  var partyRow = partyRowOf(kind, partyId) || {};
  /* ⚠️ WX-P2P-10 + WX-O2C (2026-10-13, the real stack): on CB Accounts / Receivables / CB Finance (no supplier / customer list loaded) the sheet
     opened as "Pay ·" / "Receive · " — no name until the preview answered. The row that opened it holds the name: BK.dues (the one dues read), or
     the name the Dues / Finance row hands (a string). A prefill object (bank rec) still carries its own name; the preview's party.name wins later. */
  var dueRow = payDueRow(partyId), typedName = typeof prefill === 'string' ? prefill : '';
  var given = payGivenOf(prefill),
    offer = given.offer && given.offer.valid ? given.offer : null;
  typedName = payNameOf(typedName, given);
  if (typeof prefill === 'string' || given === prefill) prefill = null;
  PAY_FORM = payFresh(kind, partyId, payOpenName(partyRow, dueRow, typedName), offer, given); /* one ref per opened form */  /* where-used: out-of-scope the mount is bkDialogMount(n): the host screen's own code plus -U2n, so it cannot be one literal */
  ui.dialog({
    mount: bkDialogMount(3), pop: 'POP090', titleId: 'pay_title', titleTestid: 'pay_title', bodyId: 'pay_body',
    titleText: (kind === 'supplier' ? tx('Pay') : tx('Receive')) + ' · ' + PAY_FORM.name,
    bodyStyle: 'display:flex;flex-direction:column;gap:8px',
    body: payFormHtml(kind, offer),
    footId: 'pay_foot', footerHtml: payFootHtml(kind)
  });
  payPaint();
  if (typeof CBPayInto !== 'undefined') CBPayInto.fill(payMode()).catch(function (failure) { cbQuiet('pay: the account choice was not drawn', failure); });
  payOpenFill(kind, dueRow, prefill, offer);
}
/** after the first paint: a given prefill, else the dues figure the list already carries (opens FILLED, Bank first, the bills table at once), else the offered amount's bills */
function payOpenFill(kind, dueRow, prefill, offer) {
  var fill = prefill || (offer ? null : payOpenTotal(kind, dueRow));
  if (fill) payPrefill(fill);
  else if (offer) payPreviewSoon(0); /* F4: the amount came filled in: read its bills now */
}
/** the open total of a party as the ONE dues read carries it (BK.dues balance_minor — never recomputed): Receive needs it owed to us, Pay owed by us; else null (nothing to prefill). payhold-1224: it is the QUESTION the sheet opens with (owed), which the server's first answer may lower (payOpeningAnswered); held = the row itself says part is in dispute, so the box waits for that answer */
function payOpenTotal(kind, dueRow) {
  var minor = Number((dueRow && dueRow.balance_minor) || 0);
  return (kind === 'supplier' ? minor < 0 : minor > 0) ? { amount_minor: Math.abs(minor), mode: 'bank', owed: true, held: kind === 'supplier' && !!Number(dueRow.disputed_minor) } : null;
}
/**
 * BR1 · a payment the OTHER PARTY already told us about (their payment advice chit, read by the Bank page): the amount, How (the statement's
 * own ledger), their reference and the bills the chit settles are placed — the person still presses Record, and the ONE books writer
 * (POST /payments) decides. pre = { amount_minor, mode, reference, name, bills: [{ ref_chit_id, applied_minor }] }
 */
function payPrefill(offer) {
  PAY_FORM.pre = offer;
  PAY_FORM.opening = offer.owed ? offer : null;
  payNameAdopt(offer.name);
  var amountBox = document.getElementById('pay_amt');
  if (amountBox && offer.amount_minor > 0 && !(offer.owed && offer.held)) amountBox.value = bkMinorText(offer.amount_minor);
  var modeBox = document.getElementById('pay_mode');
  if (modeBox && offer.mode) {
    modeBox.value = offer.mode;
    payModePaint();
  }
  var refBox = document.getElementById('pay_ref');
  if (refBox && offer.reference) refBox.value = offer.reference;
  payPreviewSoon(0);
}
/** the bills the advice names take the amounts it names; the others 0 — only when the advice's bills are among the open ones (else the server's proposal stands) */
function payPreBills(reply) {
  var bills = (PAY_FORM.pre && PAY_FORM.pre.bills) || [],
    rows = (reply && reply.proposal) || [],
    billOf = function (item) { return bills.filter(function (bill) { return bill.ref_chit_id === item.against_ref; })[0]; };
  if (!bills.length || !rows.some(billOf)) return;
  rows.forEach(function (item) {
    var advised = billOf(item);
    item.apply_minor = advised ? Math.min(advised.applied_minor != null ? advised.applied_minor : item.open_minor, item.open_minor) : 0;
  });
}
/** F4: the early-pay step under the Pay outcome — the owner's journal (the server's ready body, one client_ref) and the GST credit note the server greys */
function payDiscHTML(early) {
  var rec = early.record || { ok: false },
    gstNote = early.gst_note || { ok: false };
  return (
    '<div data-testid="pay_disc" style="display:flex;flex-direction:column;gap:6px;border-top:1px solid var(--line,#e6dcc6);padding-top:8px">' + '<span data-testid="pay_disc_words">' + esc(early.words) + '</span>' + '<span style="display:flex;gap:8px;flex-wrap:wrap"><button data-cbsid="CMP042-B24"' + bkMountAttribute('CMP042') + bkTapAttribute() + ' type="button" class="pri" data-testid="pay_disc_record" onclick="payDiscRecord(this)"' + (rec.ok ? '' : ' disabled aria-disabled="true"') + '>' + esc(tx('Record discount')) + '</button>' + '<button data-cbsid="CMP042-B22"' + bkMountAttribute('CMP042') + bkTapAttribute() + ' type="button" data-testid="pay_gst_note" disabled aria-disabled="true">' + esc(tx('GST credit note')) + '</button></span>' + (rec.ok ? '' : '<span class="hint" data-testid="pay_disc_why_not">' + esc(rec.say || '') + '</span>') + '<span class="hint" data-testid="pay_gst_why">' + esc(gstNote.say || '') + '</span>' + '<span id="pay_disc_out" data-testid="pay_disc_out" class="hint"></span></div>'
  );
}
/* record the early-pay discount the server offered, as its ready entry body */
function payDiscRecord(btn) {
  var discountOffer = PAY_FORM && PAY_FORM.offer;
  if (!discountOffer || !discountOffer.record || !discountOffer.record.ok) return;
  return CBAction.run(
    btn,
    function () {
      return api('booksEntryPost', { body: Object.assign({ date: bkToday() }, discountOffer.record.body) });
    },
    {
      key: 'pay-disc:' + discountOffer.record.body.client_ref,
      out: 'pay_disc_out',
      failed: tx('Could not record the discount'),
      /* the outcome where it happened: the button becomes the fact (a second press would only replay the same client_ref) */
      outcome: function (r) {
        var node = document.createElement('span');
        node.className = 'tag green';
        node.setAttribute('data-testid', 'pay_disc_done');
        node.textContent = '✓ ' + tx('Discount recorded') + (r && r.entry_no ? ' · ' + r.entry_no : '');
        btn.replaceWith(node);
        if (PAY_FORM && PAY_FORM.after) PAY_FORM.after();
      }
    }
  );
}
/** "Not paid yet — remind me" (SPEC-payments D3): nothing posts; it is the Remind of the Dues row — a message on the oldest open bill */
function payRemind() {
  if (!PAY_FORM) return;
  var id = PAY_FORM.partyId;
  closeModal();
  return bkRemind(id, null);
}
function payDirection() {
  return PAY_FORM.kind === 'supplier' ? 'out' : 'in';
}
function payMode() {
  return (document.getElementById('pay_mode') || {}).value;
}
function payModePaint() {
  var node = document.getElementById('pay_chq'),
    on = payMode() === 'cheque';
  if (typeof CBPayInto !== 'undefined') CBPayInto.show(payMode());
  if (node) {
    node.hidden = !on;
    node.style.display = on ? 'flex' : '';
  }
  if (payBillsHidden() === !!PAY_FORM.billsHidden) payWarningsPaint(); /* the table keeps what was typed unless the cheque switch hides or shows it */
  else payPaint();
}
function payAdvToggle() {
  PAY_FORM.advice = !!(document.getElementById('pay_adv') || {}).checked;
  PAY_FORM.ack = [];
  payPreviewSoon(0);
}
/** BANK-PICK-PARTY-1 (walk row 38): the day the money moved, today unless said; never booked on a day nobody chose */
/** the one sentence about how far back the books look for the same money (api lib/books.js: a receipt recorded in the last 24 hours and dated the shop's today); the Receive form and the Bank's keep-on-account line both say it */
function bkPayWindowWords() {
  return tx('We warn you if the same amount was already recorded today. Older ones are not checked.');
}
function payDateField(kind) {
  return (
    '<label>' + tx(kind === 'supplier' ? 'Date paid' : 'Date received') + '<input data-cbsid="CMP040-I02"' + bkMountAttribute('CMP040') + ' class="inp" id="pay_date" data-testid="pay_date" type="date" data-cbdate required value="' + esc(bkToday()) + '" max="' + esc(bkToday()) + '" min="' + esc((typeof bkBooksStart === 'function' && bkBooksStart()) || '') + '"></label>' + (kind === 'supplier' ? '' : '<small class="hint" data-testid="pay_window">' + esc(bkPayWindowWords()) + '</small>')
  );
}
/** true (and says why in the form) when the date field was cleared: a payment is never booked on a day nobody chose */
function payDayMissing(node) {
  if (payDay()) return false;
  if (node) node.textContent = tx('Choose the date the money moved');
  return true;
}
/**
 * ⭐⭐ THE ONE PLACE W1's TRIGGER LIVES (owner, 2026-10-08: W1 "nothing owed" fires ONLY when the payment carries an allocation — bills
 * chosen). The server asks the same question of the same body (lib/books.js duplicateWarnings: `allocating`), so what this returns
 * is what makes W1 fire or stay silent. Change it here, and only here.
 *   · "Keep it as an advance" on, or a cheque (it settles nothing until it clears) → allocate: 'none'   — no bills meant, no W1
 *   · bills on screen and every one set to 0                                        → allocate: 'none'   — an advance on purpose (not when every bill is held by a dispute: nothing could take money, payAdvanceMeant)
 *   · otherwise                                                                      → allocate: 'oldest_first' (+ the ticked list, once recorded)
 */
function payIntent(forRecord) {
  if (PAY_FORM.advice || payMode() === 'cheque') return { allocate: 'none' };
  var shown = PAY_FORM.preview && PAY_FORM.preview.proposal && PAY_FORM.preview.proposal.length,
    rows = forRecord ? payAllocs().filter(function (alloc) { return alloc.amount_minor > 0; }) : [];
  if (forRecord && shown && payAdvanceMeant(rows)) return { allocate: 'none' };
  var intent = { allocate: 'oldest_first' };
  if (rows.length)
    intent.allocations = rows.map(function (x) {
      return { against_ref: x.against_ref, amount_minor: x.amount_minor };
    });
  return intent;
}
/** every Apply box at 0 means "an advance on purpose", unless every bill on screen is held by a dispute (payhold-1224): then nothing could take money, so the payment is sent as meant for bills and the SERVER asks (W1, the dispute named) */
function payAdvanceMeant(rows) {
  return !rows.length && !(PAY_FORM.heldByDispute && PAY_FORM.preview.proposal.every(function (row) { return row.disputed; })); /* heldByDispute is the server's own held answer: null on a Receive sheet, so that side is as before */
}
var payTimer = null;
function payPreviewSoon(ms) {
  if (ms == null && PAY_FORM) PAY_FORM.opening = null; /* no delay given = the person typed (the Amount box's own call): their amount stands, the opening question is over */
  clearTimeout(payTimer);
  payTimer = setTimeout(payPreview, ms == null ? 300 : ms);
}
/** W15-96: a payment OUT asks the server to check the bills' holds too; a receipt does not */
function payChecksAsked() {
  return payDirection() === 'out' ? true : undefined;
}
/** the sheet's title says who it is for: take a name the open form did not have yet (a prefill's, or the server's answer's) and write it in the title */
function payNameAdopt(name) {
  if (PAY_FORM.name || !name) return;
  PAY_FORM.name = name;
  var title = document.getElementById('pay_title');
  if (title) title.textContent = (PAY_FORM.kind === 'supplier' ? tx('Pay') : tx('Receive')) + ' · ' + PAY_FORM.name;
}
/** the sheet's title says who it is for once the server's own answer names the party (a door that holds no party list: the CRM record) */
function payTitleFromReply(reply) {
  payNameAdopt(reply.party && reply.party.name);
}
/** the preview's answer lands: keep it, drop the old acknowledgements, place the advice's bill amounts, clear the why line and paint */
function payPreviewLanded(reply, amount) {
  PAY_FORM.heldByDispute = reply.held || null; /* payhold-1224: the part a dispute holds, in the server's own figure and sentence (null: none, an older answer, or a reader who may not see costs) */
  if (payOpeningAnswered(reply, amount)) return;
  PAY_FORM.preview = reply;
  PAY_FORM.ack = [];
  PAY_FORM.amount = amount;
  payPreBills(reply);
  payTitleFromReply(reply);
  var whyLine = document.getElementById('pay_why');
  if (whyLine) whyLine.textContent = '';
  payPaint();
}
/**
 * payhold-1224 · the sheet's FIRST answer decides the amount it opens with: the dues figure, unless the server marks a held bill (a dispute holds a bill from payment). Then the
 * box takes the server's own apply_minor (what that figure settles on the bills NOT held); nothing is worked out here. true = the box changed, so this answer is not the preview:
 * a lower amount is read again; nothing payable leaves the bills on screen with no amount and no question yet. */
function payOpeningAnswered(reply, amount) {
  var opening = PAY_FORM.opening, box = document.getElementById('pay_amt');
  PAY_FORM.opening = null;
  if (!box || !payOpeningIsAsked(opening, amount)) return false;
  var fill = payOpeningFill(reply, amount);
  box.value = fill > 0 ? bkMinorText(fill) : '';
  if (fill === amount) return false;
  if (fill > 0) payPreview();
  else payNothingPayable(reply);
  return true;
}
/** is this the answer to the opening question, with the box still as the sheet left it? (the person typed meanwhile: their amount stands) */
function payOpeningIsAsked(opening, amount) {
  var shown = bkMoneyRead('pay_amt');
  return !!opening && amount === opening.amount_minor && !(shown > 0 && shown !== amount); /* sum-ok: identity checks only (same question, same box), no figure is judged */
}
/** the server's apply_minor when its answer marks a held bill and says the figure; else the amount asked (nothing held, an older answer, a reader who may not see costs) */
function payOpeningFill(reply, amount) {
  var marked = PAY_FORM.kind === 'supplier' && (reply.proposal || []).some(function (row) { return row.disputed; }); /* the owner's line covers a bill WE OWE: a receipt opens as before */
  return marked && typeof reply.apply_minor === 'number' ? reply.apply_minor : amount;
}
/** nothing is payable now: the bills stay on screen (the held one greyed) under the held sentence, with no amount and so no question yet */
function payNothingPayable(reply) {
  PAY_FORM.preview = Object.assign({}, reply, { warnings: [], words: '' });
  PAY_FORM.ack = [];
  PAY_FORM.amount = 0;
  payPaint();
}
/** the amount the preview is asked about: the box's, or (the box still waiting for the first answer) the dues figure the sheet opened with */
function payAmountAsked() {
  var typed = bkMoneyRead('pay_amt'), opening = PAY_FORM.opening;
  return !(typed > 0) && opening && opening.held ? opening.amount_minor : typed;
}
/** the preview call itself: the party, the direction and the amount; the server's answer (the bills, the warnings) comes back whole */
function payPreviewRead(amount) {
  var intent = payIntent(false);
  return api('booksPayPreview', {
    body: { party_id: PAY_FORM.partyId, direction: payDirection(), amount_minor: amount, currency: bkCur(), allocate: intent.allocate, checks: payChecksAsked() } /* W15-96: the bills' holds and tax-invoice flags ride with the bills */
  });
}
/** the bills table, the line under it and the band all come from ONE read: /payments/preview (no write) */
async function payPreview() {
  if (!PAY_FORM || PAY_FORM.done) return;
  var amount = payAmountAsked();
  if (!(amount > 0)) {
    PAY_FORM.preview = null;
    PAY_FORM.ack = [];
    payPaint();
    return;
  }
  if (PAY_FORM.reading) {
    PAY_FORM.again = true;
    return;
  }
  PAY_FORM.reading = true;
  var ticket = ++PAY_FORM.seq,
    form = PAY_FORM;
  try {
    var reply = await payPreviewRead(amount);
    if (PAY_FORM === form && ticket === PAY_FORM.seq) payPreviewLanded(reply, amount);
  } catch (e) {
    payPreviewFailed(e, form);
  }
  payPreviewReadEnded(form);
}
/** a bills read that failed: say why in the form, when it is still the open one */
function payPreviewFailed(failure, form) {
  var whyLine = document.getElementById('pay_why');
  if (PAY_FORM === form && whyLine) whyLine.textContent = bkWhy(failure, tx('Could not read the bills'));
}
/** the read is over: free the form, and read again when the amount changed meanwhile */
function payPreviewReadEnded(form) {
  if (PAY_FORM !== form) return;
  PAY_FORM.reading = false;
  if (PAY_FORM.again) {
    PAY_FORM.again = false;
    payPreview();
  }
}
/** the acknowledgements sent: each code with the FIGURE the warning showed ({ code, over_minor }) when it carries one, else the bare code (FIN-53: a stale figure is asked again by the server) */
function payAckList(codes, warnings) {
  return (codes || []).map(function (code) {
    var shown = (warnings || []).find(function (item) { return item.code === code && item.over_minor != null; });
    return shown ? { code: code, over_minor: shown.over_minor } : code;
  });
}
function payOpenWarnings() {
  return ((PAY_FORM.preview && PAY_FORM.preview.warnings) || []).filter(function (item) { return PAY_FORM.ack.indexOf(item.code) < 0; });
}
/** the band's own question after a W1/W2: with a part held by a dispute the server's words already say why, so it asks "anyway" (nothing was paid before) */
function payBandAsk() {
  if (PAY_FORM.heldByDispute) return PAY_FORM.kind === 'supplier' ? 'Pay {amt} anyway?' : 'Receive {amt} anyway?';
  var repeat = payOpenWarnings().some(function (item) { return item.code === 'same_again'; }); /* W2-44: "again" only when the same money was already recorded */
  if (repeat) return PAY_FORM.kind === 'supplier' ? 'Pay {amt} again as an advance?' : 'Receive {amt} again as an advance?';
  return PAY_FORM.kind === 'supplier' ? 'Pay {amt} and keep the extra as an advance?' : 'Receive {amt} and keep the extra as an advance?';
}
/** the band under the bills: the warnings in the server's words and the yes/no that answers them (empty when there is nothing to say) */
function payBandPaint(band, list) {
  if (band) {
    band.hidden = !list.length;
    /* ⚠️ WX-P2P-11 (2026-10-13, the real stack): the band's yes said "Pay as advance" for EVERY warning — a second genuine payment to the same
       supplier today ("the last bill was settled by PY/… today", the duplicate rule) offered only an advance, though pressing it applies the bills
       on screen exactly as Record would. The words follow the warning: an advance only when nothing is owed / too much is paid. */
    var asAdvance = list.some(function (item) { return item.code === 'nothing_owed' || item.code === 'excess'; });
    band.innerHTML = !list.length
      ? ''
      : '<div data-testid="pay_band_words">' + list.map(function (item) { return esc(item.words); }).join(' ') + (asAdvance
          ? ' ' + esc(txf(payBandAsk(), { amt: bkMoney(PAY_FORM.amount) }))
          : '') + '</div><div style="display:flex;gap:8px;margin-top:6px"><button data-cbsid="CMP042-B25"' + bkMountAttribute('CMP042') + bkTapAttribute() + ' class="act" data-testid="pay_ack" onclick="payRecord(true)">' + esc(
          asAdvance ? (PAY_FORM.kind === 'supplier' ? tx('Pay as advance') : tx('Receive as advance')) : PAY_FORM.kind === 'supplier' ? tx('Pay anyway') : tx('Receive anyway')
        ) + '</button>' + '<button data-cbsid="CMP003-B01"' + bkMountAttribute('CMP003') + ' class="act ghost" data-testid="pay_band_cancel" onclick="closeModal()">' + tx('Cancel') + '</button></div>';
  }
}
/** one bill of the table: its number (with the dispute chip and flags), due date, open amount and the Apply box */
function payBillRowHtml(item, index) {
  return (
    '<tr data-testid="alloc-row-' +
    index +
    '"><td class="mono">' +
    esc(bkBillNo(item.bill_no, item.against_ref, item.date || item.due_date, docWordOfSide(PAY_FORM.kind) === 'Invoice')) +
    (item.disputed ? ' <span class="optchip" style="color:var(--warn-2)">' + tx(CB_SAID.dispute) + '</span>' : '') +
    bkBillFlags(item) +
    '</td><td>' +
    esc(bkDate(item.due_date)) +
    '</td><td class="num">' +
    (item.open_minor == null ? '<span class="sub" data-testid="alloc-hidden-' + index + '">' + esc(tx('hidden')) + '</span>' : esc(bkMoney(item.open_minor))) /* ⭐ RAIL-146n: the server sent cost_hidden — the bill's figure is not this login's to see; the cell says so, never ₹0 */ +
    '</td>' +
    '<td class="num">' +
    bkMoneyInput({
      id: 'alloc_' + index,
      tid: 'alloc-' + index,
      minor: item.apply_minor || null,
      ph: '',
      w: 'min(150px,30vw)',
      on: 'payLeftPaint()',
      extra: item.disputed ? 'disabled title="' + esc(tx('In dispute · settle it first')) + '"' : ''
    }) +
    '</td></tr>'
  );
}
/** the bills table the preview proposes (oldest first, an Apply box per bill) */
function payBillsHtml(rows) {
  return (
    '<div style="font-size:var(--fs-1);color:var(--grey)">' + txf('Oldest {doc} first. Edit any amount', { doc: docNounOfSide(PAY_FORM.kind) }) + '</div>' +
    '<table class="bktab" style="width:100%;font-size:var(--fs-1)"><thead><tr><th>' + tx(docWordOfSide(PAY_FORM.kind)) + '</th><th>' + tx('Due') + '</th><th class="num">' + tx('Open') + '</th><th class="num">' + tx('Apply') + '</th></tr></thead><tbody>' +
    rows.map(payBillRowHtml).join('') +
    '</tbody></table></div>'
  );
}
/** paints the three things the preview decides: the bills table, the where-the-money-goes line, the band (and whether Record may be pressed) */
function payPaint() {
  var rows = (PAY_FORM.preview && PAY_FORM.preview.proposal) || [],
    bills = document.getElementById('pay_bills'),
    hide = payBillsHidden();
  if (bills) bills.innerHTML = hide ? '' : payBillsHtml(rows);
  PAY_FORM.billsHidden = hide;
  payWarningsPaint();
}
/** the bills table is not drawn: an advance, a cheque (it settles nothing until it clears) or no bill proposed */
function payBillsHidden() {
  return !!(PAY_FORM.advice || payMode() === 'cheque' || !((PAY_FORM.preview && PAY_FORM.preview.proposal) || []).length);
}
/** the half of the paint that never touches the Apply boxes: the line under the table, the band, whether Record may be pressed. A 409 or a mode switch paints only this, so what the owner typed on the bills is what is sent (never re-derived from the proposal) */
function payWarningsPaint() {
  var band = document.getElementById('pay_band'),
    recordButton = document.querySelector('[data-testid="pay_record"]');
  payLeftPaint();
  var list = payOpenWarnings();
  if (band) payBandPaint(band, list);
  /* nothing records until a button IN the band is pressed */
  if (recordButton && !PAY_FORM.done) recordButton.disabled = !!list.length;
}
function payAllocs() {
  if (PAY_FORM.advice || payMode() === 'cheque') return [];
  return ((PAY_FORM.preview && PAY_FORM.preview.proposal) || []).map(function (item, index) {
    var node = (document.getElementById('alloc_' + index) || {}).value;
    var m = node === '' || node == null ? 0 : bkMoneyMinor(node);
    return { against_ref: item.against_ref, amount_minor: m, disputed: !!item.disputed, open_minor: item.open_minor };
  });
}
/** F-20: what the money does to the bills it is set against: settles them, or (a part payment) pays part of them and says what is left open */
function payAllocWords(sums) {
  var sale = docWordOfSide(PAY_FORM.kind) === 'Invoice'; /* FW-11: what the shop issued is an invoice, what it received is a bill */
  if (!sums.open) return sale ? txn('{amt} settles {count} invoice', '{amt} settles {count} invoices', sums.n, { amt: bkMoney(sums.used) }) : txn('{amt} settles {count} bill', '{amt} settles {count} bills', sums.n, { amt: bkMoney(sums.used) });
  var open = { amt: bkMoney(sums.used), open: bkMoney(sums.open) };
  return sale ? txn('{amt} part-pays {count} invoice, {open} still open', '{amt} part-pays {count} invoices, {open} still open', sums.n, open) : txn('{amt} part-pays {count} bill, {open} still open', '{amt} part-pays {count} bills, {open} still open', sums.n, open);
}
/** the currency the bills in the preview carry themselves (CUR-1 D0: the answer's `bills_currency`, never the shop's, since the allocation rows name none); null when there are none or they differ */
function payBillsCurrency() { return (PAY_FORM && PAY_FORM.preview && PAY_FORM.preview.bills_currency) || null; }
/** MSC-019: the ONE reading of the allocation list the person typed → { used: the amounts applied, n: the bills they go to, open: what the part-paid bills still have open }; the words, the line under the table and the refusal all read this. `used` and `open` are null when the bills' currency is unknown or a figure is not whole (never summed as the shop's) */
function payAllocSums(list, currency) {
  var applied = [], stillOpen = [];
  list.forEach(function (alloc) {
    if (!(alloc.amount_minor > 0)) return;
    applied.push(alloc.amount_minor);
    if (alloc.amount_minor < alloc.open_minor) stillOpen.push(CBUiMoney.wholeOp('diffWhole', alloc.open_minor, alloc.amount_minor, currency)); /* sum-ok: the part-payment gate, the same raw compare as before so no case moves; the leftover itself goes through wholeOp with the bills' own currency */
  });
  return { used: CBUiMoney.sumMinor(applied, currency), n: applied.length, open: CBUiMoney.sumMinor(stillOpen, currency) };
}
/** what is left of the amount typed once the bills took theirs (a number), or null when it cannot be said; nothing allocated needs no currency */
function payLeftOf(amount, sums, currency) {
  return sums.used === 0 ? amount : sums.used == null ? null : CBUiMoney.wholeOp('diffWhole', amount, sums.used, currency);
}
/** the line when there is no sum to say yet: the amount is not typed, or a cheque (it counts against bills only when it clears); null when the sum can be said */
function payLeftNote(amount) {
  return !(amount > 0) ? tx('Type the amount') : payMode() === 'cheque' ? tx('Counts against bills when the cheque clears') : null;
}
/** payhold-1224: a line with the server's own sentence for the part a dispute holds: beside every other line, alone while no amount is typed */
function payLeftWithHeld(line, amount) {
  var held = (PAY_FORM.heldByDispute && PAY_FORM.heldByDispute.words) || '';
  if (!held) return line;
  return !(amount > 0) || payOpenWarnings().length ? held : [line, held].filter(Boolean).join(' · '); /* a question is up: the band says where the money would go, this line only what is held */
}
/** the line under the table — says where the money goes, and follows every edit */
function payLeftPaint() {
  var box = document.getElementById('pay_left');
  if (!box) return;
  var amount = bkMoneyRead('pay_amt'),
    preview = PAY_FORM.preview,
    note = payLeftNote(amount);
  if (note) return void ((box.textContent = payLeftWithHeld(note, amount)), (box.style.color = 'var(--grey)'));
  var billsCurrency = payBillsCurrency(),
    sums = payAllocSums(payAllocs(), billsCurrency),
    left = payLeftOf(amount, sums, billsCurrency),
    said = left == null || sums.open == null ? '' : payLeftSaid(sums, left); /* no currency of the bills' own, or a figure that is not whole: no sum, the server's words stand (CUR-1 D0) */
  box.textContent = payLeftWithHeld(said || (preview && preview.words) || '', amount);
  box.style.color = said && left < 0 ? 'var(--warn-2)' : 'var(--grey)';
}
/** the sentence under the table from the one reading of the list: where the bills' money goes, then what stays as an advance or is too much ('' when it says nothing) */
function payLeftSaid(sums, left) {
  var kept = txf(PAY_FORM.kind === 'supplier' ? '{amt} stays with {name} as an advance' : '{amt} is kept as an advance from {name}', { amt: bkMoney(left), name: PAY_FORM.name });
  return [sums.n ? payAllocWords(sums) : '', left > 0 ? kept : '', left < 0 ? txf('{amt} too much', { amt: bkMoney(Math.abs(left)) }) : ''].filter(Boolean).join(' · ');
}
/** Record (viaBand = true: the band's "Pay as advance", which is what acknowledges the warnings). One call; the outcome replaces the form.
 *  R102b (walk 24 Oct): a payment is a money promise — Record asks first (payAsk); the band's own button already names who and how much, so it does not ask twice. */
function payRecord(viaBand) {
  /* ⚠️ M11/M64: through CBAction — one press one call; every attempt from this form carries the SAME client_ref; the outcome is said
     in the form (pay_why), never a thrown error's text */
  if (payFormBusy()) return; /* one question, one write: a press while either is up does nothing */
  var node = document.getElementById('pay_why'),
    amount = bkMoneyRead('pay_amt');
  if (!(amount > 0)) {
    paySaySafe(node, tx('Type the amount'));
    return;
  }
  if (payDayMissing(node)) return;
  var open = payOpenWarnings();
  if (open.length && viaBand !== true) return; /* the band is up: only its own buttons record */
  var refused = payRefusal(payAllocs(), amount, payBillsCurrency());
  if (refused) {
    paySaySafe(node, refused);
    return;
  }
  var acknowledged = payAckCodes(viaBand, open);
  if (viaBand === true) return payWrite(amount, acknowledged, true);
  PAY_FORM.asking = true;
  return payAsk(amount).then(function (yes) {
    PAY_FORM.asking = false;
    if (yes === true) return payWrite(amount, acknowledged, false);
    paySaySafe(node, yes === null ? tx('Nothing sent. This page cannot ask first.') : '');
  });
}
/** write a sentence into the form's message line when that line is on the page */
function paySaySafe(node, text) {
  if (node) node.textContent = text;
}
/** the warning codes a payment acknowledges: the band's own when its button recorded, else the ones already ticked */
function payAckCodes(viaBand, open) {
  return viaBand === true ? open.map(function (item) { return item.code; }) : PAY_FORM.ack;
}
/** true when there is no open pay form, or it is done, or a question or a write is already up */
function payFormBusy() {
  return !PAY_FORM || PAY_FORM.done || PAY_FORM.asking || PAY_FORM.writing;
}
/** the shape refusals said before the round trip (a negative or odd amount, a disputed bill). "More than that bill has open" is the SERVER's to judge (confirmItems refuses it and the payment rolls back; the words land in pay_why), never compared here. The sentence, or null when nothing is refused */
function payRefusal(allocations, amount, currency) {
  var bad = allocations.filter(function (alloc) { return alloc.amount_minor < 0 || !isFinite(alloc.amount_minor) || (alloc.disputed && alloc.amount_minor > 0); })[0];
  if (bad) return bad.disputed ? tx('A disputed bill takes nothing') : tx('Type the amount');
  if (payAllocSums(allocations, currency).used > amount) return tx('More applied than paid'); /* a null sum (no currency of the bills' own) is never above a typed amount: the server decides */
  return null;
}
/** W15-96: the bills this payment would settle that the auditor has put on hold — [{ no, by, note }] (the proposal rows' mark, the Day book's own); none when nothing is held */
function payHeldBills() {
  var rows = (PAY_FORM.preview && PAY_FORM.preview.proposal) || [];
  return CBPaySpread.heldOf(rows, payAllocs())
    .map(function (row) {
      return { no: bkBillNo(row.bill_no, row.against_ref, row.date || row.due_date, docWordOfSide(PAY_FORM.kind) === 'Invoice'), by: row.mark.by_name || '', note: row.mark.note || '' };
    });
}
/** the ask, in the screen's own words: who, how much, how (the How select's word) — through CBConfirm, the stacked <dialog> every utility page
 *  aliases confirmAsk to; on app.html confirmAsk paints into #modalhost, the host this sheet is in, so CBAction.ask there would replace the
 *  form before the write. true = yes · false = cancel · null = no dialog on this page (nothing is sent, and the form says so) */
function payAsk(amount) {
  if (typeof CBConfirm !== 'function') {
    if (typeof cblog === 'function') cblog('error', 'payAsk: no confirm dialog on this page — nothing sent');
    return Promise.resolve(null);
  }
  var modeSelect = document.getElementById('pay_mode'),
    howWord = modeSelect && modeSelect.selectedIndex >= 0 ? modeSelect.options[modeSelect.selectedIndex].text : '',
    out = PAY_FORM.kind === 'supplier',
    words = { name: PAY_FORM.name, amt: bkMoney(amount), how: howWord === howWord.toUpperCase() ? howWord : howWord.toLowerCase() };
  var title = out
    ? howWord
      ? txf('Pay {name} {amt} by {how}?', words)
      : txf('Pay {name} {amt}?', words)
    : howWord
      ? txf('Record {amt} from {name} by {how}?', words)
      : txf('Record {amt} from {name}?', words);
  var held = payHeldBills(),
    heldWords = held
      .map(CBPaySpread.holdSentence)
      .join(' ');
  if (held.length) title = txf('A bill is on hold. Pay {name} {amt} anyway?', words);
  return new Promise(function (res) {
    CBConfirm(
      title,
      (held.length ? '<div data-testid="pay_hold_words" style="color:var(--warn-2);font-weight:700;margin-bottom:6px">' + esc(heldWords) + '</div>' : '') +
        esc(tx(out ? 'Your books will show it paid.' : 'Your books will show it received.')),
      tx(out ? 'Pay' : 'Record'),
      function () {
        res(true);
      },
      false,
      function () {
        res(false);
      }
    );
  });
}
/** the ONE write: POST /payments through CBAction (busy · one call per press · the outcome painted in the form); PAY_FORM.writing holds a second press off while it is out */
/** the day the money moved, as the person set it (today at first); a cleared date is refused in words by payRecord, never turned into today */
function payDay() {
  return ((document.getElementById('pay_date') || {}).value || '').trim();
}
/** the server asked "Already paid?" (a warning the preview did not have): nothing was written — the band takes its words; any other failure is said in the form */
function payWriteFailed(words, e) {
  if (e && e.status === 409 && e.data && e.data.warnings && e.data.warnings.length) {
    PAY_FORM.preview = Object.assign({}, PAY_FORM.preview || {}, { warnings: e.data.warnings });
    PAY_FORM.ack = [];
    payWarningsPaint(); /* the band only: the typed bills stay as typed, and Pay as advance sends them */
    return;
  }
  var why = document.getElementById('pay_why');
  if (why) why.textContent = words;
}
/** the ONE write, as one call per press: the body above, the amount kept on the form for the outcome */
async function payWriteCall(amount, acknowledged) {
  var reply = await api('booksPayRecord', { body: payWriteBody(amount, acknowledged) });
  PAY_FORM.amount = amount;
  return reply;
}
/** POST /payments through CBAction: the pressed button (the band's or Record), one call, the outcome painted by payOutcomePaint */
function payWrite(amount, acknowledged, viaBand) {
  PAY_FORM.writing = true;
  return CBAction.run(
    document.querySelector('[data-testid="' + (viaBand === true ? 'pay_ack' : 'pay_record') + '"]'),
    function () {
      return payWriteCall(amount, acknowledged);
    },
    {
      key: 'pay',
      out: 'pay_why',
      failed: tx('Could not record it'),
      onFail: payWriteFailed,
      outcome: payOutcomePaint
    }
  ).finally(function () {
    if (PAY_FORM) PAY_FORM.writing = false;
  });
}
/** the cheque's number, bank and date as typed in the sheet (each null when empty) */
function payChequeBody() {
  return {
    number: (document.getElementById('pay_chqno') || {}).value || null,
    bank: (document.getElementById('pay_bank') || {}).value || null,
    date: (document.getElementById('pay_chqdate') || {}).value || null
  };
}
/** the POST /payments body: who, which way, how much, how (a cheque carries its number, bank and date), the allocation intent and the acknowledged warnings */
function payWriteBody(amount, acknowledged) {
  var mode = payMode(),
    intent = payIntent(true);
  var body = {
    party_id: PAY_FORM.partyId,
    direction: payDirection(),
    amount_minor: amount,
    currency: bkCur(),
    mode: mode,
    reference: (document.getElementById('pay_ref') || {}).value || null,
    received_at: payDay(),
    allocate: intent.allocate,
    client_ref: PAY_FORM.ref,
    cheque: mode === 'cheque' ? payChequeBody() : null
  };
  if (intent.allocations) body.allocations = intent.allocations;
  if (acknowledged.length) body.acknowledge = payAckList(acknowledged, PAY_FORM.preview && PAY_FORM.preview.warnings);
  return typeof CBPayInto !== 'undefined' ? CBPayInto.body(body) : body;
}
/** RAIL-146n: the one line the outcome adds when the server answered cost_hidden (a co-assist without can_see_costs paying a supplier) */
function payHiddenNote(hidden) {
  return hidden ? '<p data-testid="pay_hidden" style="margin:0;color:var(--grey)">' + esc(tx('Amounts hidden')) + '</p>' : '';
}
/** C3: a cheque counts on CLEARING — keep it with the typed cheque fields so its steps are offered right here */
function payChequeKeep() {
  bkChequeKeep({
    payment_id: PAY_FORM.id,
    party_id: PAY_FORM.partyId,
    name: PAY_FORM.name,
    amount_minor: PAY_FORM.amount,
    cheque_no: (document.getElementById('pay_chqno') || {}).value || null,
    cheque_bank: (document.getElementById('pay_bank') || {}).value || null,
    cheque_date: (document.getElementById('pay_chqdate') || {}).value || null,
    status: 'received'
  });
}
/** the recorded payment's "Balance: …" line, with the entry number when it posted */
function payBalanceLineHtml(outcome, reply) {
  return (
    '<p data-testid="pay_balance" style="margin:0;color:var(--grey)">' +
    esc(txf('Balance: {bal}', { bal: bkOwes(outcome.balance_minor) })) +
    (reply.posted && reply.posted.entry_no ? ' · <span class="mono">' + esc(reply.posted.entry_no) + '</span>' : '') +
    '</p>'
  );
}
/** the outcome's lines: what happened · the bills settled · the balance · (cheque) its steps · the advice slot */
function payOutcomeHtml(reply, cheque) {
  var outcome = reply.outcome || {},
    settled = (outcome.settled || []).filter(function (item) { return !(item.open_after_minor > 0); }).map(function (item) { /* a part-paid bill is said in the server's sentence, never as settled */
      return bkBillNo(item.bill_no, item.against_ref, item.date || item.due_date, docWordOfSide(PAY_FORM.kind) === 'Invoice');
    }),
    html = '';
  html +=
    '<p data-testid="pay_outcome" style="margin:0;font-weight:600">' + esc(outcome.words || (reply.payment.duplicate ? tx('Already recorded') : tx('Recorded'))) + '</p>' + payHiddenNote(reply.cost_hidden); /* ⭐ RAIL-146n: figures left out for a co-assist who may not see cost */
  if (settled.length) html += '<p data-testid="pay_settled" style="margin:0">' + esc(txf('Settled: {bills}', { bills: settled.join(', ') })) + '</p>';
  if (outcome.balance_minor != null) html += payBalanceLineHtml(outcome, reply);
  if (cheque)
    html +=
      '<div id="pay_chq_steps" data-testid="pay_chq_steps">' +
      bkChequeStepsHTML(BK.cheques[PAY_FORM.id]) +
      '</div><div id="chq_out" data-testid="chq_out" style="color:var(--warn-2);font-size:var(--fs-1)"></div>';
  /* M30: the advice line — "Advice sent to Tally Test ✓" / "Ravi Stores is not on ChitBridge — share the advice" — the unit, from the block the record answered (no second read) */
  if (reply.advice) html += '<div id="pay_advice" data-testid="pay_advice"></div>';
  return html;
}
/** M30: the advice line mounts into its slot from the block the record answered */
function payAdviceMount(reply) {
  if (!reply.advice || typeof CBAdvice === 'undefined') return;
  CBAdvice.mount(document.getElementById('pay_advice'), {
    payment_id: PAY_FORM.id,
    advice: reply.advice,
    party: PAY_FORM.name,
    context: { host: typeof ACCOUNTS_PAGE !== 'undefined' ? 'accounts' : 'crm' },
    onDone: function (res) {
      bkAdviceFlip(PAY_FORM.id, res, null);
    }
  });
}
/** the outcome IS the form's next state: what happened · what it means (the bills named, the balance) · Done */
function payOutcomePaint(reply) {
  var node = document.getElementById('pay_body'),
    foot = document.getElementById('pay_foot');
  if (!node || !foot || !reply || !reply.payment) return;
  PAY_FORM.done = true;
  PAY_FORM.id = reply.payment.payment_id;
  var cheque = reply.payment.status === 'cheque_received';
  /* ⭐ C3: a cheque counts on CLEARING — nothing to match yet; its steps are offered right here */
  if (cheque) payChequeKeep();
  node.innerHTML = payOutcomeHtml(reply, cheque);
  payAdviceMount(reply);
  if (PAY_FORM.offer) node.insertAdjacentHTML('beforeend', payDiscHTML(PAY_FORM.offer)); /* F4: the discount is the owner's next step, never automatic */
  foot.innerHTML = '<button data-cbsid="CMP004-B01"' + bkMountAttribute('CMP004') + ' class="pri" data-testid="pay_done" onclick="closeModal()">' + tx('Done') + '</button>';
  booksAfterPay(reply);
  if (PAY_FORM.after) PAY_FORM.after(); /* the statement, the dues chip and the record's header repaint now, behind the outcome */
}
/* after a payment is recorded: drop the stale statement, repaint the balance and chip from the answer */
function booksAfterPay(reply) {
  var pid = PAY_FORM && PAY_FORM.partyId;
  if (PAY_FORM) {
    delete BK.stmt[PAY_FORM.partyId];
    delete BK.owed[PAY_FORM.partyId];
  }
  /* M30-1c: repaint LOCALLY from the answer - the balance the record just returned is the party's balance now (same sign as the dues read: + they owe you) */
  payBalanceFromAnswer(pid, reply);
  payCrmRepaint(pid);
  booksDuesLoad(true).then(payRepaintParty);
}
/** put the balance the record's answer carries into the dues read, so the chip is right before the dues are read again */
function payBalanceFromAnswer(pid, reply) {
  try {
    var outcome = reply && reply.outcome;
    if (pid && outcome && outcome.balance_minor != null) {
      BK.dues = BK.dues || {};
      BK.dues[pid] = Object.assign({}, BK.dues[pid], { balance_minor: outcome.balance_minor });
    }
  } catch (failure) {
    bkQuiet('pay-balance', failure);
  }
}
/** repaint the party's CRM ledger when that page is loaded */
function payCrmRepaint(pid) {
  try {
    if (pid && typeof crmLedgerRepaint === 'function') crmLedgerRepaint(pid);
    /* W2-43: the record is read again, so the money just recorded stands in its history without a reload */
    if (pid && typeof crmAfterEdit === 'function' && typeof CRM !== 'undefined' && CRM.route && CRM.route.view === 'party') crmAfterEdit('pay', pid);
  } catch (failure) {
    bkQuiet('pay-crm-repaint', failure);
  }
}
/** after the dues are re-read: repaint the supplier slide or the customer detail the payment was made from */
function payRepaintParty() {
  try {
    if (PAY_FORM && PAY_FORM.kind === 'supplier') {
      if (typeof paintSupSlide === 'function') paintSupSlide();
    } else if (typeof paintCustDetail === 'function') paintCustDetail();
  } catch (failure) {
    bkQuiet('pay-repaint', failure);
  }
}
/* ══ 3 · THE LEDGER SCREEN — the house layout: a list of views on the left, the view on the right ═════════════ */
var BK_TABS = [
  ['daybook', '📖', 'Day book'],
  ['ledgers', '📒', 'Ledgers'],
  ['tb', '⚖️', 'Trial balance'],
  ['pl', '📈', 'Profit and loss'],
  ['bs', '🏛️', 'Balance sheet'],
  ['dues', '⏳', 'Dues'],
  ['cheques', '🧾', 'Cheques'],
  ['waiting', '🕗', 'Waiting'],
  ['lock', '🔒', 'Month lock'],
  ['packs', '📦', 'Packs'],
  ['opening', '📥', 'Opening balances'],
  ['accounts', '🗂️', 'Shop ledgers']
];
/* the tab list of the Ledger screen: one row per BK_TABS entry, the open one marked */
function bkTabsListHtml() {
  return (
    '<div class="list"><div class="lh"><div style="font-family:\'Space Grotesk\';font-weight:700;font-size:var(--fs-3)">📒 ' +
    tx('Ledger') +
    '</div></div><div class="rows" id="bk_tabs">' +
    BK_TABS.map(function (item) {
      return (
        '<div data-cbsid="CMP043-K01"' + bkMountAttribute('CMP043') + ' class="row ' +
        (BK.tab === item[0] ? 'sel' : '') +
        '" data-testid="bk-tab-' +
        item[0] +
        '" onclick="bkTab(\'' +
        item[0] +
        '\')"><div class="main2"><div class="l1"><span class="code">' +
        item[1] +
        ' ' +
        tx(item[2]) +
        '</span></div></div><div class="rowgo" aria-hidden="true">›</div></div>'
      );
    }).join('') +
    '</div></div>'
  );
}
/* the Ledger screen: the tab list on the left, the open tab's body on the right */
function ledgerScreen() {
  var list = bkTabsListHtml();
  var divider =
    '<div class="divider" id="divider" onmousedown="startDrag(event)" ontouchstart="startDrag(event)" role="separator" aria-label="Resize panes"><span class="grip"></span></div>';
  setTimeout(function () {
    bkTab(BK.tab, true);
    if (BK.tab !== 'waiting' && BK.tab !== 'cheques') bkHealthLoad().catch(function (failure) {
      bkQuiet('health-load', failure);
    });
  }, 0); /* the Waiting count, on the list itself */
  return (
    '<div class="panel" id="panel" style="--lw:' +
    UI.lw +
    'px">' +
    list +
    divider +
    '<div class="detail" id="detailpane"><div id="bk_back"><button data-cbsid="CMP006-B01"' + bkMountAttribute('CMP006') + ' class="supback" data-testid="bk-back" onclick="bkBack()">‹ ' +
    tx('Ledger') +
    '</button></div><div class="db" tabindex="0" role="region" aria-label="' + esc(tx('Ledger details')) + '" id="bk_body" data-testid="bk-body">' +
    tx('Reading…') +
    '</div></div></div>'
  );
}
function bkBack() {
  UI.mdetail = false;
  var node = document.getElementById('panel');
  if (node) node.classList.remove('showdetail');
}
/** UX-116 R60: a bill sheet opened on one view never stays over another view */
function bkCloseSheetOnMove(next) {
  if (next !== BK.tab && typeof CBSheet !== 'undefined') CBSheet.close();
}
function bkTabMark(open) {
  var tabs = document.getElementById('bk_tabs');
  if (tabs) Array.prototype.forEach.call(tabs.children, function (el) { el.classList.toggle('sel', el.getAttribute('data-testid') === 'bk-tab-' + open); });
}
/** THE one reader of the day the books start (api GET /periods books_start, kept by bkPeriodsLoad in BK.lk): undefined = not read yet · null = the books have no start · 'YYYY-MM-DD'. Every screen asks here (a source guard fails a second store or reader). */
function bkBooksStart() {
  return Object(BK.lk).booksStart;
}
/** the month key ('YYYY-MM') of the books' start, null when unread or none */
function bkBooksStartMonth() {
  var day = bkBooksStart();
  return day ? String(day).slice(0, 7) : null;
}
/** does this view open on the books' start, so it waits once for its one read (bkPeriodsLoad)? PATTERN-A (W-51): the Day book, the P&L and the Ledgers (its "With activity" count asks the same window: a firm opening Ledgers first counted the opening-only equity ledger as moved) wait; an older api or a refused read opens them on the year's first day */
function bkTabWaitsForBooksStart(tabName) {
  return ['daybook', 'pl', 'ledgers'].indexOf(tabName) >= 0 && bkBooksStart() === undefined;
}
/* open one Ledger tab (day book, ledgers, trial balance and so on), telling a host page which tab opened */
function bkTab(tabName, silent) {
  bkCloseSheetOnMove(tabName);
  BK.tab = tabName;
  /* ⭐ a host page that is not the app's Ledger screen (accounts.html — CB Accounts) paints its own chrome and may own a view:
     BK.onTab(tabName) is told which tab opened, BK.views[tabName] replaces a view's painter. Both are absent in the app, so it is unchanged. */
  if (BK.onTab) BK.onTab(tabName);
  /* on a phone the tapped view replaces the rail (the way selectCust does it — cap-admin's helper may not be loaded) */
  if (!silent && UI.vp === 'mob') {
    UI.mdetail = true;
    var node = document.getElementById('panel');
    if (node) node.classList.add('showdetail');
  }
  bkTabMark(tabName);
  var body = document.getElementById('bk_body');
  if (!body) return;
  body.innerHTML = '<div class="loadwrap"><span class="spin"></span> ' + tx('Reading…') + '</div>';
  var painter =
    Object(BK.views)[tabName] ||
    {
      daybook: bkDaybook,
      ledgers: bkLedgers,
      tb: bkTB,
      pl: bkPL,
      bs: bkBS,
      dues: bkDues,
      cheques: bkChequesView,
      waiting: bkWaitingView,
      lock: bkLockView,
      packs: bkPacks,
      opening: bkOpeningView,
      accounts: bkAccounts
    }[tabName];
  var needStart = bkTabWaitsForBooksStart(tabName);
  if (painter) needStart ? bkPeriodsLoad().then(function () { painter(body); }, function (failure) { bkFailedRead('periods-start', failure, tx('Could not read the months, so this view opens without the books start.'), {}); painter(body); }) : painter(body);
}
function bkRange(id) {
  if (id === 'db' && BK.dbp) return { from: BK.dbp.from, to: BK.dbp.to };
  if (id === 'lg' && BK.lgp)
    return { from: BK.lgp.from, to: BK.lgp.to }; /* the Ledgers' period chip (bkLgHead) */ /* the Day book's period chip (bkDbPeriod) */
  var from = (document.getElementById(id + '_from') || {}).value,
    to = (document.getElementById(id + '_to') || {}).value;
  return { from: from || bkDbPeriod('fy').from, to: to || bkToday() };
}
/* the from / to date pair and its Apply button for one report */
function bkRangeHTML(id, again) {
  var range = bkRange(id);
  return (
    '<div class="supacts" style="display:flex;gap:6px;align-items:center;margin-bottom:9px;flex-wrap:wrap"><input data-cbsid="CMP040-I02"' + bkMountAttribute('CMP040') + ' type="date" data-cbdate class="inp" id="' +
    id +
    '_from" aria-label="' +
    esc(tx('From')) +
    '" value="' +
    range.from +
    '"><span>→</span><input data-cbsid="CMP040-I02"' + bkMountAttribute('CMP040') + ' type="date" data-cbdate class="inp" id="' +
    id +
    '_to" aria-label="' +
    esc(tx('To')) +
    '" value="' +
    range.to +
    '"><button data-cbsid="CMP042-B04"' + bkMountAttribute('CMP042') + ' onclick="' +
    again +
    '">' +
    tx('Show') +
    '</button></div>'
  );
}
/* a report table from its head cells, row HTML and optional foot */
function bkTable(head, rows, foot, extraClass) {
  return (
    '<div class="bk-scroll"><table class="bktab' + (extraClass ? ' ' + extraClass : '') + '" style="width:100%;border-collapse:collapse;font-size:var(--fs-1)"><thead><tr>' +
    head
      .map(function (item) {
        return '<th' + (item.num ? ' class="num"' : '') + '>' + item.t + '</th>';
      })
      .join('') +
    '</tr></thead><tbody>' +
    rows +
    '</tbody>' +
    (foot ? '<tfoot>' + foot + '</tfoot>' : '') +
    '</table></div>' /* F-53: only the rows scroll, the head and Total stay (accounts-page.css .bk-scroll) */
  );
}
/** a money figure the server holds in MAJOR units (a chit's frozen total) — through the same formatter the chit sheet uses */
function bkMajor(n, cur) {
  if (n == null || n === '' || isNaN(Number(n))) return '';
  try {
    return fmtMoney(Number(n), cur || bkCur());
  } catch (_) {
    return bkMoney(Math.round(Number(n) * Math.pow(10, bkDec(cur))), cur);
  }
}

/**
 * ⭐ THE TO-DO — what waits on you, one line each, a tap away. Only a count above zero earns a row (SYSTEM rule 1);
 * all quiet collapses into one line. Every count is the server's: /health `todo` (STD1: the one count — bills to accept, one opens its
 * sheet, several open Waiting; suppliers to add; the rest are the ledger's to record), /dues (a
 * customer with money past its due date: follow_up.worst), /cheques (a held cheque with a step still open).
 */
function bkTodoCounts(dues, cheques, health) {
  var waiting = (health && health.waiting) || [],
    waitCount = bkWaitN(health);
  var confirm = waiting.filter(function (item) {
    return bkWaitTodo(item) === 'accept';
  });
  var overdue = ((dues && dues.parties) || []).filter(function (item) {
    if (bkDuesSide(item) !== 'rcv') return false;
    return !!(item.needs && Number(item.needs.overdue) > 0); /* ACC-412: the api's overdue count (a no-terms bill sits in an ageing band but is not overdue) */
  });
  var chequeList = ((cheques && cheques.cheques) || []).filter(function (x) {
    return bkChequeNext({ status: bkChequeStatus(x.status), next: Array.isArray(x.next) ? x.next : null }).length > 0;
  });
  return {
    accept: waitCount.accept,
    acceptIds: confirm
      .map(function (item) {
        return item.chit_id;
      })
      .filter(Boolean),
    supplier: waitCount.add_supplier,
    overdue: overdue.length,
    cheques: chequeList.length,
    waiting: waitCount.record
  };
}
/**
 * STD1: what a Waiting row asks of the owner is the row's DATA — `todo` (accept · add_supplier · record), written when the books parked it
 * (api books-hooks park). Never read from the sentence: `reason` is for people, and a copy edit must not change what a screen does.
 */
var BK_TODOS = ['accept', 'add_supplier', 'record'];
function bkWaitTodo(w) {
  return w && BK_TODOS.indexOf(w.todo) >= 0 ? w.todo : 'record';
}
/**
 * STD1 · THE ONE COUNT — /health's `total` and `todo` (api books-store waitingCount: GROUP BY over every open row, never the 50-row page), less
 * the bills this page has just accepted that the server still lists (bkWaitGone). Home's alert and the Accounts card say the same numbers.
 */
function bkWaitN(health) {
  var rows = (health && health.waiting) || [],
    todo = (health && health.todo) || null,
    gone = function (w) {
      return !!(BK.gone && BK.gone[w.chit_id]) && bkWaitTodo(w) === 'accept';
    };
  var waitCount = todo
    ? { total: Number(health.total) || 0, accept: Number(todo.accept) || 0, add_supplier: Number(todo.add_supplier) || 0, record: Number(todo.record) || 0 }
    : rows.reduce( /* sum-ok: counts the waiting rows per kind, no money */
        function (a, item) {
          a[bkWaitTodo(item)]++;
          a.total++;
          return a;
        },
        { total: 0, accept: 0, add_supplier: 0, record: 0 }
      ); /* an answer without counts: its rows' own todo */
  var goneCount = rows.filter(gone).length;
  waitCount.accept = Math.max(0, waitCount.accept - goneCount);
  waitCount.total = Math.max(0, waitCount.total - goneCount); /* sum-ok: a count of waiting rows, no money */
  return waitCount;
}
/**
 * ⭐ THE DAY BOOK, THE WAY A DAY BOOK READS (Athi, 2026-10-01: "expand all, collapse all, search, filter, daily view,
 * weekly view … do we need these many lines per sale? … the gist can be showcased as a summary."). ONE row per entry,
 * its GIST under it — the entry's own lines merged by ledger (GST = 2200–2212 together), each figure a sum of those
 * lines, never recomputed — and the rate-wise lines on a tap. Search, chips, Day / Week / Month heads and the CSV all
 * read the SAME shown list (the unit's); nothing here adds to a figure the server did not send.
 */
var BK_KINDS = ['Sales', 'Receipts', 'Purchases', 'Payments', 'Expenses', 'Returns', 'Other'];
/** the same-ledger lines merged, credit side first (Sales · GST · Debtors); GST = the 2200–2212 lines together */
function bkDvGist(e) {
  return dayBookGist(e, typeof packWord === 'function' ? packWord('taxName') : '');
}
function bkDvParty(e) {
  var l = dayBookPartyLine(e);
  return l ? bkPartyLabel(l.party_id, l.party_name) : '';
}
function bkDvTenders(e) {
  var text = e && e.source;
  if (!text) return [];
  if (text.kind === 'day' && text.split && text.split.length)
    return text.split.map(function (x) {
      return x.how;
    });
  return text.how ? [text.how] : [];
}
/** the chips' four questions, and what each entry answers to them */
var BK_DV_DIMS = [
  ['kind', 'Kind'],
  ['how', 'Tender'],
  ['counter', 'Counter'],
  ['by', 'Person']
];
function bkDvVals(entry, dim) {
  var source = (entry && entry.source) || {};
  if (dim === 'kind') return [dayBookKind(entry)];
  if (dim === 'how') return bkDvTenders(entry);
  if (dim === 'by' && typeof CBBooksActing !== 'undefined' && CBBooksActing.madeByWho(entry)) return [CBBooksActing.madeByWho(entry)]; /* V2-03: the Person filter lists who MADE it (the one formatter), never a sign-in handle */ else return source[dim] ? [source[dim]] : [];
}
function bkDvFmt(day, o) {
  try {
    return CBLocale.date(day, o);
  } catch (_) {
    return String(day).slice(0, 10);
  }
}
/** a date's group key by mode: the day, the week's Monday, or the month. No words and no date formatting: the group totals ask it for every day of the range */
function bkDvKeyOf(date, mode) {
  var dayKey = String(date || '').slice(0, 10);
  if (mode === 'month') return dayKey.slice(0, 7);
  if (mode !== 'week') return dayKey;
  var dayStart = new Date(dayKey + 'T00:00:00Z');
  return new Date(dayStart.getTime() - ((dayStart.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
}
/** Day = the date · Week = Mon–Sun with the ISO week number · Month = its name */
function bkDvGroupOf(date, mode) {
  var dayKey = String(date || '').slice(0, 10),
    key = bkDvKeyOf(date, mode);
  if (mode === 'month') return { key: key, label: bkDvFmt(dayKey, { month: 'long', year: 'numeric' }) };
  if (mode === 'week') {
    var monday = new Date(key + 'T00:00:00Z'),
      thursday = new Date(monday.getTime() + 3 * 864e5),
      sunday = new Date(monday.getTime() + 6 * 864e5);
    var isoWeek = Math.ceil(((thursday - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7),
      dateFormat = { day: '2-digit', month: 'short', year: '2-digit' };
    return { key: key, label: txf('Week {n}', { n: isoWeek }) + ' · ' + bkDvFmt(key, dateFormat) + ' – ' + bkDvFmt(sunday.toISOString().slice(0, 10), dateFormat) };
  }
  return { key: key, label: bkDvFmt(dayKey, { weekday: 'short', day: '2-digit', month: 'short', year: '2-digit' }) };
}
/** one CSV cell: a cell that starts like a formula is quoted as text (a plain number, negative too, stays a number), a cell with a comma, quote or line break is wrapped (the one reader: Day book and the bank's BRS) */
function bkCsvCell(value) {
  var text = String(value == null ? '' : value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}
/** hand a CSV text to the person as a file (BOM first so a spreadsheet reads the rupee sign) — the one saver */
function bkSaveCsv(name, text) {
  var blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' });
  var node = document.createElement('a');
  node.href = URL.createObjectURL(blob);
  node.download = name;
  document.body.appendChild(node);
  node.click();
  node.remove();
  setTimeout(function () {
    URL.revokeObjectURL(node.href);
  }, 2000);
}
/** one CSV line of the Day book: the entry's fields in the header's order; money cells are typed wrappers (see bkDvCsv), never a bare number */
function bkDvCsvRow(entry, currency, decimalText) {
  var source = entry.source || {},
    total = dayBookTotal(entry); /* an entry balances: its Debit and Credit are the one stored total */
  return [
    String(entry.posting_date).slice(0, 10),
    entry.entry_no,
    dayBookKind(entry),
    bkDvParty(entry),
    source.ref || '',
    bkDvTenders(entry).join(' · '),
    source.counter || '',
    source.by || '',
    bkPostedByText(entry) /* V2-03: who made it, the one formatter, never made_by (an owner's made_by is the company) */,
    String(currency || '').toUpperCase(),
    { money: decimalText(total) },
    { money: decimalText(total) },
    bkDvGist(entry)
      .map(function (part) {
        return part.name + ' ' + decimalText(part.amt);
      })
      .join('; ')
  ];
}
/** the shown rows as a CSV — client-side, one line per row; a cell that starts like a formula is quoted as text */
function bkDvCsv(list, currency) { /* unsaved-exempt: it builds the Day book CSV text for a download; it paints no field */
  var amountText = function (minor) {
      return bkPlainMinor(minor, currency);
    };
  var cell = bkCsvCell;
  var rows = [['date', 'no', 'kind', 'party', 'ref', 'how', 'counter', 'by', 'made_by', 'currency', 'dr', 'cr', 'gist']]; /* H-h2-008/009: who made the entry and the money's currency ride every line */
  list.forEach(function (entry) {
    rows.push(bkDvCsvRow(entry, currency, amountText));
  });
  return (
    rows
      .map(function (item, index) {
        return item
          .map(function (text) {
            return index && text && typeof text === 'object' ? text.money : cell(text); /* a money cell is a typed wrapper, never an in-band '#': a party named "#1 Traders, Pune" stays one quoted cell */
          })
          .join(',');
      })
      .join('\r\n') + '\r\n'
  );
}
/** the rows the Day book is showing, in the order shown — what the CSV downloads (the unit hands them over: it holds the filters) */
function bkDvDownload(rows) {
  var d = BK.dv;
  if (!d) return;
  /* never silently partial: when the range could not be read to its end (the page cap, or a failed read) the file and the screen say how many of how many */
  var note = bkDvPartialNote(d);
  bkSaveCsv('day-book-' + d.range.from + '-' + d.range.to + '.csv', bkDvCsv(rows, d.r.currency) + (note ? bkCsvCell(note) + '\r\n' : ''));
  if (note && typeof toast === 'function') toast(note);
}
/** what the search looks in: the entry, its bill, its party (by name AND by number — "P0007"), its lines, and its amounts the way they are read */
function bkDvText(entry, currency) {
  var total = dayBookTotal(entry) || 0;
  return [entry.entry_no, entry.source && entry.source.ref, entry.narration, bkDvParty(entry), dayBookKind(entry)]
    .concat(
      (entry.lines || []).map(function (item) {
        return [item.name, item.party_name, bkPartyLabel(item.party_id, item.party_name)].join(' ');
      }),
      [bkPlainMinor(total, currency), bkPlainMinor(total, currency).split(".")[0], bkMoney(total, currency)], /* sum-ok: the entry's ONE stored total written as search text (major units), not a figure shown or added */
      bkDvGist(entry).map(function (part) {
        return bkPlainMinor(part.amt, currency);
      })
    )
    .join(' ');
}
/** a server per-day map folded into mode's groups ONCE per answer, so a group head reads its total by key (walking every day for every group froze the tab, 25 Dec) */
function bkDvByGroup(name, mode, fold, start) {
  var answer = BK.dv.r, memo = answer.group_memo || (answer.group_memo = {}), id = name + ':' + mode;
  if (!memo[id]) {
    var byDay = answer[name], groups = (memo[id] = {});
    Object.keys(byDay).forEach(function (day) {
      var key = bkDvKeyOf(day, mode);
      groups[key] = fold(key in groups ? groups[key] : start, byDay[day]);
    });
  }
  return memo[id];
}
/** a day's Dr and Cr added to a group's: a group with no currency or a non-whole day figure has no Dr and Cr (CUR-1 D0), the total turns null and stays null */
function bkDvAddDrCr(total, day, currency) {
  var one = day || {};
  if (!total || one.dr_minor === null || one.cr_minor === null) return null; /* a group with a hidden day has no sum */
  var dr = CBUiMoney.wholeOp('addWhole', total.dr, one.dr_minor || 0, currency),
    cr = CBUiMoney.wholeOp('addWhole', total.cr, one.cr_minor || 0, currency);
  return dr == null || cr == null ? null : { dr: dr, cr: cr };
}
/** ⭐ DRIFT per-day Dr/Cr (28 Nov 2026): a group's Dr and Cr are the SERVER's, the same way — GET /daybook answers `drcr_by_day` { day: { dr_minor, cr_minor } } for EVERY day of the range, so a page that cuts a day (or a week, a month) never changes them. null = the server sent none (an older api): the head shows no Dr and Cr rather than a sum of the loaded page. */
function bkDvGroupDrCr(mode, key, currency) {
  var byDay = BK.dv && BK.dv.r && BK.dv.r.drcr_by_day;
  if (!byDay || typeof byDay !== 'object') return null;
  var none = { dr: 0, cr: 0 }, groups = bkDvByGroup('drcr_by_day', mode, function (total, day) { return bkDvAddDrCr(total, day, currency); }, none);
  return key in groups ? groups[key] : none;
}
/** ⭐ DRIFT per-day entry count (28 Nov 2026, P2 extra): a group's "n entries" is the SERVER's too — GET /daybook answers `entries_by_day` { day: n } for EVERY day of the range (the days add up to `total`). null = the server sent none (an older api): the head says no count rather than the number of rows loaded. */
function bkDvGroupEntries(mode, key) {
  var byDay = BK.dv && BK.dv.r && BK.dv.r.entries_by_day;
  if (!byDay || typeof byDay !== 'object') return null;
  var groups = bkDvByGroup('entries_by_day', mode, function (sum, day) { return sum + Number(day || 0); }, 0);
  return groups[key] || 0;
}
/** the group head's words: how many entries (the server's, per day — bkDvGroupEntries) and Dr and Cr (the server's, per day — bkDvGroupDrCr); no sales, no tenders: the Day book shows none (Athi 10 Dec). (backlog: a server per-day tender reader) (plain text: the unit escapes it) */
function bkDvGroupSummary(c, drcr, count) {
  var parts = count == null ? [] : [txn('{count} entry', '{count} entries', count)];
  if (drcr) parts.push(tx('Dr') + ' ' + bkMoney(drcr.dr, c), tx('Cr') + ' ' + bkMoney(drcr.cr, c));
  return parts.join(' · ');
}
/** the " · recorded 29 Nov, 12:30 pm" of a bank-line entry; '' when it has no time or the Bill cell already printed "recorded" (W-57: said once) */
function bkBankLineRecorded(e) {
  if (!e.recorded_at || bkRecordedHTML(e, 'db-bank-line')) return '';
  try { return ' · ' + esc(txf('recorded {when}', { when: CBLocale.date(e.recorded_at, { day: '2-digit', month: 'short', year: '2-digit' }) + ', ' + bkTime(e.recorded_at) })); } catch (failure) { bkQuiet('bank-line-recorded', failure); return ''; }
}
/**
 * R7-07: an entry posted from a bank statement line names it (the api's bank_line) and says when the ledger took it: "From bank line 6 · recorded 29 Nov, 12:30 pm". The line is a link to that
 * account's month in Bank (#bank/<account>/<YYYY-MM>, cap-bank-home.js bankHomeRoute); with no account code it is words only. Nothing here is worked out: the api read the source_ref.
 */
function bkBankLineHTML(e) {
  var bankLine = e && e.bank_line;
  if (!bankLine) return '';
  var words = esc(CBBooksActing.bankLineWords(bankLine, bkDate)); /* the ONE wording, shared with the practice door's entry panel */
  var month = String(bankLine.date || e.posting_date || e.date || '').slice(0, 7); /* the line's own month when the api read its date */
  var link = bankLine.account_code && /^\d{4}-\d{2}$/.test(month) ? '<a href="#bank/' + encodeURIComponent(bankLine.account_code) + '/' + month + '" data-testid="db-bank-line-' + esc(e.entry_no) + '">' + words + '</a>' : words;
  var when = bkBankLineRecorded(e);
  return '<div class="sub" data-testid="db-bank-from">' + link + when + '</div>';
}
/** the Day book's Bill cell: a walk-in day's count link, else the bill it came from, else what the entry says (the dash when it says nothing) */
function bkDvBillCell(e, dash) {
  var s = e.source || {},
    t = 'db-src-' + e.entry_no;
  if (s.kind === 'day')
    return (
      esc(tx('Walk-in day')) + (s.count != null ? ' · ' + bkDayBillsLink(s, t) : '')
    ); /* M132: the count opens the bills list, as the statement rows do */
  if (s.ref || s.chit_id) return bkBillPart(s, t) + bkRecordedHTML(e, t) + bkPostedByHTML(e) + bkBankLineHTML(e);
  return esc(bkDvNarrationText(e, s)) + bkRecordedHTML(e, t) + bkPostedByHTML(e) + bkBankLineHTML(e) || dash;
}
/** the words of a Day book entry with no bill or chit: "Received" for a receipt, else the one narration reader (day-book-kind.js, FW2-05) */
function bkDvNarrationText(e, source) {
  return source.kind === 'receipt' ? tx('Received') : dayBookNarration(e) || e.what || e.event_type || '';
}
/** the Day book's Entry cell: the entry number and its reversal chip */
function bkDvCellNo(e) {
  return '<span class="mono">' + esc(e.entry_no) + '</span>' + (window.CBDayView ? '' : bkDvRevChip(e)); /* booksfix2-1224: with the View as switch loaded, the link stands in the Description (every view shows it); here it sat in a column the Table does not open */
}
/** the Day book's Counter cell: the counter word, then who rang it up as secondary text, never in the Party column */
function bkDvCellCounter(e) {
  var s = e.source || {},
    cw = s.counter ? esc(counterWord(s.counter)) : '',
    by = bkRungPart(s, e);
  return cw + (cw && by ? ' · ' : '') + (by ? '<span style="color:var(--grey)">' + by + '</span>' : '') || bkLgDash();
}
/** the Day book's Amount cell: the entry's total in bold, empty when it has none */
function bkDvCellAmount(e, currency) {
  return '<b data-testid="db-total-' + esc(e.entry_no) + '">' + esc(dayBookTotal(e) == null ? '' : bkMoney(dayBookTotal(e), currency)) + '</b>';
}
/** what the Day book says about an entry — one fact a column (Athi, 2026-10-02: date · entry no · kind · party · bill · tender · counter · amount); the unit draws the caret, the header and the widths */
function bkDvCols(currency) {
  var date = function (e) {
    return '<span class="bkdv-dt">' + esc(bkDvFmt(String(e.posting_date).slice(0, 10), { day: '2-digit', month: 'short', year: '2-digit' })) + '</span>';
  };
  var kind = function (e) {
    return esc(tx(dayBookKind(e)));
  };
  var party = function (e) {
    return esc(bkDvParty(e)) || bkLgDash();
  };
  var bill = function (e) {
    return bkDvBillCell(e, bkLgDash());
  };
  var tender = function (e) {
    return bkHowPart(e.source, 'db-src-' + e.entry_no, currency) || bkLgDash();
  };
  var amount = function (e) {
    return bkDvCellAmount(e, currency);
  };
  var billId = function (e) {
    return 'db-head-' + e.entry_no;
  };
  return [
    { key: 'date', label: tx('Date'), prio: 1, sort: 'date', w: 96, html: true, cell: date },
    { key: 'no', label: tx('Entry'), prio: 6, sort: 'no', w: 150, html: true, cell: bkDvCellNo },
    { key: 'kind', label: tx('Kind'), prio: 5, sort: 'kind', w: 100, html: true, cell: kind },
    { key: 'party', label: tx('Party'), prio: 3, sort: 'party', w: 190, html: true, cell: party },
    /* RW1-14: in Lines the Bill description takes the room that is left and wraps in itself, so the buttons after it stay on its line */
    { key: 'bill', label: tx(docWordOfSide('')), prio: 4, w: 230, grow: true, html: true, tid: billId, cell: bill },
    { key: 'how', label: tx('Tender'), prio: 7, w: 160, html: true, cell: tender },
    { key: 'counter', label: tx('Counter'), prio: 8, w: 220, html: true, cell: bkDvCellCounter },
    { key: 'amount', label: tx('Amount'), prio: 2, pin: 'end', sort: 'amount', w: 130, html: true, cell: amount }
  ];
}
/**
 * M174 + booksfix2-1224 · THE TWO-WAY REVERSAL LINK, one renderer for the Day book (every View as), a ledger line and a T-account line: the reversed entry says "Reversed by <number>" (and why),
 * its reversal says "Reverses <number>"; each number goes to the other row (`go`, a function name). Both read the ONE link the reverse wrote: reversed_by on the original, reverses_entry_id on the
 * reversal (its original's number is found among the rows held, `near`; when that row is not held the reversal's own words still name it). Nothing is kept here.
 */
function bkRevLinkHTML(e, opt) {
  var no = bkRevOtherNo(e, opt.near);
  if (!no) return '';
  var link = no === '—' ? esc(no) : '<a data-cbsid="CMP044-C03"' + bkMountAttribute('CMP044') + ' href="#" class="mono" data-testid="' + esc(opt.link || opt.box + '-link') + '" onclick="event.stopPropagation();' + escJs(opt.go) + '(\'' + escJs(no) + '\');return false">' + esc(no) + '</a>';
  var words = esc(tx(BK_REV_WORDS[(e.reversed_by ? 'by' : 'of') + (opt.chip ? 'Chip' : '')])) + ' ' + link + (e.reversed_by && e.reversed_why ? ' — ' + esc(e.reversed_why) : '');
  return opt.chip ? ' <span class="cbl-chip" data-testid="' + esc(opt.box) + '">' + words + '</span>' : '<div style="font-size:var(--fs-1);color:var(--grey)" data-testid="' + esc(opt.box) + '">' + words + '</div>';
}
var BK_REV_WORDS = { by: 'Reversed by', byChip: 'reversed by', of: 'Reverses', ofChip: 'reverses' }; /* a chip sits inside a sentence, so its words are lower case */
/** the number at the other end of an entry's reversal link: its reversal's (reversed_by), or, for a reversal, its original's found among the rows held; '' for an entry that is neither or whose original is not held */
function bkRevOtherNo(e, near) {
  if (e.reversed_by) return e.reversed_by;
  var original = e.reverses_entry_id ? bkDvEntryById(near || [], e.reverses_entry_id) : null;
  return (original && (original.entry_no || original.ref)) || '';
}
/** the Day book's reversal line of an entry (its row is found by number, bkDvGoto) */
function bkDvRevChip(e) {
  return bkRevLinkHTML(e, { near: BK.dv && BK.dv.r && BK.dv.r.entries, go: 'bkDvGoto', box: 'db-rev-' + e.entry_no, link: 'db-rev-link-' + e.entry_no });
}
/** bring a row of the Day book into view (its reversal, from the chip) - or say it is outside these dates */
function bkDvGoto(no) {
  var safe = String(no).replace(/"/g, ''), journal = document.getElementById('bk_dvj'), shown = journal && journal.style.display !== 'none'; /* the Journal view draws its own rows (cap-daybook-view.js): the entry's first row is the one to show */
  var node = shown ? journal.querySelector('[data-testid="db-jrow-' + safe + '#0"]') : document.querySelector('#bk_dvlist [data-no="' + safe + '"]');
  if (!node) {
    toast(tx('Not in these dates'));
    return;
  }
  node.scrollIntoView({ block: 'center' });
  if (node.focus) node.focus();
}
/** the mirror entry a reversal adds to the Day book: the original's lines with debit and credit swapped, dated the day it was posted */
function bkDvReversalEntry(original, row, dayText) {
  return {
    entry_id: row.entry_id,
    entry_no: row.entry_no,
    posting_date: dayText,
    doc_date: dayText,
    event_type: 'reversal',
    narration: 'Reversal',
    source_chit_id: null,
    reverses_entry_id: original.entry_id,
    reversed_by: null,
    reversed_by_id: null,
    source: null,
    lines: (original.lines || []).map(function (item) {
      return Object.assign({}, item, { dr_minor: item.cr_minor, cr_minor: item.dr_minor });
    })
  };
}
/** is the Day book open and read (its view, its answer, its api) */
function bkDvIsOpen(dayView) {
  return !!dayView && !!dayView.r && !!dayView.api && BK.tab === 'daybook';
}
/** the (last) entry with this id in the Day book's list, or null */
function bkDvEntryById(entries, id) {
  var found = null;
  entries.forEach(function (e) {
    if (e.entry_id === id) found = e;
  });
  return found;
}
/** is this day text (YYYY-MM-DD) inside the Day book's shown range */
function bkDvDayInRange(dayText, range) {
  return !!dayText && dayText >= range.from && dayText <= range.to;
}
/** M175: a reversal repaints the Day book from what the server answered - the original says who reversed it, the mirror row is added - no read of the whole book. true = handled */
function bkDvReversed(id, row) {
  var dayView = BK.dv;
  if (!bkDvIsOpen(dayView)) return false;
  var ents = dayView.r.entries || [],
    found = bkDvEntryById(ents, id);
  if (!found || !row || !row.entry_no) return false;
  found.reversed_by = row.entry_no;
  found.reversed_by_id = row.entry_id || null;
  var dayText = String(row.posting_date || '').slice(0, 10);
  if (bkDvDayInRange(dayText, dayView.range)) ents.push(bkDvReversalEntry(found, row, dayText));
  dayView.r.count = ents.length;
  dayView.api.refresh();
  return true;
}
/** its next level: the gist (the lines merged by ledger), then the Dr/Cr lines — each tax and sales line with its rate, as the line carries it */
/** R7-12: each ledger of the gist says its side (Dr or Cr), the same words the day's header and the entry's lines use; ONE reader for the page (escaped) and the CSV (plain) */
function bkDvGistWords(e, c, safe) {
  return bkDvGist(e)
    .map(function (x) {
      return safe(x.name) + ' ' + safe(bkMoney(x.amt, c)) + ' ' + safe(tx(x.cr > 0 ? 'Cr' : 'Dr'));
    })
    .join(' · ');
}
function bkDvGistHTML(e, c) {
  return bkDvGistWords(e, c, esc);
}
function bkDvGistText(e, c) {
  return bkDvGistWords(e, c, String);
}
/* the Details cell of one day-book entry: kind, party, the entry's lines with their rate */
function bkDvNext(entry, currency, asLines, noParty, mine) {
  var entryNo = esc(entry.entry_no);
  var gist = bkDvGistHTML(entry, currency);
  var grey = 'color:var(--grey);font-size:var(--fs-1);text-transform:uppercase';
  return (
    '<div data-testid="db-lines-' +
    entryNo +
    '">' +
    (asLines ? '' : '<div data-testid="db-gist-' + entryNo + '" style="color:var(--grey);font-size:var(--fs-1);padding:2px 0 4px">' + gist + '</div>') +
    bkPostedByHTML(entry) /* R8-11: the opened entry says who made it (the one sentence), nothing for the owner's own */ +
    '<div style="' +
    grey +
    '">' +
    CBList.nextRow([esc(tx('Code')) + ' · ' + esc(tx('Ledger')), esc(tx('Debit')), esc(tx('Credit'))], [110, 110]) +
    '</div>' +
    bkDvJournalLines(entry, currency, noParty, mine) +
    bkDvJournalTotal(entry, currency) + bkBankLineHTML(entry) +
    '</div>'
  );
}
/** ACC-463: the entry's lines, one per account - Debit | Credit, no signs; the ledger you are in is bold */
function bkDvJournalLines(entry, currency, noParty, mine) {
  /* ⭐ THE RATE (Athi, 2026-10-02): "Output CGST 6%", "Sales @12%" — as the line carries it, never worked out here (R6 P2-13: CBLineWords.lineWords) */
  var side = function (minor) { return minor === null ? esc(tx('hidden')) : minor ? esc(bkMoney(minor, currency)) : ''; };
  return (entry.lines || []).map(function (item) {
    var party = item.party_name && !noParty ? ' · ' + esc(CBLineWords.lineWords(item, { no: (BK.dues && BK.dues[item.party_id] || {}).party_no }).party) : '';
    var account = '<span class="mono">' + esc(item.code) + '</span> ' + esc(item.name) + esc(CBLineWords.lineWords(item).rate) + (item.fx ? ' · ' + esc(bkFxText(item.fx)) : '') + party; /* C4: AUD 350.00 @ 54.60 */
    var row = CBList.nextRow([account, side(item.dr_minor), side(item.cr_minor)], [110, 110]);
    return mine && String(item.code) === String(mine) ? '<div class="lg-me" style="font-weight:700">' + row + '</div>' : row; /* the Ledgers page passes its code; the Day book none */
  }).join('');
}
/** ACC-463: the journal's Total row under an entry's lines - Debit and Credit, no signs (both the api's one total_minor; an entry balances) */
function bkDvJournalTotal(entry, currency) {
  var total = dayBookTotal(entry), shown = total == null ? '' : esc(bkMoney(total, currency)), cells = [esc(tx('Total')), shown, shown];
  return '<div data-testid="db-jtotal-' + esc(entry.entry_no) + '" style="font-weight:600;border-top:1px dashed var(--line,#ddd)">' + CBList.nextRow(cells, [110, 110]) + '</div>';
}
/** the Day book's period: Today · This month · This FY · Custom — applies on pick (no Show button); bkRange('db') reads it */
/** the financial years that hold entries, newest first, from the month rows GET /periods answers: [{ fy, from, to }]; a row with no `entries` count (an older api) adds nothing */
function bkEntryYearsOf(rows) {
  var byYear = {};
  (rows || []).forEach(function (row) {
    if (!(Number(row.entries) > 0) || !(Number(row.period) >= 1)) return;
    var held = byYear[row.fiscal_year] || (byYear[row.fiscal_year] = { fy: row.fiscal_year, from: '9999', to: '' }), start = String(row.start_date || '').slice(0, 10), end = String(row.end_date || '').slice(0, 10);
    if (start && start < held.from) held.from = start;
    if (end && end > held.to) held.to = end;
  });
  return Object.keys(byYear).map(function (key) { return byYear[key]; }).filter(function (year) { return year.to && year.from < '9999'; }).sort(function (a, b) { return a.to < b.to ? 1 : -1; });
}
/**
 * THE ONE "last year with entries" (walk 16 Dec, row 23): after a move-in the books hold a PAST year and nothing in this one, so a report that opens on "this year" read A$0.00 and -100 %.
 * The year a default window opens on when the running financial year holds no entry yet: the newest year that does ({ fy, from, to }), else null (this year has entries, or none has: the running year stays).
 * Every default period asks here through bkDbPeriod('fy') (Day book · Ledgers · Profit and loss), never a second reader of the periods.
 */
function bkLastYearWithEntries() {
  var held = (BK.lk && BK.lk.entryYears) || [];
  if (!held.length) return null;
  var now = String(bkFyNow());
  return held.some(function (year) { return String(year.fy) === now; }) ? null : held[0];
}
function bkDbPeriod(preset, custom) {
  var today = bkToday(), year = bkFyFrom(),
    opensOn = [year, bkBooksStart() || ''].sort().pop(); /* PATTERN-A (W-51): the default window opens on the later of the year's first day and the day the books start (the api's one books_start, read by bkPeriodsLoad): every screen's default is this */
  if (preset === 'today') return { preset: 'today', from: today, to: today };
  if (preset === 'month') return { preset: 'month', from: today.slice(0, 7) + '-01', to: today };
  if (preset === 'custom' && custom && custom.from && custom.to) return { preset: 'custom', from: custom.from, to: custom.to };
  var past = bkLastYearWithEntries();
  if (past) return { preset: 'fy', from: past.from, to: past.to, year: past.from, past: true }; /* this year holds nothing yet: open on the last year that does */
  return { preset: 'fy', from: opensOn, to: today, year: year };
}
/** the period one step back (dir -1) or forward (+1) from the Day book's: a day, a month, a financial year, or the same span of a custom range; never past today. null when there is nowhere to go. */
function bkDbStep(period, dir) {
  var today = bkToday(),
    dayOf = function (text) {
      return new Date(text + 'T00:00:00Z');
    },
    isoOf = function (date) {
      return date.toISOString().slice(0, 10);
    },
    from = dayOf(period.from),
    through = dayOf(period.to),
    first,
    last;
  if (period.preset === 'today') {
    first = last = new Date(through.getTime() + dir * 86400000);
  } else if (period.preset === 'month') {
    first = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + dir, 1));
    last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  } else if (period.preset === 'fy') {
    var yearFrom = dayOf(period.year || period.from); /* the opening window may start at the books' start: a step goes by the whole year, from the year's own first day */
    first = new Date(Date.UTC(yearFrom.getUTCFullYear() + dir, yearFrom.getUTCMonth(), yearFrom.getUTCDate()));
    last = new Date(Date.UTC(first.getUTCFullYear() + 1, first.getUTCMonth(), first.getUTCDate() - 1));
  } else {
    var span = Math.round((through - from) / 86400000) + 1;
    first = new Date(from.getTime() + dir * span * 86400000);
    last = new Date(first.getTime() + (span - 1) * 86400000);
  }
  if (isoOf(first) > today) return null;
  return { preset: period.preset, from: isoOf(first), to: isoOf(last) > today ? today : isoOf(last) };
}
function bkDbPeriodLabel(range, preset) {
  var dayMonthYear = { day: '2-digit', month: 'short', year: 'numeric' },
    dayMonth = String(range.from).slice(0, 4) === String(range.to).slice(0, 4) ? { day: '2-digit', month: 'short' } : dayMonthYear; /* no-year-ok: the year is said at the period's end; a period across New Year says it on both sides */
  return preset === 'today' ? bkDvFmt(range.to, dayMonthYear) : bkDvFmt(range.from, dayMonth) + ' – ' + bkDvFmt(range.to, dayMonthYear);
}
/**
 * SEAT RULE (P2-6): which of the owner's chores this seat is shown. Closing the day is the owner's, on the owner's counter: a seat inside a client's books gets no such notice (its link would leave the client for the firm's own till).
 * The to-do notices (bills to accept, customers overdue …) are for a seat that can act on them: an auditor reads, so sees none (the server refuses what they would open).
 */
function bkSeatChores() {
  var acting = typeof CBBooksActing !== 'undefined' ? CBBooksActing : null;
  return { day: !acting || acting.ownerChores(), todo: !acting || !acting.seatRefusal() };
}
/** the owner's chores as notices, for the seats that are shown them (bkSeatChores): the day not closed, then what waits */
function bkDvChoreNotices(dayClose, todoCounts, chores) {
  var notices = chores.day ? (dayClose || []).map(bkDvDayCloseNotice) : [];
  return chores.todo ? notices.concat(bkDvTodoNotices(todoCounts)) : notices;
}
/** one counter whose walk-in day is not closed (the api's day_close item, counted once in `needs`): the sentence and the way to the counter; no row of the books is read for it */
function bkDvDayCloseNotice(item, index) {
  return {
    cls: 'warn',
    tid: index ? 'strip-noclose-' + index : 'strip-noclose',
    onOpen: function () { if (typeof navTo === 'function') navTo('counter'); },
    text: txf(item.counter && item.counter !== '—' ? 'Walk-ins for {day} not closed yet on {counters} — close the day on the counter' : 'Walk-ins for {day} not closed yet — close the day on the counter', { day: bkDvFmt(item.day, { day: '2-digit', month: 'short', year: 'numeric' }), counters: item.counter })
  };
}
/** one "what waits on you" notice: a warning that says its count and opens its fix */
function bkTodoNotice(tid, text, onOpen) {
  return { cls: 'warn', tid: tid, text: text, onOpen: onOpen };
}
/** one bill → its sheet over the Day book; several → the Waiting list, whose rows open the sheet. Never Intake. */
function bkTodoAcceptOpen(todoCounts) {
  if (todoCounts.accept === 1 && (todoCounts.acceptIds || []).length === 1) openChitSheet(todoCounts.acceptIds[0]);
  else bkNoticeGo('accept');
}
/** what waits on you, as notices that open their fix (accept · suppliers to add · overdue · cheques · waiting); a count of 0 says nothing */
function bkDvTodoNotices(todoCounts) {
  var notices = [];
  if (todoCounts.accept)
    notices.push(bkTodoNotice('todo-accept', todoCounts.accept + ' ' + tx(todoCounts.accept === 1 ? 'supplier bill to accept' : 'supplier bills to accept'), () => bkTodoAcceptOpen(todoCounts)));
  if (todoCounts.supplier)
    notices.push(bkTodoNotice('todo-supplier', txn('{count} supplier to add', '{count} suppliers to add', todoCounts.supplier), () => bkNoticeGo('supplier')));
  if (todoCounts.overdue)
    notices.push(bkTodoNotice('todo-overdue', todoCounts.overdue + ' ' + tx(todoCounts.overdue === 1 ? 'customer late' : 'customers late'), () => bkTab('dues')));
  if (todoCounts.cheques)
    notices.push(bkTodoNotice('todo-cheques', todoCounts.cheques + ' ' + tx(todoCounts.cheques === 1 ? 'cheque to deposit / clear' : 'cheques to deposit / clear'), () => bkTab('cheques')));
  if (todoCounts.waiting) notices.push(bkTodoNotice('todo-waiting', todoCounts.waiting + ' ' + tx('waiting to be recorded'), () => bkTab('waiting')));
  return notices;
}
/** "amounts in AUD": the Day book's one currency line, drawn in the stepper slot so it shares the toolbar band */
function bkDvAmountsHTML() {
  return '<span class="sub dbv-amt" data-testid="db-amounts-in">' + esc(txf('amounts in {c}', { c: bkCur(BK.dv && BK.dv.r && BK.dv.r.currency) })) + '</span>';
}
/** the period stepper (‹ earlier · later ›, the Back / Next stops of the lists) and ＋ Entry (cap-entry.js, loaded by CB Accounts): the one door to a manual entry, in the slot CBList gives the head — the page that loads cap-entry offers it, nobody else */
function bkDvStepSlot(period, dayRange) {
  return function (el) {
    var currentPeriod = { preset: period.preset, from: dayRange.from, to: dayRange.to },
      back = bkDbStep(currentPeriod, -1),
      forward = bkDbStep(currentPeriod, 1),
      step = function (dir, to, tid, word, mark) {
        return '<button data-cbsid="TSK006-B1' + (dir < 0 ? '4' : '5') + '"' + bkMountAttribute('TSK006') + ' type="button" class="cbl-chip" data-testid="' + tid + '" aria-label="' + esc(tx(word)) + '" title="' + esc(tx(word)) + '"' + (to ? '' : ' disabled') + ' style="min-height:44px;min-width:44px">' + mark + '</button>';
      };
    var canAdd = bkDvCanAdd() && !bkSeatWhy(); /* W-RH1-P2-ENTRY: a read-only grant is not offered a write control at all (decided 23 Dec) */
    var addWhy = canAdd ? bkSeatWhy() : ''; /* a read-only seat: the button is drawn GREYED with the sentence, not live (P2-7) */
    el.innerHTML =
      (typeof bkDvAmountsHTML === 'function' ? bkDvAmountsHTML() : '') + /* the currency, said once, on the toolbar's own band beside the stepper (was a row of its own at 390) */
      step(-1, back, 'db-step-back', 'Earlier', '‹') + step(1, forward, 'db-step-next', 'Later', '›') +
      (canAdd
        ? '<button data-cbsid="CMP007-B01"' + bkMountAttribute('CMP007') + ' type="button" class="cbl-chip" data-testid="db-add" aria-label="' + esc(tx('New entry')) + '"' + (addWhy ? ' disabled aria-disabled="true" title="' + esc(addWhy) + '"' : '') + ' style="' + (addWhy ? 'cursor:not-allowed;opacity:.55' : 'cursor:pointer') + ';min-height:44px;font-weight:700">＋ ' + esc(tx('Entry')) + '</button>'
        : '');
    var stepper = function (to) {
      return function () {
        if (!to) return;
        BK.dbp = to;
        bkTab('daybook', true);
      };
    };
    var buttons = el.querySelectorAll('button');
    buttons[0].onclick = stepper(back);
    buttons[1].onclick = stepper(forward);
    if (canAdd && !addWhy)
      buttons[2].onclick = function () {
        enOpen();
      };
  };
}
/** may this seat add an entry from the Day book: the entry opener is loaded and the seat is not a customer's */
function bkDvCanAdd() {
  return typeof enOpen === 'function' && !(typeof SESSION !== 'undefined' && SESSION && SESSION.role === 'customer');
}
/** the to-do counts the Day book's head says: late customers are Dues' business where the head is one line of controls (daybookrow) */
function bkDvOwnCounts(counts) {
  var oneLine = window.CBDayView && window.CBDayView.topRow();
  return oneLine ? Object.assign({}, counts, { overdue: 0 }) : counts;
}
/** the head the Day book declares: its period, and what waits on you as notices that open their fix (a counter's day not closed, the to-do rows) */
function bkDvHead() {
  var view = BK.dv,
    reply = view.r,
    currency = reply && reply.currency,
    dayRange = view.range,
    todoCounts = bkDvOwnCounts(view.todo),
    period = BK.dbp || bkDbPeriod('fy');
  var chips = [],
    notices = bkDvChoreNotices(reply && reply.day_close, todoCounts, bkSeatChores()); /* the api's day_close and the to-do rows; the ONE needs count and its filter are the list's pill */
  bkDvClaimTie(notices, currency);
  return {
    period: {
      label: bkDbPeriodLabel(period.past ? { from: period.from, to: period.to } : dayRange, period.preset), /* W-RH1-P2-DBLABEL: a year chosen for its entries is named by its own dates, never today's span */
      value: period.preset,
      custom: { from: dayRange.from, to: dayRange.to },
      presets: [
        ['today', tx('Today')],
        ['month', tx('This month')],
        ['fy', period.past ? tx('Last year with entries') : bkFyWord('This FY')],
        ['custom', tx('Custom')]
      ],
      onPick: function (v, range) {
        if (v === 'custom' && !range) return;
        BK.dbp = bkDbPeriod(v, range);
        bkTab('daybook', true);
      }
    },
    chips: chips,
    notices: notices,
    slot: bkDvStepSlot(period, dayRange)
  };
}
/** the Evidence state of an entry (CBEvidence.stateOf, the chip's own): flag · none · nodoc · held; null when the server sent none */
/** R8 (R5 #3): a purchase return the BAS netted off the claim (unsupported_input.returned_items, the server's) is listed with the purchases behind See them */
function bkDvClaimReturn(e) {
  var items = (BK.dvTie && BK.dvTie.returned_items) || [];
  return items.some(function (it) { return String(it.entry_id) === String(e.entry_id); });
}
/** R8 (R5 #3): the line that says how the list behind See them adds up to the BAS figure; nothing when the list was not opened from the BAS */
function bkDvClaimTie(notices, currency) {
  var words = BK.dvTie && CBEvidence.claimTie ? CBEvidence.claimTie(BK.dvTie, function (minor) { return bkMoney(minor, currency); }, BK.dvForm) : '';
  if (words) notices.push({ cls: 'warn', tid: 'claim-tie', text: words });
}
function bkDvEvState(e) {
  return e && e.evidence ? CBEvidence.stateOf(e.evidence) : null;
}
function bkDvEvRank(e) {
  var s = bkDvEvState(e);
  return s ? s.rank : 9;
}
/** does this entry show the chip state asked for? 'flag' also takes a purchase return the BAS netted off (the drawn Day book asks the same) */
function bkDvEvMatch(e, v) { var state = bkDvEvState(e); return (!!state && state.key === v) || (v === 'flag' && bkDvClaimReturn(e)); }
/** the fifth filter, Evidence: one choice per state the chip can show, with how many entries hold it (R8: a purchase return the BAS netted off counts beside the flagged) */
function bkDvEvidenceFilter(ents) {
  var held = {}; /* which states the read holds (presence only: the one count is the api's `needs`, shown in the one strip) */
  ents.forEach(function (entry) { var state = bkDvEvState(entry); if (state) held[state.key] = 1; });
  if (ents.some(bkDvClaimReturn)) held.flag = 1;
  var evidenceWords = CBEvidence.words;
  return {
    key: 'evidence',
    label: tx('Evidence'),
    all: tx('Evidence'),
    match: bkDvEvMatch,
    options: ['flag', 'none', 'nodoc', 'held']
      .filter(function (k) {
        return held[k];
      })
      .map(function (k) {
        return { v: k, label: tx(evidenceWords[k]) };
      })
  };
}
/** the Day book's filters: one per dimension (Kind · Tender · Counter · Person), then Evidence and Saved when those are on — each with the options the read actually holds */
function bkDvFilters(entries) {
  var ents = entries || [];
  var filters = BK_DV_DIMS.map(function (x) {
    var seen = [];
    ents.forEach(function (e) {
      bkDvVals(e, x[0]).forEach(function (item) {
        if (seen.indexOf(item) < 0) seen.push(item);
      });
    });
    if (x[0] === 'kind')
      seen.sort(function (first, second) {
        return BK_KINDS.indexOf(first) - BK_KINDS.indexOf(second);
      });
    else seen.sort();
    return {
      key: x[0],
      label: tx(x[1]),
      all: tx(x[1]),
      match: function (e, v) {
        return bkDvVals(e, x[0]).indexOf(v) >= 0;
      },
      options: seen.map(function (item) {
        return {
          v: item,
          label: x[0] === 'counter' ? counterWord(item) : x[0] === 'by' ? item + (bkIsShopName(item) ? ' ' + tx('(owner)') : '') : tx(item)
        };
      })
    };
  });
  if (BK.ev) filters.push(bkDvEvidenceFilter(ents));
  if (bkFlagsOn())
    filters.push({ key: 'flag', label: tx('Saved'), all: tx('Saved'), match: function (e, v) { return v === 'noted' ? BK.fl.noted(e.entry_id) > 0 : BK.fl.bookmarked(e.entry_id); }, options: [{ v: 'bookmarked', label: tx('Bookmarked') }, { v: 'noted', label: tx('With a note') }] }); /* CMP066: my own bookmarks, never the Checked n of m */
  return filters;
}
/** the Day book's columns: the base set, then Evidence · Mark · Saved when those are on */
function bkDvColumns(c) {
  var cols = bkDvCols(c);
  if (BK.ev)
    cols.splice(cols.length - 1, 0, { key: 'evidence', sort: 'evidence', label: tx('Evidence'), prio: 2, w: 170, keep: true, html: true, cell: function (e) { return BK.ev.chip(e); }, value: function (e) { var s = bkDvEvState(e); return s ? s.word : ''; } }); /* CMP062: never cut to make room; every posted entry carries the chip (S1: attach to ANY entry); No source reads Attach receipt / No receipt, quiet, never a fault */
  if (BK.mk && BK.mk.state().may)
    cols.splice(1, 0, { key: 'mark', label: tx('Mark'), prio: 2, w: 120, html: true, cell: function (e) { return BK.mk.chip(e.entry_id); }, value: function (e) { var m = BK.mk.row(e.entry_id); return m ? m.label || '' : ''; } }); /* ACC-358: the auditor's mark, read-only here; a Query opens its sheet for a reply */
  if (bkFlagsOn())
    cols.splice(cols.length - 1, 0, { key: 'flag', label: tx('Saved'), prio: 2, w: 80, keep: true, html: true, cell: function (e) { return BK.fl.chip(e.entry_id, String(e.entry_no || '') + (e.posting_date ? ' · ' + e.posting_date : '')); }, value: function (e) { return BK.fl.bookmarked(e.entry_id) ? 1 : 0; } }); /* CMP066 */
  return cols;
}
/** W15-116 / W15-117 ⚑ Needs you for the Day book (see the mount) */
function bkDvNeeds() {
  return {
    hideClear: true, /* one strip: no "All clear" beside a quiet page */
    extra: function () { return !bkSeatChores().day ? [] : ((BK.dv && BK.dv.r && BK.dv.r.day_close) || []).map(function (item) { return { entry_no: 'close:' + item.counter + ':' + item.day, close: item }; }); }, /* a missed day close is a thing that needs you: Next steps onto it */
    quiet: function () {
      var quiet = BK.dv && BK.dv.r && BK.dv.r.quiet;
      return typeof quiet === 'number' && quiet > 0 ? txn('{count} entry has no bill or receipt attached', '{count} entries have no bill or receipt attached', quiet) : ''; /* the api's `quiet`: shown apart, never counted as an ask (W15-116) */
    },
    count: function () {
      var asks = BK.dv && BK.dv.r && BK.dv.r.needs;
      return typeof asks === 'number' ? asks : null; /* the api's one count (absent: nothing is drawn, never 0) */
    },
    match: function (entry) {
      var held = bkDvEvState(entry);
      return !!((held && held.key === 'flag') || (BK.mk && BK.mk.row(entry.entry_id) && BK.mk.row(entry.entry_id).class === 'open'));
    },
    rank: function (entry) {
      return BK.mk && BK.mk.row(entry.entry_id) && BK.mk.row(entry.entry_id).class === 'open' ? 2 : 1;
    },
    onNext: function (entry) {
      if (entry.close) { if (typeof navTo === 'function') navTo('counter'); return; }
      var open = BK.mk && BK.mk.row(entry.entry_id) && BK.mk.row(entry.entry_id).class === 'open';
      if (open) BK.mk.sheet(entry.entry_id, {});
      else if (BK.ev) BK.ev.sheet(entry, {});
    }
  };
}
/** the Day book's sorts: as recorded · date · entry · kind · party · amount (· evidence when it is on) */
function bkDvSorts() {
  var by = bkSortBy;
  return [
    { key: 'rec', label: tx('As recorded'), cmp: function () { return 0; } },
    {
      key: 'date',
      label: tx('Date'),
      cmp: function (a, b) {
        return (
          String(a.posting_date).localeCompare(String(b.posting_date)) || String(a.entry_no).localeCompare(String(b.entry_no), undefined, { numeric: true })
        );
      }
    },
    {
      key: 'no',
      label: tx('Entry'),
      cmp: by(function (e) {
        return e.entry_no;
      })
    },
    {
      key: 'kind',
      label: tx('Kind'),
      cmp: by(function (e) {
        return BK_KINDS.indexOf(dayBookKind(e));
      }, true)
    },
    {
      key: 'party',
      label: tx('Party'),
      cmp: by(function (e) {
        return bkDvParty(e);
      })
    },
    { key: 'amount', label: tx('Amount'), cmp: by(dayBookTotal, true) }
  ].concat(BK.ev ? [{ key: 'evidence', label: tx('Evidence'), cmp: by(bkDvEvRank, true) }] : []);
}
var BK_DV_GROUPS = [
  ['day', 'Day'],
  ['week', 'Week'],
  ['month', 'Month']
];
/** the columns shown at first: every one the Day book does not pin to the end */
function bkDvDefaultCols(cols) {
  return cols
    .filter(function (col) {
      return col.pin !== 'end';
    })
    .map(function (col) {
      return col.key;
    });
}
/** a Day book row's second line: its next-step words, and in the lines view its evidence chip (CMP062) */
function bkDvNextCell(e, currency, ctx) {
  return (window.CBDayView ? window.CBDayView.billLine(e) : '') + bkDvNext(e, currency, ctx.view === 'lines') + (ctx.view === 'lines' && BK.ev ? '<div data-testid="db-ev-' + esc(e.entry_no) + '" style="padding:4px 0">' + BK.ev.chip(e) + '</div>' : '');
}
/** THE ONE decision on crediting a sale's chit from the Day book: 'counter' (the till's return sheet takes it) · 'sent' (no door yet: the button is greyed and says why) · '' (not a live sale with a chit) */
function bkDvCreditWay(entry) { var source = entry.source; return !source || source.kind !== 'bill' || !source.chit_id || entry.reversed_by || entry.reverses_entry_id || entry.event_type === 'reversal' ? '' : source.counter ? 'counter' : 'sent'; }
/** the seat's refusal sentence for a write control ('' = may try): CBBooksActing.seatRefusal, the one answer every greyed write reads */
function bkSeatWhy() {
  return typeof CBBooksActing !== 'undefined' ? CBBooksActing.seatRefusal() : '';
}
/** the customer a typed invoice was raised to: the party of its debit line (a typed sale has the one customer line), or null */
function bkDvKeyedCustomer(e) {
  var line = (e.lines || []).filter(function (item) {
    return item.party_id && item.dr_minor > 0; /* sum-ok: which side of the entry the customer is on, no figure is shown or added */
  })[0];
  return line ? line.party_id : null;
}
/** a sale typed into the books (no chit): the one door for crediting part of it is the entry sheet's "Credit a customer", with the customer and the invoice filled in; the server's cap and may/why decide the rest */
function bkDvKeyedInvoice(e) {
  return !!(e.event_type === 'sale_bill' && !e.source_chit_id && !e.reversed_by && !e.reverses_entry_id && e.entry_no && bkDvKeyedCustomer(e) && typeof enOpen === 'function');
}
/** the Day book action that credits part of a typed invoice (one object, so bkDvActions stays short) */
function bkDvCreditPartAction() {
  return { id: 'credit_part', icon: '↩', label: 'Credit part of this', tid: 'db-credit-part', why: bkSeatWhy, when: bkDvKeyedInvoice, run: bkDvCreditPart };
}
/** open "Credit a customer" at this typed invoice (its number is how the server names the sale); the Day book refreshes after the note is saved */
function bkDvCreditPart(e) {
  enOpen({ kind: 'sale_credit_note', v: { customer: bkDvKeyedCustomer(e), against_ref: e.entry_no }, ref: bkRef(), after: function () { return typeof bkTab === 'function' ? bkTab('daybook', true) : null; } });
}
/** Reverse this entry: insert-only — adds the mirror entry, never edits (cap-entry.js enReverse asks first); none when the page has no enReverse */
function bkDvActions() {
  /* RW1-27: a sale (a bill, not a walk-in day's one entry) offers Credit note: the till's one return sheet opens at that bill; a bill credited in full says so instead (CBSheet.creditNote) */
  var credit = {
    id: 'credit',
    icon: '↩',
    label: 'Credit note',
    tid: 'db-credit',
    why: function (entry) { return bkSeatWhy() || (bkDvCreditWay(entry) === 'sent' ? tx('This invoice was sent, so it cannot be credited here yet.') : ''); },
    when: function (entry) {
      return !!(bkDvCreditWay(entry) && window.CBSheet && CBSheet.creditNote);
    },
    run: function (entry) { CBSheet.creditNote(entry.source.chit_id); }
  };
  var creditPart = bkDvCreditPartAction();
  return typeof enReverse === 'function'
    ? [
        credit,
        creditPart,
        {
          id: 'reverse',
          icon: '↩',
          label: 'Reverse this entry',
          tid: 'db-reverse',
          why: bkSeatWhy,
          when: function (entry) {
            return !!entry.entry_id && !entry.reversed_by && !entry.reverses_entry_id && entry.event_type !== 'reversal';
          },
          run: function (entry) {
            enReverse(entry.entry_id, entry.entry_no);
          }
        }
      ]
    : [credit, creditPart];
}
/** the Day book's grouping of one entry: the label and key of its day, week or month by the chosen mode */
function bkDvGroupBy(e, mode) {
  var g = bkDvGroupOf(e.posting_date, mode);
  return [g.label, g.key];
}
/** the Day book's grouping: by day (default), week or month, each group's figure from the day view when it has one, else the entries' own sum */
function bkDvGroup(dayLib, currency) {
  var fig = (rows, mode, key) => (dayLib && mode === 'day' && dayLib.dayFig(bkDvGroupDrCr(mode, key, currency), currency)) || bkDvGroupSummary(currency, bkDvGroupDrCr(mode, key, currency), bkDvGroupEntries(mode, key));
  return { default: 'day', tid: 'db', options: BK_DV_GROUPS, by: bkDvGroupBy, fig: fig };
}
/** the Day book rows' line as text (gist) and as trusted markup (gistHtml): the classification view's when it is loaded, else today's line */
function bkDvGistFns(currency) {
  return {
    gist: function (e) {
      return window.CBDayView ? window.CBDayView.gist(e, currency, bkDvGistText) : bkDvGistText(e, currency); /* View as: A/B/C/D (cap-daybook-view.js), D is today's line */
    }, gistHtml: function (e) { return window.CBDayView ? window.CBDayView.html(e, currency, bkDvGistText) : esc(bkDvGistText(e, currency)); }, /* the same line as trusted markup: A is the reason big and the ledger small */
  };
}
/** declare the Day book's list once per read: its columns, grouping, five filters (Kind · Tender · Counter · Person · Evidence), sorts, search, next level, CSV — the page paints nothing else */
function bkDvMount(el) {
  var dayView = BK.dv,
    currency = dayView.r.currency, dayLib = window.CBDayView,
    filters = bkDvFilters(dayView.r.entries).concat(dayLib ? [dayLib.filter(dayView.r.entries)] : []), /* the Classification filter (cap-daybook-view.js) stands beside Kind, Tender, Counter, Person */
    cols = dayLib ? dayLib.tableCols(bkDvColumns(currency), currency) : bkDvColumns(currency),
    preset = BK.dvPreset; /* a link from another page (BAS: See them) opens the list narrowed; once */
  BK.dvPreset = null; BK.dvTie = preset ? BK.dvClaim : null; /* R8: See them also lists the returns netted, and the tie line says how the list adds up to the BAS */
  return CBList.mount(el, {
    key: 'daybook',
    preset: preset || undefined,
    toprow: dayLib ? dayLib.topRow() : null /* switch part 'daybookrow': Group, Sort and View as are dropdowns in the list's one line */,
    /* W15-116 / W15-117: ⚑ Needs you — the server's count over the range (/attention: no tax invoice, or an open query); the row's own flag and mark say which; Next › opens the next entry's evidence or query */
    needs: bkDvNeeds(),
    t: tx,
    view: dayLib ? dayLib.view() : 'lines' /* the Table is the grid (wide default), Words/List/Accounts read as a line a record (Athi, 2026-10-02) */,
    rows: () => (dayLib ? dayLib.rows(dayView.r.entries || []) : dayView.r.entries || []), /* the paint mark that lets the classification strip follow (cap-daybook-view.js) */
    rowClass: (e) => (BK.mk && BK.mk.state().may ? BK.mk.rowClass(e.entry_id) : ''),
    id: (e) => e.entry_no,
    head: bkDvHead,
    columns: cols,
    defaultCols: dayLib && dayLib.view() === 'grid' ? dayLib.defaultCols(cols) : bkDvDefaultCols(cols),
    rowTid: (e) => 'db-entry-' + e.entry_no,
    rowAttrs: (e) => ({ 'data-no': e.entry_no }),
    ...bkDvGistFns(currency), /* the row's line (gist) and the same line as trusted markup (gistHtml) */
    gistTid: (e) => 'db-gist-' + e.entry_no,
    next: function (e, ctx) {
      return bkDvNextCell(e, currency, ctx); /* CMP062 S1: the chip on every posted entry in Lines too, so a no-source entry can take a receipt */
    },
    group: bkDvGroup(dayLib, currency),
    filters: filters,
    search: (e) => bkDvText(e, currency),
    searchHint: tx('Search party, bill, amount'),
    loadAll: { incomplete: bkDvIncomplete, run: bkDvLoadAll },
    sorts: bkDvSorts(),
    csv: (rows) => bkDvDownload(rows),
    actions: bkDvActions(),
    tids: { expand: 'db-expand-all', collapse: 'db-collapse-all', csv: 'db-csv', count: 'db-count' },
    empty: { title: tx('Nothing in these dates') }
  });
}
/** ACC-358 (cap-mark.js): the auditor's marks arrive on each Day book entry; the owner sees the chip and may reply to a Query, never set one (the server's `mark_actions` says so) */
function bkMarksIngest(r, list) {
  if (!bkMarkControl()) return;
  BK.mk.ingest(list || r.entries, r);
}
/** the ONE mark control (adopter acc.audit): the Day book and the Receivables / Payables bill list read the same marks through it — null on a page that loads no cap-mark.js */
function bkMarkControl() {
  if (typeof CBMark === 'undefined') return null;
  if (!BK.mk) {
    BK.mk = CBMark.use({ adopter: 'acc.audit', call: api, period: function () { return BK.dv && BK.dv.range; } }); /* the Checked n of m counts the range the list shows */
    BK.mk.onChange(function () {
      if (BK.dv && BK.dv.api) BK.dv.api.refresh();
      if (BK.lt && BK.lt.api) BK.lt.api.refresh();
    });
  }
  return BK.mk;
}
/** CMP062 (cap-evidence.js): each Day book entry arrives with its evidence; the chip says what is held, a press opens the sheet, a file opens through the seat's own headers (the adviser's X-Books-For rides in CBBooksActing) */
function bkEvidenceIngest(list) {
  if (typeof CBEvidence === 'undefined') return;
  if (!BK.ev)
    BK.ev = CBEvidence.use({
      raw: function (path) {
        return fetch(CFG.API_BASE + path, { cache: 'no-store', headers: CBBooksActing.authHeaders() }).then(function (res) { return res.ok ? res : cbRefusalRead(res, tx('Could not open that file.')).then(function (refusal) { throw refusal; }); }); /* a refusal keeps its own code and words (cap-evidence says them) */
      },
      mayAttach: bkMayWrite, /* the server decides again (POST /api/books/evidence: the owner, an edit seat, or an adviser acting for a client; never an auditor) */
      attach: bkAttachToEntry,
      after: function () { bkTab('daybook', true); }
    });
  BK.ev.ingest(list);
}
/** S1 (b887): a receipt on a posted entry: the page's one file picker and size/empty check (attach-ui.js), then POST /api/books/evidence { entry_id } (the books door: an adviser acting for a client sends X-Books-For with the token, so the receipt lands in the CLIENT's books, FW2-03) — the server checks the seat, the type by its bytes and the entry; → the answer, or null when the picker was cancelled */
function bkAttachToEntry(entry, given) {
  return (given ? Promise.resolve(given) : cbAttachChoose()).then(function (file) {
    if (!file || !cbAttachAccept(file)) return null;
    return cbAttachB64(file).then(function (data) {
      return fetch(CFG.API_BASE + '/api/books/evidence', { method: 'POST', cache: 'no-store', headers: Object.assign(CBBooksActing.authHeaders(), { 'Content-Type': 'application/json' }), body: JSON.stringify({ entry_id: entry.entry_id, name: file.name, mime: file.type || 'application/octet-stream', data_base64: data }) }).then(function (reply) {
        return reply.json().catch(function (failure) { return bkQuiet('attach-entry', failure, {}); }).then(function (j) {
          if (!reply.ok) throw typeof cbRefusalError === 'function' ? cbRefusalError(reply, j) : new Error(j.message || 'API ' + reply.status);
          return j;
        });
      });
    });
  });
}
/**
 * CMP066 (cap-flag.js): the owner's own private bookmarks and notes on this business's entries. The call carries the token and NOTHING else: never X-Books-For, so a flag is kept in the caller's own organisation.
 * Only on the business's OWN books here (bkFlagsIngest); while acting for a client the P&L's Explain uses this same call (bkExplainControl): token only, so the note stays in the firm's own organisation.
 */
function bkFlagCall(method, path, body) {
  return fetch(CFG.API_BASE + path, { method: method, cache: 'no-store', headers: Object.assign(CBBooksActing.tokenHeader(), { 'Content-Type': 'application/json' }), body: body ? JSON.stringify(body) : undefined }).then(function (reply) {
    return reply.json().catch(function (failure) { return bkQuiet('flag-call', failure, {}); }).then(function (j) {
      if (!reply.ok) throw typeof cbRefusalError === 'function' ? cbRefusalError(reply, j) : new Error(j.message || 'API ' + reply.status);
      return j;
    });
  });
}
function bkFlagsOn() {
  return !!BK.fl && !BK.fl.off() && BK.fl.ready();
}
/** takes the evidence flags the api sent with the Day book list into the page state */
function bkFlagsIngest(list) {
  if (typeof CBFlag === 'undefined' || !SESSION.entityId || (typeof CBBooksActing !== 'undefined' && CBBooksActing.current())) return;
  if (!BK.fl) BK.fl = CBFlag.use({ call: bkFlagCall, kind: 'posting', entity: function () { return SESSION.entityId; } });
  var flags = BK.fl;
  flags.load((list || []).map(function (e) { return e.entry_id; }).filter(Boolean)).then(function () {
    var host = document.getElementById('bk_dvlist'), d = BK.dv;
    if (BK.fl !== flags || !d || !host) return;
    if (bkFlagsOn() && !d.flDrawn) {
      d.flDrawn = true; /* the Saved column and filter exist only once the answer is in: the list is drawn again, once */
      if (d.api && d.api.destroy) d.api.destroy();
      d.api = bkDvMount(host);
    } else if (d.api) d.api.refresh();
  });
}
/** the Day book tab: one date range of entries, the strip and the to-do read together */
/** 5-YEAR GROWTH (l16-scale): the Day book reads one page at a time, newest first (the server's keyset, ?limit · ?order=desc · ?after); "Older" asks for the next. Never the whole range. */
var BK_PAGE = 100;
/** the Day book tab: the filters, the list of entries and its evidence marks */
async function bkDaybook(body) {
  var range = bkRange('db');
  try {
    /* the strip and the to-do read routes that already exist — the day book's own, dues, cheques, health — together */
    /* the Day book does NOT wait for /dues (growth5y: it reads every party's balance and was the slow one): the list paints from its own read; the names and the overdue count arrive after */
    /* 5-YEAR GROWTH (l16-scale): one page at a time, newest first */
    var reads = await Promise.all([api('booksDaybook', { query: Object.assign({ limit: BK_PAGE, order: 'desc' }, range) }), bkChequesLoad(), bkHealthLoad()]);
    var daybook = reads[0];
    BK.dv = { r: daybook, range: range, todo: bkTodoCounts(BK.duesRaw || null, reads[1], reads[2]) };
    bkDuesPages(function (more) { return api('booksDues', { query: more }); }).then(
      function (dues) {
        bkDuesStore(dues); /* the same read names each entry's party (bkPartyLabel) */
        if (BK.dv && BK.dv.r === daybook) {
          BK.dv.todo = bkTodoCounts(dues, reads[1], reads[2]);
          if (BK.dv.api) BK.dv.api.refresh();
        }
      },
      function (failure) {
        bkQuiet('daybook-dues', failure);
      }
    );
    /* the strip adds up the LAST day's sales from the entries held: while the page is still inside that day (a busy day), the next page is read too — a strip of half a day would be silent */
    for (var more = 0; more < 5 && bkDvOpenDay(daybook, range); more++) daybook = await bkDvAppend(daybook, await api('booksDaybook', { query: Object.assign({ limit: BK_PAGE, order: 'desc', after: daybook.next }, range) }));
    BK.dv.r = daybook;
    bkMarksIngest(daybook);
    bkEvidenceIngest(daybook.entries); /* CMP062: what stands behind each entry */
    bkFlagsIngest(daybook.entries); /* CMP066: and my bookmarks of them (one read; the list is drawn again when it answers) */
    /* P-04: the ONE needs strip is the list's pill, counted by the api over the whole range (`needs`); no second strip, no second read */
    body.innerHTML = '<div class="attn-col"><div id="bk_dvview" data-testid="db-view"></div><div id="bk_dvlist" data-testid="db-list"></div></div><div id="bk_dvpager" data-testid="db-pager"></div>';
    BK.dv.api = bkDvMount(document.getElementById('bk_dvlist')); if (window.CBDayView) window.CBDayView.mount(document.getElementById('bk_dvview'));
    bkPagerPaint('bk_dvpager', 'db', daybook, 'Older', 'newest first', bkDvOlder);
    bkDvCountsHook(daybook, range);
  } catch (e) {
    body.innerHTML = bkErr(e);
  }
}
/** is the oldest entry held still on the range's last day, with more behind it? */
function bkDvOpenDay(r, q) {
  var list = r.entries || [];
  return !!r.next && !!list.length && String(list[list.length - 1].posting_date || '').slice(0, 10) === q.to;
}
/** the next page joined to what is held (entries appended, the cursor and the range's totals the newest reply's) */
async function bkDvAppend(r, reply) {
  return Object.assign({}, reply, { entries: (r.entries || []).concat(reply.entries || []), count: (r.entries || []).length + (reply.entries || []).length });
}
/** LOAD-ALL: a search and the CSV cover the WHOLE selected range, so every page is read before they run (BK_ALL_PAGES pages at most; a cap or a failed read is said, never hidden) */
var BK_ALL_PAGES = 100;
function bkDvIncomplete() {
  var d = BK.dv;
  return !!(d && d.r && d.r.next && !d.capped && !d.failed);
}
/** '' when every entry of the range is held, else the sentence that goes in the file and on the screen */
function bkDvPartialNote(d) {
  if (!d || !d.r || !d.r.next) return '';
  var held = (d.r.entries || []).length;
  return txf('NOT COMPLETE: only {held} of {total} entries were loaded, so this list and file leave out the older ones. Narrow the dates to see them all.', { held: held, total: Number(d.r.total || held) });
}
/** read every remaining page of the day book (up to BK_ALL_PAGES) so a total or an export covers the whole range; one read at a time, kept on the book */
function bkDvLoadAll() {
  var book = BK.dv;
  if (!book || !bkDvIncomplete()) return Promise.resolve();
  if (book.allRead) return book.allRead;
  book.allRead = (async function () {
    try {
      for (var pages = 0; book.r.next && pages < BK_ALL_PAGES; pages++) {
        var reply = await api('booksDaybook', { query: Object.assign({ limit: BK_PAGE, order: 'desc', after: book.r.next }, book.range) });
        if (BK.dv !== book) return;
        bkMarksIngest(reply);
        bkEvidenceIngest(reply.entries);
        bkFlagsIngest(reply.entries);
        book.r = await bkDvAppend(book.r, reply);
      }
      if (book.r.next) book.capped = true;
    } catch (failure) {
      book.failed = true;
      bkQuiet('dv-load-all', failure);
    } finally {
      book.allRead = null;
      if (BK.dv === book) {
        var note = bkDvPartialNote(book);
        if (note && typeof toast === 'function') toast(note);
        bkPagerPaint('bk_dvpager', 'db', book.r, 'Older', 'newest first', bkDvOlder);
      }
    }
  })();
  return book.allRead;
}
/** "Older": the next page of the Day book, newest first */
async function bkDvOlder() {
  var dayView = BK.dv;
  if (!dayView || !dayView.r || !dayView.r.next || dayView.busy) return;
  dayView.busy = true;
  try {
    var reply = await api('booksDaybook', { query: Object.assign({ limit: BK_PAGE, order: 'desc', after: dayView.r.next }, dayView.range) });
    if (BK.dv !== dayView) return;
    bkMarksIngest(reply);
    bkEvidenceIngest(reply.entries);
    bkFlagsIngest(reply.entries); /* CMP066 */
    dayView.r = await bkDvAppend(dayView.r, reply);
    if (dayView.api) dayView.api.refresh();
    bkPagerPaint('bk_dvpager', 'db', dayView.r, 'Older', 'newest first', bkDvOlder);
  } catch (e) {
    if (typeof toast === 'function') toast(bkWhy(e));
  } finally {
    dayView.busy = false;
  }
}
/**
 * THE HOOK for the server's counts (l16-finfix, "Needs attention"): the filter and Evidence counts of this list must come from the server over the whole range, not from the page held. When that route lands it is called
 * here with the range, and its answer replaces the counts the filters draw; until then the filters work on the entries held and the pager says how many are held of how many there are.
 */
function bkDvCountsHook(r, range) {
  BK.dv.counts = null; /* set from the server's counts route over the range when it exists */
}
/** the one pager line under a paged list: "↓ Older 100 · 100 of 7,701 · newest first" — nothing when the whole range is held. The button is the list unit's own "show more" (CMP037-B05) */
function bkPagerPaint(id, key, reply, word, order, onMore) {
  var node = document.getElementById(id);
  if (!node) return;
  var held = key === 'lg' ? (reply.lines || []).length : (reply.entries || []).length,
    total = Number(reply.total || held);
  if (!reply.next && held >= total) {
    node.innerHTML = '';
    return;
  }
  node.innerHTML =
    '<div class="cbl-end" data-testid="' + key + '-more"><button type="button" data-cbsid="CMP037-B05"' + bkMountAttribute('CMP037') + ' data-bk-more="' + key + '"' + (reply.next ? '' : ' disabled') + '>↓ ' +
    esc(tx(word)) + ' ' + Math.min(BK_PAGE, total - held) + '</button> <span data-testid="' + key + '-held">' + held + ' ' + esc(tx('of')) + ' ' + total + ' · ' + esc([].concat(order).map((word) => tx(word)).join(' · ')) + '</span></div>'; /* sum-ok: how many rows the next page button adds, a count */
  var button = node.querySelector('[data-bk-more]');
  if (button) button.onclick = onMore;
}

/**
 * ══ THE LEDGERS ARE A FOLDER TREE AND THE TASK TABLE ═══════════════════════════════════════════════════════════════
 * Athi, 2026-10-02 (live): *"i couldn't see the folder for each of the ledger, how do i open the folders, no folder symbol or
 * something to see it as a folder, or a tree structure"*. So: on the left the tree Folders already draws (cap-folders.js
 * `_folderNode` / `_folderPanes` — the same node, the same two panes) — four bands (People · Things you hold · Income and
 * expenses · Your capital) as top folders, their groups (Cash & bank, Duties & taxes …), each ledger a leaf with its balance;
 * Customers (Sundry Debtors) and Suppliers (Sundry Creditors) are FOLDERS whose leaves are the PARTIES — "P0007 · Chola Auto
 * Care", ordered by party no, one balance each from the one /dues read. On the right, the chosen ledger's entries in the
 * Task table (list-ctl.js tbl*): one row an entry, its journal's Dr/Cr lines the next level, a bill number opens the sheet.
 * The classification is by CODE and decided HERE once (accounts.html no longer keeps a second copy); every figure is the server's.
 */
var BK_LT_BANDS = [
  { id: 'people', title: 'People', blurb: 'personal — customers and suppliers' },
  { id: 'things', title: 'Things you hold', blurb: 'real — cash, bank, stock, and what you owe on them' },
  { id: 'income', title: 'Income and expenses', blurb: 'nominal' },
  { id: 'capital', title: 'Your capital', blurb: 'what the owner has put in' }
];
/** the Cash & bank ledgers: the codes the tree groups together and the ledger writes as Spent / Received */
var BK_CASHBANK = /^1[45]\d\d/;
/* [band, group, the codes it takes] — a code none of them claims lands in "Other" of its band, never nowhere */
var BK_LT_GROUPS = [
  ['things', 'Cash & bank', BK_CASHBANK],
  ['things', 'Stock & advances', /^(12|17|24)\d\d/],
  ['things', 'Duties & taxes', /^22[01]\d/],
  ['things', 'Taxes & suspense', /^(222|29)\d/],
  ['capital', "Owner's equity", /^3\d\d\d/],
  ['income', 'Income', /^4\d\d\d/],
  ['income', 'Direct costs', /^5\d\d\d/],
  ['income', 'Operating expenses', /^6[01]\d\d/],
  ['income', 'Adjustments', /^6[89]\d\d/]
];
/** the two control accounts open into one ledger per party: which side of /dues each takes, and its words */
var BK_CTRL = { '1300': { side: 'rcv', by: 'By customer', all: 'All customers' }, '2100': { side: 'pay', by: 'By supplier', all: 'All suppliers' } };
BK.lt = { open: {}, sel: null, model: null, bal: null, r: null, day: null, tq: '', w: 320, folded: null, api: null, prefs: false, noParty: false };
function bkLtBand(code) {
  var c = String(code == null ? '' : code);
  if (/^(1300|2100)/.test(c)) return 'people';
  if (/^3/.test(c)) return 'capital';
  if (/^[456]/.test(c)) return 'income';
  return 'things';
}
/** the pack's own groups a liability sits in — never under what the shop holds (F-15) */
var BK_LT_OWE = { current_liabilities: 1, trade_creditors: 1, sundry_creditors: 1, loans: 1, secured_loans: 1, unsecured_loans: 1, bank_od: 1, bank_overdraft: 1 };
/** the pack's own row for a ledger: its role decides first (a later version's row may stand at another number beside the shop's own ledger); F-66: a retired code (wages 5100 → 6015) still resolves by number */
function bkLtPackRow(pack, code, role) {
  var find = function (test) { return [pack.ledgers, pack.expense_classes, pack.income_classes, pack.retired].reduce(function (found, list) { return found || (list || []).filter(test)[0]; }, null); };
  return (role && find(function (x) { return x.role === role; })) || find(function (x) { return String(x.code) === String(code) && !x.since_version; });
}
/**
 * F-15: ONE grouping source with the statements. A ledger the pack files on a P&L line (pack `line`, e.g. Wages → "Employee benefits expense") is grouped under THAT line's
 * label, the same words the P&L prints; a liability the pack files under its liabilities groups sits in "What you owe". null = the code ranges above decide.
 */
function bkLtPackGroup(code, role) {
  var pack = shopReg();
  if (!pack) return null;
  var rec = bkLtPackRow(pack, code, role);
  if (!rec) return null;
  var line = rec.line && pack.presentation && pack.presentation.lines && pack.presentation.lines[rec.line];
  if (line && line.st === 'pl') return line.label;
  return BK_LT_OWE[rec.group] ? 'What you owe' : null;
}
/** where a group title sorts: the code ranges' order, then the pack's own groups, "Other" last */
function bkLtRank(order, title) {
  return title === 'Other' ? 100 : order.indexOf(title) < 0 ? 50 : order.indexOf(title);
}
/** ACC-470 (W6-16): a ledger's line in the tree and its title say its number before its whole name (a long name wraps in the tree, it is never cut: the short form is not used) */
function bkLtNumbered(code, item) {
  return code + ' ' + String(item.name || item.short_name || item.short || '');
}
/** put one account in its band: a control account on the band's control list, any other in its group (made when it is new) */
function bkLtPlace(bands, item) {
  var code = String(item.code),
    bandId = bkLtBand(code),
    band = bands.filter((entry) => entry.id === bandId)[0];
  if (BK_CTRL[code]) {
    band.ctrl.push({ code: code, name: String(item.name || ''), short: bkLtNumbered(code, item) });
    return;
  }
  var groups = BK_LT_GROUPS.filter((x) => x[2].test(code))[0],
    title = bkLtPackGroup(code, item.role) || (groups ? groups[1] : 'Other');
  var groupRows = band.groups.filter((x) => x.title === title)[0];
  if (!groupRows) {
    groupRows = { title: title, accts: [] };
    band.groups.push(groupRows);
  }
  groupRows.accts.push({ code: code, name: String(item.name || ''), short: bkLtNumbered(code, item), role: item.role || null });
}
/** a band's groups in the chart's order, each group's ledgers and the control accounts by code */
function bkLtSortBand(item, order) {
  item.groups.sort((x, y) => bkLtRank(order, x.title) - bkLtRank(order, y.title));
  item.groups.forEach((entry) => entry.accts.sort((x, y) => String(x.code).localeCompare(String(y.code), 'en', { numeric: true })));
  item.ctrl.sort((x, y) => String(x.code).localeCompare(String(y.code)));
}
/** the accounts become bands → groups → ledgers. The per-party sub-accounts (1300-P…, 2100-P…) are NOT leaves: a party is read from /dues */
function bkLtModel(accounts) {
  var bands = BK_LT_BANDS.map((item) => ({ id: item.id, title: item.title, blurb: item.blurb, groups: [], ctrl: [] }));
  var order = BK_LT_GROUPS.map((item) => item[1]);
  (accounts || []).filter((item) => !item.is_group && !/^(1300|2100)-/.test(String(item.code))).forEach((item) => bkLtPlace(bands, item));
  bands.forEach((item) => bkLtSortBand(item, order));
  return bands;
}
/** the next page's lines join the ones held (each numbered after them), the cursor and page are the newest reply's */
function bkLgJoinPage(held, reply) {
  var from = (held.lines || []).length;
  (reply.lines || []).forEach(function (item, index) {
    item._ix = from + index;
  });
  held.lines = (held.lines || []).concat(reply.lines || []);
  held.next = reply.next;
  held.page = reply.page;
}
/** one following page of a ledger, from the cursor */
function bkLgPage(chosen, after) {
  return api('booksLedger', { params: { account: chosen.code }, query: Object.assign({ limit: BK_PAGE, after: after }, bkRange('lg')) });
}
/* leave the open ledger and go back to the tree */
function bkLtBack() {
  var selection = BK.lt.sel;
  if (selection) BK.lt.last = { code: selection.code, party: selection.party || null };
  if (typeof BK.onLedger === 'function') BK.onLedger(null);
  if (BK.lt.api) {
    BK.lt.api.destroy();
    BK.lt.api = null;
  }
  BK.lt.sel = null;
  var el = document.getElementById('bk_lt');
  if (el) el.classList.remove('has-sel', 'folded');
  var node = document.getElementById('lt_pane');
  if (node) node.innerHTML = bkLtPaneHTML();
  bkLtTreePaint(selection ? (selection.party ? 'P:' + selection.party : 'L:' + selection.code) : null);
}
/* open a ledger or a party in the right pane and load its lines */
function bkLtOpen(selection) {
  if (typeof BK.onLedger === 'function')
    BK.onLedger(selection); /* a host page takes its own header away (accounts.html) BEFORE the title row takes the shop · Home · avatar */
  if (BK.lt.api) {
    BK.lt.api.destroy();
    BK.lt.api = null;
  }
  BK.lt.over = false;
  BK.lt.sel = selection;
  BK.lt.r = null;
  BK.lt.err = null;
  BK.lt.day = null;
  BK.lt.dayP = null;
  BK.lt.noParty = false;
  BK.lt.last = { code: selection.code, party: selection.party || null };
  ['ledger-control', 'ledger-plain', 'ledger-party'].forEach(function (item) {
    CBList.reset(item);
  }); /* an open row, a search and a filter belong to the ledger they were made in */
  var el = document.getElementById('bk_lt');
  if (el) {
    el.classList.add('has-sel');
    el.classList.toggle('folded', bkLtFolded());
  } /* the tree folds away once a ledger is open on a narrow laptop (the person's own choice wins); with none open it is always shown */
  bkLtPrefsSave();
  var node = document.getElementById('lt_pane');
  if (node) node.innerHTML = bkLtPaneHTML();
  bkLtTreePaint();
  var out = document.getElementById('lg_out');
  if (out) BK.lt.api = bkLgMount(out);
  if (typeof bkLgChartMount === 'function') bkLgChartMount();
  bkKuralFor();
  bkLtLoad();
}
/* find a ledger by its account code in the tree model and open it */
function bkLtAcct(code) {
  var foundRow = null;
  (BK.lt.model || []).forEach(function (item) {
    var accounts = item.ctrl.slice();
    item.groups.forEach(function (entry) { accounts = accounts.concat(entry.accts); });
    accounts.forEach(function (entry) {
      if (entry.code === code) foundRow = entry;
    });
  });
  return foundRow;
}
function bkLtPick(code) {
  BK.lgAcc = code;
  bkLtOpen({ code: code });
}
function bkLtPickParty(id, ctrl) {
  BK.lgAcc = ctrl;
  delete BK.stmt[id];
  delete BK.owed[id];
  BK.lt.open['L:' + ctrl] = true;
  bkLtOpen({ code: ctrl, party: id });
}
/** which kural the open ledger carries (docs/design/ledgers-page README "Which kural"): the API sends no `ledger.kural` yet, so the page names the route of kurals.json; People and a first page read the page's own */
function bkKuralFor() {
  if (typeof CBKural === 'undefined') return;
  var selection = BK.lt.sel,
    code = selection ? String(selection.code) : '',
    route = 'accounts';
  if (/^1[45]/.test(code)) route = 'daybook'; /* Cash & bank → 520 · check every day */
  else if (/^22[01]/.test(code)) route = 'gst'; /* GST, TDS → 733 */
  else if (/^29/.test(code)) route = 'suspense'; /* Suspense → 436 */
  else if (/^[456]/.test(code)) route = 'reports'; /* Income and expenses → 754 */
  else if (/^3/.test(code)) route = 'period-close'; /* Your capital → 385 */
  CBKural.set(route);
}
/** read the chosen ledger: a party's statement, or a page of the account's ledger (a control account also asks the server's parties check and reads the dues) */
async function bkLtRead(selection) {
  var answer,
    ctrl = BK_CTRL[selection.code];
  if (selection.party) {
    answer = await api('booksStatement', { params: { id: selection.party } });
    BK.stmt[selection.party] = answer;
  } else {
    var reads = await Promise.all([api('booksLedger', { params: { account: selection.code }, query: Object.assign({ limit: BK_PAGE }, bkRange('lg'), ctrl ? { parties_check: 1 } : {}) }), ctrl ? booksDuesLoad(true) : null]); /* MSC-002: a control account asks the server's own parties check (GET /ledger/:account?parties_check=1) */ /* 5-YEAR GROWTH: a page of the period, oldest first (its running balance runs from the opening); "Next" reads the following page */
    answer = reads[0];
    if (ctrl) bkLtTreePaint();
    /* an order kept from before that needs every line: the rest is read here, so the first paint is already true */
    if (answer.next && CBLedgerOrder.needsAll(BK.lt.api && BK.lt.api.state().sort)) {
      answer.rest = (await CBLedgerOrder.readRest({ held: answer, page: (after) => bkLgPage(selection, after), alive: () => BK.lt.sel === selection, told: () => {} })) || [];
      answer.rest.forEach((reply) => bkLgJoinPage(answer, reply));
    }
  }
  return answer;
}
/** the ledger's answer arrived and is still the one asked for: keep it, number its lines, and paint the list and its pager */
function bkLtLanded(answer, selection) {
  BK.lt.r = answer;
  BK.lt.err = null;
  BK.lt.day = null;
  BK.lt.dayP = null;
  BK.lgR = answer;
  (answer.lines || []).forEach(function (item, index) {
    item._ix = index;
  }); /* a line's place in the statement is its row id */
  if (!selection.party) bkMarksIngest(answer, answer.lines); /* ACC-358: the same chip on each ledger line (read + reply; the owner never sets) */
  (answer.rest || []).forEach((reply) => bkMarksIngest(reply, reply.lines));
  if (BK.lt.api) BK.lt.api.refresh({ filters: bkLgFilters() });
  bkLgOpenWanted(answer.lines || []);
  bkLgFoot(answer); if (typeof bkSuspenseAged === 'function') bkSuspenseAged(answer, selection).catch(function (failure) { if (typeof cbQuiet === 'function') cbQuiet('suspense: the aged list could not be read, the ledger shows without it', failure); }); /* the Suspense ledger shows its aged list (books-suspense-list.js) */
}
/* fetch the open ledger's lines from the server and paint them */
async function bkLtLoad() {
  var selection = BK.lt.sel;
  if (!selection) return;
  try {
    var answer = await bkLtRead(selection);
    if (BK.lt.sel !== selection) return;
    bkLtLanded(answer, selection);
  } catch (e) {
    if (BK.lt.sel !== selection) return;
    BK.lt.err = e;
    cbRefusalSaid(e, bkWhy(e, tx('Nothing was lost. Try again in a moment.'))); /* the list's error line (the Ledgers list error state) says exactly these words: the api's code rides on it */
    if (BK.lt.api) BK.lt.api.refresh();
  }
}
/** ACC-497: the entry a P&L / balance sheet / trial balance drill line named is opened in the ledger it landed on; said once, kept no longer (bkLgOpenEntry, cap-books-taccount.js) */
function bkLgOpenWanted(lines) {
  var want = BK.lt.wantEntry;
  BK.lt.wantEntry = null;
  if (want && BK.lt.api && typeof bkLgOpenEntry === 'function') return bkLgOpenEntry(want, lines);
}
/* ── the list: a CBList declaration for the chosen ledger ── */
var BK_NO_PARTY = 'No party';
function bkLgKind() {
  var s = BK.lt.sel || {};
  return s.party ? 'party' : BK_CTRL[s.code] ? 'control' : 'plain';
}
function bkLgDash() {
  return '<span style="color:var(--grey)">—</span>';
}
/** W15-89b · who the money went to / came from and what for, as the api carries them on the line ({ other: { code, name } | { code: null, name: 'Split', count }, party_name }): "Rent · Metro Trade Supplies"; '' when the line carries neither */
function bkLgOtherWords(l) {
  var o = l && l.other,
    what = !o ? '' : o.code == null ? tx('Split') + ' (' + o.count + ')' : o.name || '';
  return [what, l && l.party_name].filter(Boolean).join(' · ');
}
/** W15-89b: on a ledger's own page (not a party's, not a control account's) what the money was for and who got it; nothing elsewhere */
function bkLgPlainOther(line) {
  return bkLgKind() === 'plain' ? bkLgOtherWords(line) : '';
}
/** the words that open the Details cell: the line's other side (the bank's own words under the pointer) when it has one, else the entry's own word */
function bkLgWhatHTML(word, other) {
  return other ? '<span title="' + word + '">' + esc(other) + '</span>' : word;
}
/** the columns the open ledger shows now (the grid's own list), else the ones it opens with */
function bkLgShownCols() {
  var shown = [];
  try {
    shown = (BK.lt.api && BK.lt.api.state().cols) || [];
  } catch (failure) {
    shown = bkQuiet('grid-columns', failure, []);
  }
  return shown.length ? shown : bkLgDefaultCols(bkLgKind());
}
/** the facts of a line whose column is hidden, said under the opened entry: when it was made, when recorded, its entry number, tender, counter and who rang it */
function bkLgFacts(line) {
  var shown = bkLgShownCols(),
    on = function (key) {
      return shown.indexOf(key) >= 0;
    },
    source = line.source || {},
    facts = [];
  if (source.doc_at) facts.push(esc(bkTime(source.doc_at)));
  var recorded = bkRecordedHTML(line, 'stmt-' + line._ix);
  if (recorded) facts.push(recorded);
  var madeBy = bkPostedByText(line);
  if (madeBy) facts.push(esc(madeBy)); /* P-H: who made the line's entry, read from the api's made_by */
  return facts.concat(bkLgHiddenColFacts(line, source, on), bkLgHiddenWhoFacts(line, source, on));
}
/** the facts of the entry number and tender columns, when the table hides them */
function bkLgHiddenColFacts(line, source, on) {
  var facts = [];
  if (!on('entry') && (line.entry_no || line.ref)) facts.push(esc(tx('Entry')) + ' <span class="mono">' + esc(line.entry_no || line.ref) + '</span>');
  if (!on('tender') && source.how) facts.push(esc(tx(source.how)));
  return facts;
}
/** the facts of the counter and who-rang-it columns, when the table hides them */
function bkLgHiddenWhoFacts(line, source, on) {
  var facts = [];
  if (!on('counter') && source.counter) facts.push(esc(counterWord(source.counter)));
  if (!on('person') && source.by) facts.push(bkRungPart(source, line));
  return facts;
}
/** the Details cell: the kind and the bill, ONCE ("Expense C2/26-27/0007 11:44") — the entry number, the tender, the counter and who rang it live in ⚙ and in the opened entry */
function bkLgDetails(line) {
  /* W15-89: no time and no "recorded" note on the line — both live in the opened entry (bkLgNext) */
  var source = line.source || {},
    testId = 'stmt-src-' + line._ix,
    word = bkEntryHeadWord(line),
    text = BK_SRC_WORD[source.kind] ? tx(BK_SRC_WORD[source.kind]) : '',
    other = bkLgPlainOther(line); /* W15-89b: on a ledger's own page the line says what the money was for and who got it; the bank's own words stay under the pointer */
  var said = !other && !!text && String(word).trim().toLowerCase() === text.toLowerCase(),
    out = bkLgWhatHTML(word, other);
  out += bkLgSourceTail(source, said, text, testId);
  return out + (line.ref && !source.ref && !other ? ' <span class="mono">' + esc(line.ref) + '</span>' : '') + bkLineChips(line, 'stmt-' + line._ix);
}
/** the end of the Details cell: a day's bill count, or the bill the line came from (with the kind word unless it was already said) */
function bkLgSourceTail(source, said, text, testId) {
  if (source.kind === 'day') return source.count != null ? ' · ' + esc(txn('{count} bill', '{count} bills', source.count)) : '';
  if (source.ref || source.chit_id) return (said ? ' ' : ' · ' + (text ? esc(text) + ' ' : '')) + bkBillPart(source, testId, true);
  return '';
}
/** a cash or bank ledger (not a party's, not a control account's): it reads Spent / Received, the way a bank register does (W15-88) */
function bkLgIsBank(kind) {
  var s = BK.lt.sel || {};
  return kind === 'plain' && BK_CASHBANK.test(String(s.code || ''));
}
var BK_LG_MONEY_W = 150;
/** a date or an amount stays on one line ("30 Sept", "₹1,200.00 Dr") — a narrow column clips the pane's spare room, never wraps the figure */
function bkNoWrap(html) {
  return '<span style="white-space:nowrap">' + html + '</span>';
}
/** the columns a ledger opens with (the opened entry's facts line reads the same list) */
function bkLgDefaultCols(kind) {
  return kind === 'control' ? ['date', 'party', 'what', 'amount', 'entry'] : bkLgIsBank(kind) ? ['date', 'what', 'spent', 'received', 'bal', 'entry'] : ['date', 'what', 'amount', 'bal', 'entry']; /* R8-10: a line is vouched by its entry number, so the column is OPEN by default (prio 2 only decides what a narrow screen drops) */
}
/** the money columns, in the order a ledger reads: Spent · Received (a cash or bank ledger) or Amount Dr/Cr (every other), then the running Balance — all one-line */
function bkLgMoneyCols(currency, ctrl, bank) {
  var dash = bkLgDash(),
    money = function (v, ix, word) {
      if (v === null) return esc(tx('hidden'));
      return v ? bkNoWrap('<b data-testid="stmt-amt-' + ix + '">' + esc(bkMoney(v, currency) + (word ? ' ' + tx(word) : '')) + '</b>') : dash;
    },
    base = { num: true, w: BK_LG_MONEY_W, html: true };
  var out = bank
    ? [
        Object.assign({ key: 'spent', label: tx('Spent'), prio: 3, sort: 'spent', cell: function (l) { return money(l.cr_minor, l._ix); } }, base),
        Object.assign({ key: 'received', label: tx('Received'), prio: 3, sort: 'received', cell: function (l) { return money(l.dr_minor, l._ix); } }, base)
      ]
    : [
        Object.assign(
          {
            key: 'amount',
            label: tx('Amount'),
            prio: 3,
            sort: 'amount',
            cell: function (l) { return l.dr_minor ? money(l.dr_minor, l._ix, 'Dr') : money(l.cr_minor, l._ix, 'Cr'); }
          },
          base
        )
      ];
  out.push({
    key: 'bal',
    label: tx('Balance'),
    prio: ctrl ? 9 : 4,
    sort: 'bal',
    num: true,
    w: 160,
    html: true,
    cell: function (l) {
      if (window.CBLedgerRow && window.CBLedgerRow.otherOrder(BK.lt.api)) return ''; /* a running balance says nothing in another order than the date */
      return bkNoWrap(esc(bkDrCr(l.running_minor, currency)));
    }
  });
  return out;
}
/** the ledger's Rung-by cell: who rang the line up, marked "(owner)" when it is the shop's own name, else a dash */
function bkLgPersonCell(source, dash) {
  return source.by ? esc(source.by) + (bkIsShopName(source.by) ? ' <span style="color:var(--grey)">' + esc(tx('(owner)')) + '</span>' : '') : dash;
}
/* the column list of the open ledger's grid (control account or one party) */
function bkLgCols(currency, kind) {
  var dash = bkLgDash(),
    ctrl = kind === 'control';
  /* ONE flexible column (the designer's): Details takes what the others leave, so the default columns fill the pane and never spill sideways — a bill number is not broken across two lines. A width the person dragged wins (CBList remembers it). */
  var box = document.getElementById('lg_out'),
    avail = box ? box.clientWidth : 0,
    bank = bkLgIsBank(kind),
    moneyW = bank ? 2 * BK_LG_MONEY_W : BK_LG_MONEY_W,
    whatW = Math.max(240, Math.min(560, avail - (112 + moneyW + 160 + 200 + (ctrl ? 250 : 0)) - 12)); /* 200: the Entry no. column (R8-10; W-84: wide enough that an NZ number stays on one line) */
  var cols = bkLgLeadCols(ctrl);
  var detailsTid = (l) => 'stmt-what-' + l._ix;
  var entryCell = (l) => (l.entry_no || l.ref ? '<span class="mono" style="white-space:nowrap">' + esc(l.entry_no || l.ref) + '</span>' : dash);
  var tenderCell = (l) => bkHowPart(l.source, 'stmt-how-' + l._ix, currency) || dash;
  var counterCell = (line) => ((line.source || {}).counter ? esc(counterWord(line.source.counter)) : dash);
  var personCell = (line) => bkLgPersonCell(line.source || {}, dash);
  cols.push(
    { key: 'what', label: tx('Details'), prio: ctrl ? 3 : 2, sort: 'what', w: whatW, html: true, tid: detailsTid, cell: bkLgDetails },
    ...bkLgMoneyCols(currency, ctrl, bank),
    /* R8-10: Entry no. goes with Details (the narrowest screen drops the others first), never the 5th column to go: a line is vouched by its entry number */
    { key: 'entry', label: tx('Entry no.'), prio: 2, sort: 'entry', w: 200, html: true, cell: entryCell },
    { key: 'tender', label: tx('Tender'), prio: 6, w: 120, html: true, cell: tenderCell },
    { key: 'counter', label: tx('Counter'), prio: 7, w: 120, html: true, cell: counterCell },
    { key: 'person', label: tx('Rung by'), prio: 8, w: 130, html: true, cell: personCell }
  );
  return cols;
}
/** the period moved (a preset, a custom range, a step): the open ledger reads its page again and the tree's figures follow the same dates */
function bkLgPeriodChanged() {
  BK.lt.r = null;
  BK.lt.noParty = false;
  if (BK.lt.api) BK.lt.api.refresh();
  bkLtLoad();
  if (typeof bkTApply === 'function') bkTApply(); /* the T is read for the same period */
  bkLtBalReload();
}
/** ‹ Earlier · Later › for the Ledgers' period: the Day book's own step (bkDbStep: a day, a month, a financial year, or the same span), never past today */
function bkLgStepHTML() {
  var period = BK.lgp || (BK.lgp = bkDbPeriod('fy')),
    now = { preset: period.preset, from: bkRange('lg').from, to: bkRange('lg').to },
    stepButton = function (dir, word, mark) {
      var to = bkDbStep(now, dir);
      return (
        '<button data-cbsid="TSK006-B1' + (dir < 0 ? '4' : '5') + '"' + bkMountAttribute('TSK006') + ' type="button" class="cbl-tbtn cbl-ico" data-lt="step' + (dir < 0 ? 'back' : 'next') + '" data-testid="lg-step-' + (dir < 0 ? 'back' : 'next') + '" aria-label="' + esc(tx(word)) + '" title="' + esc(tx(word)) + '"' + (to ? '' : ' disabled') + '>' + mark + '</button>'
      );
    };
  return stepButton(-1, 'Earlier', '‹') + stepButton(1, 'Later', '›');
}
function bkLgStep(dir) {
  var q = bkRange('lg'),
    to = bkDbStep({ preset: (BK.lgp || {}).preset || 'fy', from: q.from, to: q.to }, dir);
  if (!to) return;
  BK.lgp = to;
  bkLgPeriodChanged();
}
/** a ledger's head is the CBList title row: the ledger's name, the period chip (the Day book's presets), ONE figures line, the notice when something needs a hand */
function bkLgPeriodHead() {
  var period = BK.lgp || (BK.lgp = bkDbPeriod('fy')),
    periodRange = bkRange('lg');
  var pane = document.getElementById('lt_pane'),
    word = { today: 'Today', month: 'This month', fy: 'This FY' }[period.preset];
  /* the chip says the preset's name ("This FY") where the pane is too narrow for the dates — they are the chip's popover and the figures' own period */
  return {
    label: word && pane && pane.clientWidth < 1100 ? tx(word) : bkDbPeriodLabel(periodRange, period.preset),
    value: period.preset,
    custom: { from: periodRange.from, to: periodRange.to },
    presets: [
      ['today', tx('Today')],
      ['month', tx('This month')],
      ['fy', period.past ? tx('Last year with entries') : bkFyWord('This FY')],
      ['custom', tx('Custom')]
    ],
    onPick: function (v, range) {
      if (v === 'custom' && !range) return;
      BK.lgp = bkDbPeriod(v, range);
      bkLgPeriodChanged();
    }
  };
}
/** one sort for a list: by the value `valueOf` gives (a number when `numeric`, else words with numbers in them in their order) */
function bkSortBy(valueOf, numeric) {
  return function (first, second) {
    var left = valueOf(first),
      right = valueOf(second);
    return numeric ? left - right : String(left).localeCompare(String(right), undefined, { numeric: true });
  };
}
/** the text one ledger line is found by: date · what · party · bill · tender · counter · who rang it · the amount as the shop writes it */
function bkLgSearchText(line, currency) {
  var source = line.source || {};
  return [
    line.date,
    line.what,
    line.narration,
    line.ref,
    line.entry_no,
    line.party_name,
    bkPartyLabel(line.party_id, line.party_name),
    source.ref,
    source.how,
    source.counter,
    source.by,
    bkPlainMinor(line.dr_minor || line.cr_minor || 0, currency)
  ].join(' ');
}
/** the ledger's sorts, OLDEST first by default: a ledger reads down with its running balance, and the Date header's ▲ (aria-sort ascending) is then true; ▼ reverses it (W15-87) */
function bkLgSorts(currencyOf) {
  var by = bkSortBy;
  return [
    { key: 'date', label: tx('Oldest first'), cmp: (a, b) => String(a.date).localeCompare(String(b.date)) || a._ix - b._ix },
    { key: 'what', label: tx('Details'), cmp: by((l) => l.what || l.narration || '') },
    { key: 'party', label: tx('Party'), cmp: by((l) => bkPartyLabel(l.party_id, l.party_name)) },
    { key: 'entry', label: tx('Entry no.'), cmp: by((l) => l.entry_no || l.ref || '') },
    { key: 'bal', label: tx('Balance'), cmp: by((l) => CBLedgerOrder.ownSide(l.running_minor, BK.lt.r && BK.lt.r.account && BK.lt.r.account.nature), true) },
    { key: 'amount', label: tx('Amount'), cmp: by((l) => CBLedgerOrder.size(CBUiMoney.wholeOp('diffWhole', l.dr_minor || 0, l.cr_minor || 0, currencyOf())), true) },
    { key: 'spent', label: tx('Spent'), cmp: by((l) => Number(l.cr_minor || 0), true) },
    { key: 'received', label: tx('Received'), cmp: by((l) => Number(l.dr_minor || 0), true) }
  ];
}
/** Reverse this entry (insert-only: cap-entry.js asks first). The line names its entry only through the journal, so the journal is read first and a line that cannot be reversed (already reversed, or itself a reversal) says so. M29: a line that names its entry (a party statement) reverses FROM THE ROW — no Day book read, and the row repaints itself (bkReverseLine) */
function bkLgActions() {
  if (typeof enReverse !== 'function') return undefined;
  return [
    {
      id: 'reverse',
      icon: '↩',
      label: 'Reverse this entry',
      tid: 'lg-reverse',
      why: bkSeatWhy,
      when: function (l) {
        return l.entry_id ? bkCanReverse(l) : !!(l.entry_no || l.ref || l.source_chit_id || (l.source && l.source.chit_id));
      },
      /* press: reverse the entry itself, or find its journal entry first and reverse that */
      run: function (line) {
        if (line.entry_id) return bkReverseLine(line, BK.lt.sel && BK.lt.sel.party);
        bkLgJournal(line).then(function () {
          var e = bkLgEntry(line);
          if (!e || !e.entry_id || e.reversed_by || e.reverses_entry_id || e.event_type === 'reversal') {
            if (typeof toast === 'function') toast(tx('This entry cannot be reversed here.'));
            return;
          }
          enReverse(e.entry_id, e.entry_no);
        });
      }
    }
  ];
}
/** the control account's parties check as the server answered it: { agree: true }, { agree, amount, n } when the parties do not add up, or null (not a control account, or the server sent none) */
function bkLgPartiesCheck(ledgerReply, selection) {
  if (selection.party || !BK_CTRL[selection.code]) return null;
  var partiesCheck = ledgerReply.parties_check,
    none = (ledgerReply.lines || []).filter(function (item) {
      return !item.party_id && !item.party_name;
    }).length;
  if (!partiesCheck || typeof partiesCheck.agree !== 'boolean') return null;
  return partiesCheck.agree ? { agree: true } : { agree: false, amount: Number(partiesCheck.amount_minor || 0), n: partiesCheck.entries != null ? Number(partiesCheck.entries) : none };
}
/**
 * ⭐ THE ONE FIGURES LINE (2026-10-03: the closing was shown three times with changing signs): "Opening ₹x Cr · Closing ₹y Cr", or "Balance ₹x Cr" once when they are the same,
 * and for a control account "✓ parties agree". Every figure is the server's. The parties check is the API's `parties_check` (asked with ?parties_check=1); when the server sends none the page says nothing
 * about the parties: it never compares the two itself (MSC-002).
 */
function bkLgFigs(ledgerReply, currency, selection) {
  var opening = ledgerReply.opening_minor === null ? null : Number(ledgerReply.opening_minor || 0),
    closing = ledgerReply.closing_minor === null ? null : Number(ledgerReply.closing_minor || 0),
    same = opening === closing,
    parts = same ? [tx('Balance') + ' ' + bkDrCr(closing, currency)] : [tx('Opening') + ' ' + bkDrCr(opening, currency), tx('Closing') + ' ' + bkDrCr(closing, currency)],
    check = bkLgPartiesCheck(ledgerReply, selection);
  return { text: parts.join(' · ') + (check && check.agree ? ' · ' + tx('✓ parties agree') : ''), same: same, check: check };
}
/** the notice under the ledger head when its parties do not add up to the ledger: the amount with no party (or, switched on, the count shown), whose click shows only those entries */
function bkLgDiffNotice(figures, currency) {
  return {
    cls: 'warn',
    tid: 'lg-parties-diff',
    text: BK.lt.noParty
      ? txf(figures.check.n === 1 ? 'Showing the {n} entry with no party · Show all' : 'Showing the {n} entries with no party · Show all', { n: figures.check.n })
      : bkDrCr(figures.check.amount, currency) + ' ' + tx('with no party'),
    onOpen: function () {
      BK.lt.noParty = !BK.lt.noParty;
      if (BK.lt.api) BK.lt.api.refresh();
      if (BK.lt.noParty && typeof toast === 'function')
        toast(
          txf(figures.check.n === 1 ? 'Showing the {n} entry with no party. Open it and pick the party.' : 'Showing the {n} entries with no party.', {
            n: figures.check.n
          })
        );
    }
  };
}
/** the grid's top-bar slot: back, fold and download buttons (the party's statement and Pay / Receive when the ledger is one party's) */
function bkLgHeadSlot(el, ownsParty) {
  var slotHtml = '';
  if (typeof CBBack !== 'undefined') CBBack.place(el.closest('.cbl-title') || el.parentNode); /* the one way back, the heading's first line: from a return's box it goes to the return (ACC-357) */
  else if (bkLtNarrow())
    slotHtml += '<button data-cbsid="CMP006-B01"' + bkMountAttribute('CMP006') + ' type="button" class="cbl-tbtn cbl-ico" data-lt="back" data-testid="lt-back" aria-label="' + esc(tx('Back to all ledgers')) + '">‹</button>';
  if (!ownsParty) slotHtml += bkLgStepHTML() + (typeof bkLgChartButtonHTML === 'function' ? bkLgChartButtonHTML() : ''); /* ACC-367: the year stepper · ACC-470: the Chart button */
  if (bkLtFolded() && !bkLtNarrow())
    slotHtml +=
      '<button data-cbsid="CMP042-B06"' + bkMountAttribute('CMP042') + ' type="button" class="cbl-tbtn" data-lt="unfold" data-testid="lt-unfold" aria-label="' +
      esc(tx('Show the ledger list')) +
      '">☰ ' +
      esc(tx('Ledgers')) +
      '</button>';
  if (ownsParty) slotHtml += bkLgPartyButtons();
  el.innerHTML = slotHtml;
  if (typeof BK.slotWho === 'function') BK.slotWho(el);
  window.CBLedgerRow?.slot(el); /* switch part 'ledgerrow': the head as one row */
}
/** the one-party ledger's slot buttons: the party picker, Statement, and Pay / Receive */
function bkLgPartyButtons() {
  var slotHtml = '';
  slotHtml += (typeof cbPartyPickHtml === 'function' && !(typeof bkPickParty === 'function' && bkPickParty()) ? cbPartyPickHtml(BK.lt.sel.party, BK.lt.sel.code) : '') + '<span style="display:inline-flex;gap:6px;flex-wrap:nowrap">'; /* ACC-473: ‹ [customer ▾] › */
  slotHtml += '<button data-cbsid="CMP042-B05"' + bkMountAttribute('CMP042') + ' type="button" class="cbl-tbtn" data-lt="statement" data-testid="lg-statement">' + esc(tx('Statement')) + '</button>';
  slotHtml +=
    '<button data-cbsid="CMP042-B01"' + bkMountAttribute('CMP042') + ' type="button" class="cbl-tbtn" data-lt="pay" data-testid="lg-pay">' +
    esc(tx(bkPartyKind(BK.lt.sel.party, BK.lt.sel.code) === 'supplier' ? 'Pay' : 'Receive')) +
    '</button>';
  slotHtml += '</span>';
  return slotHtml;
}
/** the open ledger's head: the sum chip, the carried chip, "Agreed up to", and the difference notice when the figures do not agree */
function bkLgHeadFill(head, { ledgerReply, selection, ownsParty, currency }) {
  var figures = bkLgFigs(ledgerReply, currency, selection);
  head.chips.push({ tid: 'lg-sum', text: figures.text });
  if (ledgerReply.carried) head.chips.push({ tid: 'lg-carried', text: bkCarriedWords(ledgerReply.carried, currency) }); /* YE-F-04 */
  var agreedUpTo = ownsParty ? bkAgreedTo(ledgerReply) || bkAgreedTo(BK.dues && BK.dues[selection.party]) : '';
  if (agreedUpTo) head.chips.push({ tid: 'lg-agreed', text: tx('✓ Agreed up to') + ' ' + bkDate(agreedUpTo) });
  if (figures.check && !figures.check.agree) {
    head.notices.push(bkLgDiffNotice(figures, currency));
  }
}
/* the head line above the grid: the ledger name, its balance and whether the parties agree */
function bkLgHead() {
  var selection = BK.lt.sel;
  if (!selection) return null;
  var ledgerReply = BK.lt.r,
    ownsParty = !!selection.party,
    currency = (ledgerReply && ledgerReply.currency) || BK.duesCur,
    head = { title: bkLtTitle(), chips: [], notices: [] };
  if (!ownsParty) head.period = window.CBLedgerRow ? window.CBLedgerRow.period(bkLgPeriodHead()) : bkLgPeriodHead();
  if (ledgerReply) bkLgHeadFill(head, { ledgerReply, selection, ownsParty, currency });
  head.slot = (el) => bkLgHeadSlot(el, ownsParty);
  return head;
}
/* the open ledger's lines as CSV text, amounts in whole currency units */
function bkLgCsv(rows, currency) {
  var wholeUnits = function (minor) {
      return bkPlainMinor(minor, currency);
    };
  var cell = bkCsvCell; /* the one CSV cell writer (formula guard, quoting) */
  var out = [['date', 'details', 'party', 'entry_no', 'dr', 'cr', 'balance', 'balance_side']];
  rows.forEach(function (item) {
    out.push(bkLgCsvRow(item, wholeUnits));
  });
  return (
    out
      .map(function (item) {
        return item.map(cell).join(',');
      })
      .join('\r\n') + '\r\n'
  );
}
/** one ledger line as the CSV row (wholeUnits writes an amount in whole currency units): date, details, party, entry, Dr, Cr, balance and its side */
function bkLgCsvRow(item, wholeUnits) {
  var source = item.source || {},
    running = Number(item.running_minor || 0);
  return [
    String(item.date).slice(0, 10),
    bkLgCsvDetails(item, source),
    item.party_name || '',
    item.entry_no || item.ref || '',
    item.dr_minor ? wholeUnits(item.dr_minor) : '',
    item.cr_minor ? wholeUnits(item.cr_minor) : '',
    wholeUnits(Math.abs(running)),
    bkLgCsvSide(running)
  ];
}
/** the details cell of a CSV line: its narration (or what, or the source kind) and the bill's reference */
function bkLgCsvDetails(item, source) {
  return String(item.narration || item.what || source.kind || '') + (source.ref ? ' ' + source.ref : '');
}
/** the side word of a running balance: Dr when above nothing, Cr when below, blank at nothing */
function bkLgCsvSide(running) {
  return running ? (running > 0 ? 'Dr' : 'Cr') : '';
}
/** '' when every line of the period is held, else the sentence that goes in the file and on the screen (REV5 05 M2: the Day book's rule, never silently partial) */
function bkLgPartialNote(r) {
  if (!r || !r.next) return '';
  var held = (r.lines || []).length;
  return txf('NOT COMPLETE: only {held} of {total} lines were loaded, so this list and file leave out the later ones. Narrow the dates to see them all.', { held: held, total: Number(r.total || held) });
}
/* download the shown rows as a CSV file */
function bkLgDownload(rows) {
  var answer = BK.lt.r,
    selection = BK.lt.sel;
  if (!answer || !selection) return;
  var note = bkLgPartialNote(answer);
  if (note && typeof toast === 'function') toast(note);
  var blob = new Blob(['﻿' + bkLgCsv(rows, answer.currency) + (note ? bkCsvCell(note) + '\r\n' : '')], { type: 'text/csv;charset=utf-8' });
  var node = document.createElement('a');
  node.href = URL.createObjectURL(blob);
  node.download = 'ledger-' + (selection.party || selection.code) + '.csv';
  document.body.appendChild(node);
  node.click();
  node.remove();
  setTimeout(function () {
    URL.revokeObjectURL(node.href);
  }, 2000);
}
/** the open ledger's lines, without the unparty'd ones when the "no party" filter is on */
function bkLgRows() {
  var list = (BK.lt.r && BK.lt.r.lines) || [];
  return BK.lt.noParty ? list.filter((item) => !item.party_id && !item.party_name) : list;
}
/** the open ledger's retry: forget the error, refresh the list, read the ledger again */
function bkLgRetry() {
  BK.lt.err = null;
  if (BK.lt.api) BK.lt.api.refresh();
  bkLtLoad();
}
/** the ledger's grouping: Month · Day · None, in the sort's order (oldest first). A group head says only "n shown": the API sends no month / day totals yet, and the page adds up no money (listed in the PR) */
function bkLgGroup() {
  var by = function (l, mode) {
    if (mode === 'none') return null;
    var g = bkDvGroupOf(l.date, mode);
    return [g.label, g.key];
  };
  return { default: 'month', tid: 'lg', options: [['month', 'Month'], ['day', 'Day'], ['none', 'None']], by: by };
}
/* build the grid of the open ledger: columns, sorting, filters, row actions */
function bkLgMount(el) {
  var kind = bkLgKind(),
    duesCurrency = BK.duesCur;
  var currencyNow = () => (BK.lt.r && BK.lt.r.currency) || duesCurrency;
  return CBList.mount(el, {
    key: 'ledger-' + kind, foldHead: true /* the phone's head fold at every width: the title and the tools share a row on a laptop (head within 20% / 30%) */,
    t: tx,
    view: 'grid',
    fill: false /* the pane's own layout (flex) sizes the list — it leaves room for the kural footer, which fit() (window height minus the top) would not */,
    state: () => (BK.lt.err ? 'error' : BK.lt.r ? undefined : 'loading'),
    error: () => ({ title: tx('This ledger could not be read.'), sub: bkWhy(BK.lt.err, tx('Nothing was lost. Try again in a moment.')) }),
    onRetry: bkLgRetry,
    rows: bkLgRows,
    id: (l) => String(l._ix),
    rowTid: (l) => 'stmt-row-' + l._ix,
    columns: () => bkLgCols(currencyNow(), kind),
    defaultCols: bkLgDefaultCols(kind),
    head: bkLgHead,
    search: (l) => bkLgSearchText(l, currencyNow()),
    searchHint: tx('Search bill, party, amount'),
    /* OLDEST first: a ledger reads down with its running balance, and the Date header's ▲ (aria-sort ascending) is then true; ▼ reverses it (W15-87) */
    sorts: bkLgSorts(currencyNow),
    sortWaits: bkLgSortWaits,
    filters: bkLgFilters(),
    group: bkLgGroup(),
    csv: (rows) => bkLgDownload(rows),
    /* its journal is read once, on the first open, and the row shows it when it arrives */
    next: (l) => bkLgJournal(l).then(() => bkLgNext(l, currencyNow())),
    actions: bkLgActions(),
    tids: { expand: 'lg-expand-all', collapse: 'lg-collapse-all', csv: 'lg-csv', count: 'lg-count' },
    empty: { title: tx('No entries in these dates') }
  });
}
/** a ledger line's journal: the day-book entry it belongs to (by its entry number, else its chit and date) — read once, on the first open */
function bkLgEntry(line) {
  var list = (BK.lt.day && BK.lt.day.entries) || [],
    dayText = String(line.date || '').slice(0, 10);
  return list.filter(function (e) {
    return bkLgEntryByNumber(line, e) || bkLgEntryByChitDay(line, e, dayText);
  })[0];
}
/** does the day-book entry carry this line's entry number or entry id */
function bkLgEntryByNumber(line, e) {
  return (line.entry_no && e.entry_no === line.entry_no) || (line.entry_id && e.entry_id === line.entry_id);
}
/** the chit id a line or entry points at: its own source_chit_id, else the one on its source */
function bkChitIdOf(item) {
  return item.source_chit_id || (item.source && item.source.chit_id);
}
/** a line with no entry number or id: the entry from the same chit on the same day */
function bkLgEntryByChitDay(line, e, dayText) {
  return !line.entry_no && !line.entry_id && bkChitIdOf(line) && bkChitIdOf(e) === bkChitIdOf(line) && String(e.posting_date).slice(0, 10) === dayText;
}
/**
 * PERF1: the opened line's OWN entry, read by its id (GET /daybook?entries=<entry_id>, that day) and kept for the next open — it read the whole
 * range's Day book for one line (the cash ledger's year: 24,163 entries, 18 MB at 100k lines). A line with no entry_id (an older api) reads
 * the range as before. A read that fails is said by the row ("not on this page"), and logged.
 */
function bkLgJournal(line) {
  var id = line && line.entry_id,
    dayText = String((line && line.date) || '').slice(0, 10),
    answer = BK.lt.r;
  var have = function () {
    return ((BK.lt.day && BK.lt.day.entries) || []).some(function (e) {
      return e.entry_id === id;
    });
  };
  if (id && dayText) {
    if (have()) return Promise.resolve();
    return api('booksDaybook', { query: { from: dayText, to: dayText, entries: id } }).then(
      function (reply) {
        if (BK.lt.r !== answer) return;
        BK.lt.day = BK.lt.day || { entries: [] };
        (reply.entries || []).forEach(function (e) {
          if (
            !BK.lt.day.entries.some(function (x) {
              return x.entry_id === e.entry_id;
            })
          )
            BK.lt.day.entries.push(e);
        });
      },
      function (e) {
        console.error("Books: a ledger line's journal could not be read —", id, (e && e.message) || e);
      }
    ); /* the row then says "not on this page" (bkLgNext) */
  }
  /* 5-YEAR GROWTH: no second read of the whole span's Day book — a line the server sends with no entry id says "not on this page" (bkLgNext); every line has one */
  return Promise.resolve();
}
/** the opened entry, in place: its journal's Dr / Cr lines (the ledger you are in is bold) and ONE quiet line of the facts no visible column already shows */
function bkLgNext(line, currency) {
  var e = bkLgEntry(line),
    ownsParty = !!(BK.lt.sel && BK.lt.sel.party);
  if (!e)
    return (
      '<div data-testid="stmt-lines-' +
      line._ix +
      '" style="color:var(--grey);font-size:var(--fs-1)">' +
      esc(bkNoJournalWords()) +
      '</div>'
    );
  var facts = bkLgFacts(line);
  return (
    bkDvNext(e, currency, true, ownsParty, BK.lt.sel && BK.lt.sel.code) +
    (facts.length
      ? '<div class="lg-facts" data-testid="lg-facts-' +
        line._ix +
        '">' +
        facts
          .map(function (item) {
            return '<span>' + item + '</span>';
          })
          .join('') +
        '</div>'
      : '')
  );
}
/** Statement, from a party's ledger (designer extra #5): the API has no "send the statement" route yet, so this opens the party's own statement view — CB CRM's party record, whose Ledger section already carries it */
function bkLgStatement() {
  var selection = BK.lt.sel;
  if (!selection || !selection.party) return;
  var partyDues = BK.dues && BK.dues[selection.party],
    key = (partyDues && partyDues.party_no) || selection.party;
  try {
    window.open('/crm.html#/party/' + encodeURIComponent(key), '_blank', 'noopener');
  } catch (failure) {
    bkQuiet('open-party', failure);
  }
}
/** the distinct values the ledger's lines carry for one field (sorted) — the options of a filter */
function bkLgSeen(field) {
  var rows = [];
  ((BK.lt.r && BK.lt.r.lines) || []).forEach((item) => {
    var v = field(item);
    if (v && rows.indexOf(v) < 0) rows.push(v);
  });
  return rows.sort();
}
/** the control ledger's Party filter: each party of the account, then "no party" */
function bkLgPartyFilter() {
  var parties = BK.lt.sel ? bkLtParties(BK.lt.sel.code) : [];
  var names = parties.map((item) => bkPartyLabel(item.party_id, item.name)).concat([BK_NO_PARTY]);
  return {
    key: 'party',
    label: tx('Party'),
    all: tx('Party'),
    match: (l, v) => (v === BK_NO_PARTY ? !l.party_id && !l.party_name : bkPartyLabel(l.party_id, l.party_name) === v),
    options: names.map((item) => ({ v: item, label: item === BK_NO_PARTY ? tx(BK_NO_PARTY) : item }))
  };
}
/** the filters' options are the values the rows really carry — read when the ledger arrives, never a list the page invents */
function bkLgFilters() {
  var list = [];
  var howOf = (l) => (l.source || {}).how;
  var counterOf = (l) => (l.source || {}).counter;
  var byOf = (l) => (l.source || {}).by;
  if (bkLgKind() === 'control') list.push(bkLgPartyFilter());
  list.push(
    { key: 'tender', label: tx('Tender'), all: tx('Tender'), match: (l, v) => howOf(l) === v, options: bkLgSeen(howOf).map((item) => ({ v: item, label: tx(item) })) },
    { key: 'counter', label: tx('Counter'), all: tx('Counter'), match: (l, v) => counterOf(l) === v, options: bkLgSeen(counterOf).map((item) => ({ v: item, label: counterWord(item) })) },
    { key: 'person', label: tx('Rung by'), all: tx('Rung by'), match: (l, v) => byOf(l) === v, options: bkLgSeen(byOf).map((item) => ({ v: item, label: item })) }
  );
  return list;
}
/** the ledger a first visit opens on: the shop's main bank ledger (the chart's role 'bank'), else the first Cash & bank ledger — never an empty "Pick a ledger" card (W15-90) */
function bkLtMainBank() {
  var first = null,
    bank = null;
  (BK.lt.model || []).forEach(function (band) {
    band.groups.forEach(function (g) {
      g.accts.forEach(function (a) {
        if (!first && BK_CASHBANK.test(String(a.code))) first = a;
        if (!bank && a.role === 'bank') bank = a;
      });
    });
  });
  return bank || first;
}
/** the ledger to come back to: the last one when it is still on the chart (and its party still owes), else the main bank, else none */
function bkLtRestoreTarget(last) {
  if (!last || !bkLtAcct(last.code) || (last.party && !(BK.dues && BK.dues[last.party]))) {
    var main = bkLtMainBank();
    return main ? { code: main.code, party: null } : null;
  }
  return last;
}
/** unfold the tree's band, and the group, that holds the ledger being restored */
function bkLtOpenBandOf(last) {
  BK.lt.open['B:' + bkLtBand(last.code)] = true;
  var account = bkLtAcct(last.code),
    band = (BK.lt.model || []).filter(function (item) {
      return item.id === bkLtBand(last.code);
    })[0];
  if (band && !BK_CTRL[last.code])
    band.groups.forEach(function (item, index) {
      if (item.accts.indexOf(account) >= 0) BK.lt.open['G:' + band.id + '/' + index] = true;
    });
}
/** the last ledger this person had open comes back (on a wide page; a phone opens on the tree) — only if it is still on the chart */
function bkLtRestore() {
  var last = BK.lt.last;
  if (BK.lt.sel || bkLtNarrow()) return;
  last = bkLtRestoreTarget(last);
  if (!last) return;
  bkLtOpenBandOf(last);
  if (last.party) {
    BK.lt.open['L:' + last.code] = true;
    bkLtOpen({ code: last.code, party: last.party });
  } else bkLtOpen({ code: last.code });
}
/** the Ledgers tab's frame: the tree (find box, fold button, the Needs-attention strip, the list) · the width handle · the pane */
function bkLtShellHTML() {
  return (
        '<div class="attn-flex">' +
        '<div id="bk_lt" class="lt' +
        (BK.lt.sel ? ' has-sel' : '') +
        '" data-testid="bk-lt" style="--lt-w:' +
        BK.lt.w +
        'px">' +
        '<nav class="lt-tree" aria-label="' +
        esc(tx('All ledgers')) +
        '"><div class="lt-tools" data-testid="lt-search"><div class="lt-search"><span aria-hidden="true">🔍</span><input data-cbsid="CMP040-I01"' + bkMountAttribute('CMP040') + ' id="lt_q" data-testid="lt-find" type="search" autocomplete="off" placeholder="' +
        esc(tx('Find a ledger or party')) +
        '" aria-label="' +
        esc(tx('Find a ledger or party')) +
        '" value="' +
        esc(BK.lt.tq || '') +
        '"></div>' +
        '<button data-cbsid="CMP042-B06"' + bkMountAttribute('CMP042') + ' type="button" class="lt-btn lt-ico" data-lt="fold" data-testid="lt-fold" title="' +
        esc(tx('Hide this list')) +
        '" aria-label="' +
        esc(tx('Hide the ledger list')) +
        '">⟨</button></div>' +
        '<div id="bk_attn_lg" class="lt-attn" data-testid="lt-attn"></div>' + /* the Needs attention strip lives in the ledger list column: a row of its own over the pane cost the head 5% of the window (Ledgers head budget 20% / 30%); a list it opens scrolls in the column */
        '<div id="lt_head" class="lt-head" data-testid="lt-head"></div>' +
        '<div id="lt_tree" class="lt-list" data-testid="lt-tree" role="tree" aria-label="' +
        esc(tx('Ledgers by band')) +
        '"></div></nav>' +
        '<button data-cbsid="CMP042-B23"' + bkMountAttribute('CMP042') + ' type="button" class="lt-rz" id="lt_rz" role="separator" aria-orientation="vertical" aria-valuemin="240" aria-valuemax="520" aria-valuenow="' +
        BK.lt.w +
        '" aria-label="' +
        esc(tx('Resize the ledger list (arrow keys)')) +
        '" title="' +
        esc(tx('Drag to resize')) +
        '"></button>' +
        '<main class="lt-pane" id="lt_pane">' +
        bkLtPaneHTML() +
        '</main></div></div>'
  );
}
/** the Ledgers tree repaints (and the open pane refreshes) when the page crosses the narrow / wide line */
function bkLtWatchWidth(root) {
  if (typeof ResizeObserver === 'undefined') return;
  var wasNarrow = bkLtNarrow();
  try {
    new ResizeObserver(function () {
      if (bkLtNarrow() === wasNarrow) return;
      wasNarrow = !wasNarrow; bkLtTreePaint(); if (BK.lt.api) BK.lt.api.refresh();
    }).observe(root);
  } catch (failure) { bkQuiet('resize-observer', failure); }
}
/* the Ledgers tab: the tree of control accounts and parties and the pane for the open one */
async function bkLedgers(body) {
  try {
    var reads = await Promise.all([
      api('booksAccounts'),
      bkBalances(bkRange('lg')).catch(function (failure) {
        bkFailedRead('balances', failure, tx('Could not read the balances, so the tree shows no figures.'), {}); return null;
      }),
      booksDuesLoad(true)
    ]);
    bkLtPrefsRead();
    BK.lt.model = bkLtModel((reads[0] && reads[0].accounts) || []);
    BK.lt.bal = reads[1];
    BK.lt.api = null;
    body.innerHTML = bkLtShellHTML();
    if (typeof CBAttention !== 'undefined') CBAttention.mount(document.getElementById('bk_attn_lg'), bkRange('lg')); /* W15-102 */
    var root = document.getElementById('bk_lt');
    bkLtBind(root);
    bkLtTreePaint();
    bkLtWatchWidth(root);
    bkLtReopenSelection();
    if (typeof CBKural !== 'undefined' && !BK.lt.sel) CBKural.set('accounts');
  } catch (e) {
    body.innerHTML = bkErr(e);
  }
}
/** the ledger that was open before the tab was left: reopen it (a narrow screen only when it was asked for), else restore the remembered one */
function bkLtReopenSelection() {
  var selection = BK.lt.sel,
    go = !!BK.lt.go;
  BK.lt.sel = null;
  BK.lt.go = false;
  if (selection && (go || !bkLtNarrow())) bkLtOpen(selection.party ? { code: selection.code, party: selection.party } : { code: selection.code });
  else if (!selection) bkLtRestore();
}
/** RANK 9: the owner's bank agreement under the Trial balance: the ONE function (bank-tb-line.js) shared with the firm's books view; the sign-off is read from the api's `bank` block, never chosen or summed here */
function bkTbBankOptions(reply, asOf) {
  var shopCurrency = reply && reply.currency;
  return {
    money: function (minor, c) { return bkMoney(minor, c || shopCurrency); }, day: function (iso) { return typeof shopDay === 'function' ? shopDay(iso) : iso; }, tx: tx, txf: typeof txf === 'function' ? txf : tx,
    codes: { note: 'BKS004-P01', open: 'BKS004-B02', at: 'BKS004-B01', caveat: 'BKS004-P02' }, ids: 'bk_tb_bank_', canSign: !bkReadOnlySeat() && !(typeof bkbActRefusal === 'function' ? bkbActRefusal() : typeof CBBooksActing !== 'undefined' && CBBooksActing.isAdviser() && !CBBooksActing.posts()) /* the Bank page's own right to sign off */, /* SUSPENSE: the api's caveat.brought_forward reads 'brought forward from <month>' */
    onDay: function (day) { BK.tbDay = day; bkTab('tb'); } /* the tab repaints from scratch, so the day rides in BK until bkTB reads it */,
    onOpen: function () {
      var from = (reply && reply.fy_from) || '', query = new URLSearchParams(location.search || '');
      if (from && asOf) { query.set('fy', from.slice(0, 4)); query.set('from', from); query.set('to', asOf); history.replaceState(null, '', location.pathname + '?' + query.toString() + location.hash); } /* the Bank page reads the period from the address */
      if (typeof hashView === 'function') location.hash = 'bank';
      else bkTab('bank');
    }
  };
}
/** one trial-balance row: code · ledger (a link that opens its lines) · Dr · Cr, and with a comparison last year · change · % (a row over the rule is marked) */
/** W-22: the one currency line over a statement ("All amounts in Australian dollars (AUD)"), the Bank band's own words (bank-band.js currencyLine) */
function bkAmountsIn(code) { return code ? (window.CBBankBand ? window.CBBankBand.currencyLine(code) : txf('All amounts in {c}', { c: code })) : ''; } /* plain words, said inside the bars: never a row of its own that pushes the first data row down (W19) */
/** one trial balance line: code, ledger link, Dr, Cr, then the compare cells (Last year / Change / % or the 12 months) the caller drew */
function bkTbRowHTML(row, reply, compare, currency, asOf, monthCells) {
  var changed = compare && window.CBTbChange ? window.CBTbChange.read(row) : row; /* F3: Change and % on the account's own side, the one helper the auditor's books view uses (tb-change.js) */
  return (
    '<tr' + (compare && row.change_over ? ' class="bk-over"' : '') + '><td class="mono">' +
    esc(row.code) +
    '</td><td>' +
    bkDrillLink(row.code, row.name, 'tb', reply.fy_from || bkFyFrom(), asOf, 'tb', tx('Trial balance'), null, true /* W-24: the TB has its own Code column — the name does not repeat it */, row.dr_minor || row.cr_minor) +
    (row.clearing_unmatched ? ' <span class="optchip" data-testid="tb-unmatched-' + esc(row.code) + '">' + esc(tx('not yet matched to sales')) + '</span>' : '') + /* W-23: the api's flag on a clearing ledger in credit, in the engine's words */
    '</td><td class="num" data-l="' + esc(tx('Dr')) + '">' +
    bkStmtAmountText(row.dr_minor, currency) +
    '</td><td class="num" data-l="' + esc(tx('Cr')) + '">' +
    bkStmtAmountText(row.cr_minor, currency) +
    '</td>' +
    (compare ? bkTbCompareCells(row, changed, currency) : '') +
    (monthCells || '') + '</tr>'
  );
}
/** the trial balance's compare cells: last year's net, the change, and its percent */
function bkTbCompareCells(row, changed, currency) {
  return '<td class="num" data-testid="tb-prior">' + (row.prior_net_minor == null ? bkFig(null, currency) : esc(bkDrCr(row.prior_net_minor, currency))) + '</td><td class="num">' + bkChange(changed.change_minor, row.change_over, currency, 'BKS004-P02', changed.side) + '</td><td class="num">' + bkChangePct(changed.change_bp, true, row.prior_net_minor, currency) + '</td>';
}
/** the day before an ISO day (the year end that precedes a year start) */
function bkDayBefore(iso) {
  var day = new Date(iso + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}
/** the Trial balance line's own file (ACC-471), read once on the first Trial balance of a page: every page that shows the books gets it, none needs a tag */
var BK_TBLINE = null;
function bkTbLineLoaded() {
  BK_TBLINE = BK_TBLINE || new Promise(function (done) {
    if (typeof bkTbPicksHTML === 'function') return done();
    document.head.appendChild(Object.assign(document.createElement('script'), { src: '/app/cap-books-tbline.js', onload: done, onerror: bkTbLineMissing(done) })); /* a file that did not come leaves the bar without its line, never a blank page */
  });
  return BK_TBLINE;
}
function bkTbLineMissing(done) { return function () { window.bkStmtFootHTML = function () { return ''; }; done(); }; } /* the file did not come: the statements draw without Print and Export */
/** the bar over the trial balance: the date, Show, and the chip that says whether debits equal credits */
function bkTbBarHTML(asOf, ok, shown, currency) {
  return (
    '<div class="supacts" style="display:flex;gap:6px;align-items:center;margin-bottom:9px">' + (typeof bkTbPicksHTML === 'function' ? bkTbPicksHTML(asOf) : '') +
    '<b class="tb-heading" role="heading" aria-level="2" data-testid="tb-heading" style="margin-inline-start:auto">' + esc(txf('Trial balance as at {d}', { d: bkDate(shown || asOf) })) + '</b>' + (currency ? '<span class="sub" data-testid="amounts-in" style="font-size:var(--fs-1);white-space:nowrap">' + esc(bkAmountsIn(currency)) + '</span>' : '') + '<span class="optchip" data-testid="tb-balanced" style="margin-inline-start:auto;' +
    (ok ? 'color:var(--ok-2);border-color:var(--ok-2)' : 'color:var(--warn-2);border-color:var(--warn-2)') +
    '">' +
    (ok ? tx('✓ balances') : tx('⚠ does not balance')) +
    '</span></div>'
  );
}
/** the Total row of the trial balance: the debit and credit totals (blank cells under a comparison) */
function bkTbTotalRowHTML(reply, currency, comparison, hidden) {
  return (
    '<tr><td></td><td><b>' +
      tx('Total') +
      '</b>' + (hidden ? ' <small>' + esc(txf('{n} lines that did not move are hidden; the totals include them', { n: hidden })) + '</small>' : '') + '</td><td class="num" data-testid="tb-dr"><b>' +
      esc(bkMoney(reply.total_dr_minor, currency)) +
      '</b></td><td class="num" data-testid="tb-cr"><b>' +
      esc(bkMoney(reply.total_cr_minor, currency)) +
      '</b></td>' + bkTbBlankCells(reply, comparison) + '</tr>'
  );
}
/** ONEP-2: the day the trial balance opens at when the address carries one (to=YYYY-MM-DD, the firm's door and the Bank way back): read ONCE per page, a bad or empty value is no pick (today stays). Owner and seat call this same function */
function bkTbSeedDay() {
  return bkCarriedDay('tbSeeded');
}
/** ONEP-2: the ONE reader of the day the firm's door carries (to=YYYY-MM-DD). Read ONCE per page per screen (flag BK[key]); a bad day is no pick (''). Owner and seat call it; it writes nothing */
function bkCarriedDay(key) {
  if (BK[key]) return '';
  BK[key] = true;
  var day = new URLSearchParams(location.search || '').get('to') || '';
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !isNaN(Date.parse(day)) && day <= bkToday() ? day : ''; /* AUDBS: a day that has not happened is no pick (the period end of the year in progress rides the firm's door): the seat opens at the owner's default, today, so both seats ask the same day */
}
/** the day the trial balance is read at: the day pressed, else the one typed, else the address's (once), else today */
function bkTbDay() {
  return BK.tbDay || (document.getElementById('tb_asof') || {}).value || bkTbSeedDay() || bkToday();
}
/** the Trial balance tab: every account's debit and credit as of one date */
async function bkTB(body) {
  var asOf = bkTbDay();
  BK.tbDay = '';
  await bkTbLineLoaded();
  if (typeof CBTbRow !== 'undefined') CBTbRow.prepare(); /* the one-row form opens with no comparison */
  try {
    var reply = BK.tbLast = await api('booksTB', { query: typeof CBTbRow !== 'undefined' ? CBTbRow.query(asOf) : { asOf: asOf, compare: bkTbKind() } }); /* the Export pick reads what is on screen */
    var currency = reply && reply.currency;
    var comparison = bkTbComparison(reply); /* leader-compare #2: the same day last year, the server's read (null in the first year of the books), shown unless the person picks Compare: nothing (ACC-471) */
    var monthly = bkTbMonthly(comparison); var moved = bkTbMoved(reply, comparison); var bankLine = window.CBBankTbLine && reply.bank; /* the 12 months draw their own columns; the line's file was awaited above */
    var rows = moved.rows
      .map(function (row) {
        return bkTbRowHTML(row, reply, monthly ? null : comparison, currency, asOf, monthly ? bkTbMonthCells(row, reply, comparison, currency) : '');
      })
      .join('');
    var ok = !!reply.balanced; /* DUP-A8: the server's own verdict (routes/books.js /trial-balance balanced), never a browser compare of the two totals */
    if (typeof CBTbRow !== 'undefined' && CBTbRow.on()) return CBTbRow.paint(body, { reply: reply, asOf: asOf, currency: currency, comparison: comparison, monthly: monthly, moved: moved, ok: ok });
    body.innerHTML =
      bkStmtCss() + '<style>.bktab .bk-over td{background:var(--amber-t)}</style>' +
      bkTbBarHTML(asOf, ok, bkShownAsAt(reply), currency) +
      (bankLine ? CBBankTbLine.html(reply.bank, bkTbBankOptions(reply, asOf)) : '') +
      bkTable(
        [{ t: tx('Code') }, { t: tx('Ledger') }, { t: tx('Debit'), num: 1 }, { t: tx('Credit'), num: 1 }].concat(bkTbExtraHeads(reply, comparison)),
        rows, bkTbTotalRowHTML(reply, currency, comparison, moved.hidden),
        bkTbTableClass(monthly)
      ) +
      bkTbFoot(reply, comparison, currency); /* the note sits UNDER the list: the first data row stays where it was */
    if (bankLine) CBBankTbLine.wire(body, reply.bank, bkTbBankOptions(reply, asOf));
  } catch (failure) {
    body.innerHTML = bkRefused(failure, 'Trial balance');
  }
}
/**
 * ⭐ EVERY NUMBER OPENS WHAT IT COUNTS (WX-R2R, 2026-10-13): a Trial balance / P&L / Balance sheet line opens ITS ledger — the Ledgers view's own
 * door (BK.lt.sel → bkLedgers → bkLtOpen), never a second ledger screen. The link is the Day book's (an <a> that runs the door). `go` opens it even
 * on a phone, where the Ledgers view otherwise starts on its list.
 */
function bkOpenLedger(code) {
  BK.lt.sel = { code: String(code) };
  BK.lt.go = true;
  BK.lgAcc = String(code);
  if (typeof hashView === 'function') location.hash = 'ledgers';
  else bkTab('ledgers'); /* CB Accounts moves by its menu's hash (show) — the menu and the header follow */
}
/* ═══ THE STATEMENTS BESIDE LAST YEAR (ACC-357 · W15-118 P&L · W15-119 Balance sheet) ═══════════════════════════════════════════════════════════════
   Leaders (docs/walks/LEADERS-REPORTS-2026-11-16.md): MYOB "Compare to" last year with $ and % change and "% Sale analysis"; QuickBooks "previous period / previous year"; Xero compares
   equal-length periods. Taken: a Last-year column with its change and a % of income, ANY range against the same range a year earlier, the Balance sheet's prior month AND prior year in one view,
   a line that opens below. ⭐ THE PAGE ADDS NOTHING: every figure, change and share is the server's (basis points, formatted here only). The period and the dates come from the pack's year. */
var BK_PL = { preset: 'ytd', step: 0, from: '', to: '', compare: 'year', by: '' };
var BK_BS = { kind: 'today', step: 0, asOf: '' };
/** a carried CHANGE between two dates (basis points): "+25.0%"; "—" when there was nothing to compare with. `was` = the base (the limit rule is in ui-money.js) */
function bkChangePct(bp, signed, was, currency) {
  return bkPctCell(bp == null ? '' : CBUiMoney.changePercent(bp, signed, was, currency));
}
function bkSharePct(bp) { /* a SHARE of income: exact however large */
  return bkPctCell(bp == null ? '' : CBUiMoney.sharePercent(bp));
}
function bkPctCell(said) {
  return said ? esc(said) : '<span style="color:var(--grey)">—</span>';
}
function bkSpan(from, to) {
  return bkPeriodHead(from, to); /* FW3-03: the one period heading (day-book-kind.js) */
}
/** the figure cell: right-aligned money, "—" when the server sent none */
function bkFig(minor, c) {
  return minor == null ? '<span style="color:var(--grey)">—</span>' : esc(bkMoney(minor, c));
}
/** YE-F-04: what the retained-earnings opening IS, in words — the server's `carried` (computed roll, no entry); '' when it sent none */
function bkCarriedWords(carried, currency) {
  if (!carried || !carried.computed) return '';
  var words = txf('Opening rolled forward from {year}: its profit and the earlier retained earnings (computed, not an entry)', { year: carried.from_year });
  if (carried.year_closed === false) words += ' · ' + txf('{year} is not closed yet', { year: carried.from_year });
  return words + ' · ' + bkDrCr(-Number(carried.retained_minor || 0), currency);
}
/** a ledger's name as a button that opens its entries BELOW the line (the server's page of ten), "Open all" going on to the Ledgers page and Back returning here; every line of every statement, one pattern */
function bkDrillLink(code, name, tid, from, to, tab, label, members, noCode, minor) {
  if (!code) return esc(name);
  return (
    '<button data-cbsid="CMP010-B01"' + bkMountAttribute('CMP010') + ' type="button" class="bk-dl" aria-expanded="false"' + (minor === null || minor === undefined ? '' : ' data-minor="' + Number(minor) + '"') + (members && members.length > 1 ? ' data-members="' + esc(JSON.stringify(members.map(function (m) { return { code: m.code, name: m.name }; }))) + '"' : '') /* NOPR9 R5#7a: a netted line (GST collected less GST paid) opens EVERY ledger that makes it up */ + ' data-testid="' + esc(tid) + '-open-' + esc(code) + '" onclick="bkDrillToggle(this,\'' +
    escJs(code) + '\',\'' + escJs(from) + '\',\'' + escJs(to) + '\',\'' + escJs(tab) + '\',\'' + escJs(label) + '\')" title="' + esc(tx('Show its entries below')) + '">' + (noCode || (members && members.length > 1) ? '' : '<span class="bk-code">' + esc(code) + ' · </span>') /* FABLE-1130-13: a netted line (2200 less 2210) names no single ledger; its members each carry their own code when it opens */ + esc(name) + ' ▸</button>'
  );
}
/** the ledger's entries for a period, with Back returning to the statement it came from */
function bkOpenLedgerIn(code, from, to, tab, label, entryId, entryNo) {
  BK.lgp = { preset: 'custom', from: from, to: to };
  BK.lt.wantEntry = entryId || entryNo ? { id: String(entryId || ''), no: String(entryNo || '') } : null; /* ACC-497: a drill LINE lands on its own entry opened, not on the ledger's top */
  BK.backTo = { tab: tab, label: label, code: String(code) };
  bkOpenLedger(code);
}
/** the picker row of a statement: preset (from the pack's year) · ‹ › · the range said once · the comparison */
function bkPeriodBar(options) {
  var selectHtml = function (id, opts, cur, on) {
    return (
      '<select data-cbsid="CMP041-S01"' + bkMountAttribute('CMP041') + ' class="inp" id="' + id + '" data-testid="' + id + '" aria-label="' + esc(tx(options.aria)) + '" onchange="' + on + '">' +
      opts.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(cur) ? ' selected' : '') + '>' + esc(tx(x[1])) + '</option>'; }).join('') + '</select>'
    );
  };
  var btn = function (tid, glyph, label, step, off) {
    return '<button data-cbsid="CMP042-B04"' + bkMountAttribute('CMP042') + ' type="button" class="cbl-tbtn" data-testid="' + tid + '" aria-label="' + esc(tx(label)) + '" title="' + esc(tx(off && options.offWhy ? options.offWhy : label)) + '"' + (off ? ' disabled' : '') + ' onclick="' + options.step + '(' + step + ')">' + glyph + '</button>';
  };
  return (
    '<div class="supacts" style="display:flex;gap:6px;align-items:center;margin-bottom:9px;flex-wrap:wrap" data-testid="' + options.tid + '-bar">' +
    selectHtml(options.tid + '_pick', options.opts, options.cur, options.pick + '(this.value)') +
    btn(options.tid + '-prev', '‹', 'Earlier', -1, options.custom || options.noPrev) +
    btn(options.tid + '-next', '›', 'Later', 1, options.custom || !options.canNext) +
    (options.custom ? options.dates : '') +
    (options.extra || '') +
    '<span style="color:var(--grey);font-size:var(--fs-1)" data-testid="' + options.tid + '-range">' + esc(options.range) + '</span></div>'
  );
}
/** the statements' own look: money columns right-aligned and equal, the narrow screen drops the percent columns, never a sideways scroll */
function bkStmtCss() {
  return '<style>.bk-st{width:100%;border-collapse:collapse;font-size:var(--fs-1)}.bk-st td,.bk-st th{padding:3px 6px;vertical-align:baseline}.bk-st th{text-align:left;color:var(--grey);font-weight:600}.bk-st .num{text-align:right;white-space:nowrap}.bk-st .bk-over td{background:var(--amber-t)}.bk-over-dot{color:var(--amber-i)}.bk-over-note{margin:6px 0;color:var(--muted);font-size:var(--fs-1)}.bk-st .bk-sec td{padding-top:12px;font-weight:700}.bk-st .bk-grp td{padding-top:8px;font-weight:600}.bk-st .bk-sub td{border-top:1px solid var(--line);font-weight:600}.bk-st .bk-tot td{border-top:2px solid var(--line);font-weight:700}.bk-st .bk-ind{padding-left:18px}.bk-dl{background:none!important;border:0!important;padding:6px 0!important;min-height:0!important;line-height:1.2!important;font:inherit!important;color:var(--link,#1a5f8a)!important;text-align:left;cursor:pointer;box-shadow:none!important;border-radius:0!important}.bk-dl:hover{text-decoration:underline}.bk-st .bk-note{color:var(--grey);font-size:calc(var(--fs-1) - 1px);margin-inline-start:6px;white-space:nowrap}@media(max-width:620px){.bk-st .bk-wide,.bk-st .bk-code{display:none}.bk-st{font-size:12px}.bk-st td,.bk-st th{padding:3px 3px}.bk-st .bk-ind{padding-left:4px;display:inline-block;max-width:100%}.bk-st .bk-note{display:block;margin:0;white-space:normal}.bk-st .bk-dl{white-space:normal;text-align:start;display:inline;vertical-align:baseline}.bk-st.bk-cols3.bk-cmp-on .bk-wide{display:table-cell}.bk-cmp-btn{display:inline-block}}.bk-cmp-btn{margin:0}.bk-st.bk-cmp-off th:nth-child(n+3),.bk-st.bk-cmp-off td:nth-child(n+3){display:none}/* FABLE-1130-12: a ledger name wraps, never cut; a statement with only three figure columns keeps all three on a phone */.bk-result{margin:4px 0 10px;padding:8px 12px;border:1px solid var(--line,#DDD6C6);border-radius:8px;background:var(--panel,#F6F3EA);font-size:var(--fs-3)}.bk-result.bad{border-color:var(--red-b);background:var(--red-t);color:var(--red-i)}.bk-result-sub{color:var(--grey);font-size:var(--fs-1)}.bk-result.bad .bk-result-sub{color:var(--red-i)}</style>';
}
/** one statement row: label cell, then the figures the server carried (a figure list of { v, pct?, wide? }) */
function bkStRow(cls, label, cells) {
  return '<tr class="' + cls + '"><td>' + label + '</td>' + cells.map(function (x) { return '<td class="num' + (x.wide ? ' bk-wide' : '') + '"' + (x.tid ? ' data-testid="' + x.tid + '"' : '') + '>' + x.v + '</td>'; }).join('') + '</tr>';
}
/** the quiet dot of a change over the threshold: a highlight that does not rest on colour */
function bkOverDot(code) { return '<span class="bk-over-dot" data-cbsid="' + (code || 'BKS005-P02') + '" role="img" aria-label="' + esc(tx('Highlighted')) + '" title="' + esc(tx('Highlighted')) + '">●</span> '; }
/** ASA 520: the Change cell: the server's signed amount, with a quiet dot when the server says it is over its threshold (row class bk-over carries the tint on a narrow screen) */
function bkChange(minor, over, c, code, side) {
  return minor == null ? bkFig(null, c) : (over ? bkOverDot(code) : '') + esc((Number(minor) > 0 ? '+' : '') + bkMoney(minor, c) + (side ? '\u00a0' + tx(side) : ''));
}
/** the one line under the P&L that says what is highlighted, from the server's rule */
function bkOverNote(rule, c, code, tid) {
  return !rule || rule.pct_bp == null || rule.min_minor == null ? '' : '<div class="bk-over-note" data-cbsid="' + (code || 'BKS005-P01') + '" data-testid="' + (tid || 'pl-over-note') + '">' + esc(tx('Highlighted') + ': ' + tx('change of') + ' ' + rule.pct_bp / 100 + '% ' + tx('and') + ' ' + (bkDec(c) ? bkMoney(rule.min_minor, c).replace(/[.,]0+$/, '') : bkMoney(rule.min_minor, c)) + ' ' + tx('or more')) + '</div>';
}
/** the P&L: a head's ledgers, then its subtotal (every head gets one), each line with last year · change · % of income */
function bkPlGroups(lines, currency, compare, from, to) {
  return (lines || [])
    .map(function (head) {
      var accts = head.accounts || [];
      var figs = function (x) {
        var cells = [{ v: bkFig(x.amount_minor, currency) }];
        if (compare) cells.push({ v: bkFig(x.prior_minor, currency), wide: true }, { v: bkChange(x.change_minor, x.change_over, currency), wide: true }, { v: bkChangePct(x.change_bp, true, x.prior_minor, currency), wide: true });
        cells.push({ v: bkSharePct(x.share_bp), wide: true });
        return cells;
      };
      return (
        bkStRow('bk-grp', esc(head.label), []).replace('</tr>', '<td colspan="' + (compare ? 5 : 2) + '"></td></tr>') +
        accts.map(function (x) { return bkStRow(compare && x.change_over ? 'bk-over' : '', '<span class="bk-ind">' + bkDrillLink(x.code, x.name, 'pl', from, to, 'pl', tx('Profit and loss'), null, false, x.amount_minor) + (compare && x.change_over && bkExplainOn() ? '<span class="bk-ex" data-pl-ex="' + esc(bkExplainId(x.code, to)) + '" data-pl-exl="' + esc(String(x.name || x.code).replace(/[<>]/g, '').slice(0, 56) + ' · ' + String(to).slice(0, 10)) + '"></span>' : '') + '</span>', figs(x)); }).join('') +
        (accts.length > 1 && lines.length > 1 ? bkStRow('bk-sub' + (compare && head.change_over ? ' bk-over' : ''), esc(tx('Total') + ' ' + head.label), figs(head)) : '') /* P-11: one ledger under a head = one line, and one head under the section = no second total beside the section's own */
      );
    })
    .join('');
}
function bkPlPick(v) {
  BK_PL.preset = v;
  BK_PL.step = 0;
  if (v === 'custom') {
    BK_PL.from = BK_PL.from || bkDbPeriod('fy').from;
    BK_PL.to = BK_PL.to || bkToday();
  }
  bkTab('pl');
}
function bkPlStep(n) {
  BK_PL.step = Math.min(0, (BK_PL.step || 0) + n);
  bkTab('pl');
}
function bkPlCompare(v) {
  BK_PL.compare = v;
  bkTab('pl');
}
function bkPlDates() {
  BK_PL.from = (document.getElementById('pl_from') || {}).value || BK_PL.from;
  BK_PL.to = (document.getElementById('pl_to') || {}).value || BK_PL.to;
  bkTab('pl');
}
/** a total line of the P&L (Total income · Total expenses): the figure, then — beside last year — last year · change · %, then its share of income */
function bkPlTotalRow(cmp, c, total) {
  var cells = [{ v: bkFig(total.minor, c), tid: total.tid }];
  if (cmp) cells.push({ v: bkFig(total.was, c), wide: true }, { v: bkChange(total.chMinor, total.over, c), wide: true }, { v: bkChangePct(total.changeBp, true, total.was, c), wide: true });
  cells.push({ v: bkSharePct(total.share), wide: true });
  return bkStRow('bk-tot' + (cmp && total.over ? ' bk-over' : ''), esc(total.label), cells);
}
/** ONEP-2: the window the P&L opens at when the address carries one (from=YYYY-MM-DD&to=YYYY-MM-DD, the firm's door), and its compare mode (compare=year|period|none, else the owner's default 'year'). Read ONCE per page; a bad pair (not a date, from after to) is no pick, the owner's default stays. Owner and seat call this same function; it only sets BK_PL in memory and writes nothing */
function bkPlSeed() {
  if (BK.plSeeded) return;
  BK.plSeeded = true;
  var address = new URLSearchParams(location.search || ''), opens = bkDbPeriod('fy'),
    win = bkPlWindow(address.get('from') || '', address.get('to') || '') || (opens.from === bkFyFrom() ? null : [opens.from, opens.to]); /* PATTERN-A (W-51): no address and the books start inside this year: open on the same default window as the Day book */
  if (!win) return;
  BK_PL.preset = 'custom';
  BK_PL.from = win[0]; BK_PL.to = win[1];
  BK_PL.compare = ['year', 'period', 'none'].indexOf(address.get('compare')) >= 0 ? address.get('compare') : 'year';
}
/** a carried window as [from, to], or null when either end is no real date or from is after to */
function bkPlWindow(from, to) {
  var iso = /^\d{4}-\d{2}-\d{2}$/;
  var real = function (d) { return iso.test(d) && !isNaN(Date.parse(d)); };
  return real(from) && real(to) && from <= to ? [from, to] : null;
}
/** HELD (batch auditor-1129b): the P&L foot (Profit row), the one-date-line change and the no-comparison note of web #843 move the accountant's P&L first row past its W19 ceiling (198px = 25.8% against 25% at 1366; 304px = 36% against 30% at 390; walk-books-adviser W19). Switch on when the first data row fits the budget again. The "Profit and loss" word is not held. */
var BK_PL_FOOT_ON = true; /* W-RH1-P2-PL (23 Dec): on again, the Profit row under Total expenses, the one date line and the no-comparison note; the W19 ceiling is judged by CI */
/** row 31 (walk 16 Dec): the range line names the period that was PICKED ("Last year · 1 Jul 2025 – 30 Jun 2026"), the server's own preset label; never the running year's words once another is chosen. '' for custom dates (the picker shows them) */
function bkPlPickedWords(reply, custom) {
  var picked = custom ? null : (reply.presets || []).filter(function (item) { return item.id === BK_PL.preset; })[0];
  return picked && picked.label ? tx(picked.label) + ' · ' : '';
}
/** the P&L's range line: a range running past today is read to the day the server says (period.through, F-67), with "year to date", never the year to come */
function bkPlRangeHTML(reply, period, comparison, custom) {
  var days = custom && BK_PL_FOOT_ON ? '' : bkSpan(reply.from, period.through || reply.to); /* P2-13: with the custom dates showing in the picker the days are said ONCE, there; the line keeps only what the picker cannot say */
  return bkPlPickedWords(reply, custom) + days + (period.through ? (days ? ' · ' : '') + tx('year to date') : '') + (comparison ? ' · ' + tx('against') + ' ' + bkSpan(comparison.from, comparison.to) : '');
}
/** what the P&L asks the server: the compare mode and either the custom dates or the preset and its step back */
function bkPlQuery() {
  bkPlSeed();
  if (typeof CBCompare !== 'undefined' && CBCompare.active()) return CBCompare.query();
  var query = Object.assign({ compare: BK_PL.compare }, BK_PL.by && BK_PL.preset !== 'custom' ? { by: BK_PL.by } : {}); /* P-14: month / quarter columns (the api refuses a range across two years, so only a preset) */
  if (BK_PL.preset === 'custom') {
    query.from = BK_PL.from || bkDbPeriod('fy').from;
    query.to = BK_PL.to || bkToday();
  } else {
    query.preset = BK_PL.preset;
    query.step = BK_PL.step;
  }
  return query;
}
/** the total of one section ('income' or 'expense') from the server's reply, with last year's figure, change and share when compared */
function bkPlSectionTotal(reply, comparison, currency, kind, label) {
  var compared = comparison || {};
  return bkPlTotalRow(comparison, currency, {
    label: label,
    minor: reply['total_' + kind + '_minor'],
    was: compared['total_' + kind + '_minor'],
    changeBp: compared[kind + '_change_bp'],
    share: reply['total_' + kind + '_share_bp'],
    tid: 'pl-total-' + kind,
    chMinor: compared[kind + '_change_minor'],
    over: compared[kind + '_change_over']
  });
}
/**
 * ONEP-2 PR 3: the auditor's and adviser's "Explain" on a changed P&L line (NET005-P06, kept from the firm's old painter): my own note on the account line for this period
 * (cap-flag.js kind 'account'; the id is '<code>@<period end day>'). ONLY in a firm seat (CBBooksActing.current() is not the owner); the owner's own seat paints none and makes no flags call.
 * The write is bkFlagCall's: token only, NO X-Books-For, so the note is kept in the firm's OWN organisation, never the client's. The server decides who may (a refusal hides the chip).
 */
function bkExplainOn() {
  var seat = typeof CBBooksActing !== 'undefined' && CBBooksActing.current ? CBBooksActing.current() : null;
  return !!seat && !CBBooksActing.ownerChores() && typeof CBFlag !== 'undefined' && !!seat.store && !!seat.store.id;
}
function bkExplainId(code, to) {
  return String(code || '').toLowerCase() + '@' + String(to || '').slice(0, 10);
}
/** one 'account' control per client, separate from the owner's BK.fl (cap-flag keeps one live control per kind); dropped when the seat changes or leaves */
function bkExplainControl() {
  var id = CBBooksActing.current().store.id;
  if (BK.fa && BK.faFor === id) return BK.fa;
  if (BK.fa) BK.fa.destroy();
  BK.faFor = id;
  BK.fa = CBFlag.use({ call: bkFlagCall, kind: 'account', entity: function () { var c = CBBooksActing.current(); return c ? c.store.id : null; } });
  if (!BK.faClear && CBBooksActing.onClear) BK.faClear = CBBooksActing.onClear(function () { if (BK.fa) BK.fa.destroy(); BK.fa = null; BK.faFor = null; });
  return BK.fa;
}
/** after the P&L is drawn: ONE read of my explanations of the changed lines, then a chip in each placeholder; a stale paint (the period changed meanwhile) is left alone, a failed or refused read draws none */
function bkExplainPaint(body) {
  var slots = [].slice.call(body.querySelectorAll ? body.querySelectorAll('[data-pl-ex]') : []);
  if (!slots.length || !bkExplainOn()) return;
  var fa = bkExplainControl(), seat = CBBooksActing.current().store.id;
  fa.load(slots.map(function (n) { return n.getAttribute('data-pl-ex'); })).then(function () {
    var now = CBBooksActing.current();
    if (BK.fa !== fa || !now || now.store.id !== seat || fa.off()) return;
    slots.forEach(function (n) { if (n.parentNode) n.innerHTML = fa.chip(n.getAttribute('data-pl-ex'), n.getAttribute('data-pl-exl')); /* the chip stamps itself (CMP066); NET005-P06 is the firm network screen's code, not allowed in an accounts-page file (e2e/ui-codes closed set) */ });
  });
}
/** the P&L's first line: Profit or Loss, its share of income and, beside last year, what it was */
function bkPlLeadHTML(reply, comparison, currency) {
  var profit = reply.profit_minor; if (typeof profit !== 'number') return ''; /* BOOKS-TAX row 74: no figure = no line, never 'Profit 0.00' */
  var row = [profit].concat(comparison ? comparison.profit_minor : []);
  return bkResultHTML('pl-profit', bkProfitWord(row), bkMoney(bkProfitShown(profit, row), currency), profit < 0,
    (reply.profit_share_bp != null ? ' <span class="bk-result-sub">· ' + bkSharePct(reply.profit_share_bp) + ' ' + esc(tx('of income')) + '</span>' : '') +
    (comparison ? ' <span class="bk-result-sub" data-testid="pl-profit-was">· ' + esc(tx('was')) + ' ' + esc(bkMoney(bkProfitShown(comparison.profit_minor, row), currency)) + (comparison.profit_change_bp != null ? ' (' + bkChangePct(comparison.profit_change_bp, true, comparison.profit_minor, currency) + ')' : '') + '</span>' : ''));
}
/** P2-13: the table's last row is its bottom line — Profit (or Loss) — so the statement foots: total income less total expenses; the server's figure, its share of income and, beside last year, what it was */
/** W-RH1-P2-PL: a firm seat reading a client's books has the Profit/Loss row as the one result (no bar above or below it); the owner keeps the bar */
function bkResultRowTag(row) { return bkResultIsRow() ? row.replace('<tr class=', '<tr data-testid="pl-profit" class=') : row; }
function bkPlLeadFor(reply, comparison, currency) { return bkResultIsRow() ? '' : bkPlLeadHTML(reply, comparison, currency); }
function bkResultIsRow() { return typeof CBBooksActing !== 'undefined' && CBBooksActing.isFirm(); }
function bkPlProfitRow(reply, cmp, c) {
  if (!BK_PL_FOOT_ON || typeof reply.profit_minor !== 'number') return ''; /* row 74: the same, no figure = no row */
  var profit = reply.profit_minor;
  var row = [profit].concat(cmp ? cmp.profit_minor : []);
  var cells = [{ v: bkFig(bkProfitShown(profit, row), c), tid: 'pl-total-profit' }];
  if (cmp) cells.push({ v: bkFig(bkProfitShown(cmp.profit_minor, row), c), wide: true }, { v: '', wide: true }, { v: bkChangePct(cmp.profit_change_bp, true, cmp.profit_minor, c), wide: true });
  cells.push({ v: bkSharePct(reply.profit_share_bp), wide: true });
  return bkResultRowTag(bkStRow('bk-tot', esc(bkProfitWord(row)), cells));
}
/** P2-13: "Same days last year" is chosen and no column came — the picker says so instead of staying silent (the server sends none when those days leave the books' years or could not be read) */
function bkPlNoCompareNote(reply) {
  if (!BK_PL_FOOT_ON || BK_PL.compare === 'none') return '';
  return '<div style="order:2;padding:6px 0;font-size:var(--fs-1);color:var(--grey)" data-testid="pl-no-compare">' + esc(tx(reply && reply.compare_before_books ? 'No comparison column: those earlier days are before your books.' : 'No comparison column: the books hold no figures for those earlier days.')) + '</div>'; /* PATTERN-A: the server says the range ends before the books start */
}
/** the P&L's gross profit line, the server's own (reply.gross_profit: sales less cost of sales, null when the period has no sales account): a cost of sales of 0 says it equals sales (W4-16), never a margin fact */
function bkPlGrossHTML(reply, c) {
  var gross = reply.gross_profit;
  if (!gross || gross.gross_profit_minor == null) return '';
  var words = gross.cost_of_sales_minor === 0 ? 'Gross profit (no cost of sales booked, so it equals sales)' : 'Gross profit (sales less cost of sales)';
  return '<div style="padding:0 0 10px;font-size:var(--fs-1);color:var(--grey)" data-testid="pl-gross">' + esc(tx(words)) + ' ' + esc(bkMoney(gross.gross_profit_minor, c)) + '</div>';
}
/** the P&L's column heads: this period, last year · change · % when compared, % of income */
function bkPlHeadHTML(cmp) {
  return '<thead><tr><th>' + esc(tx('Ledger')) + '</th><th class="num">' + esc(tx('This period')) + '</th>' +
    (cmp ? '<th class="num bk-wide">' + esc(tx(cmp.how === 'year' ? 'Last year' : 'Before')) + '</th><th class="num bk-wide">' + esc(tx('Change')) + '</th><th class="num bk-wide">%</th>' : '') +
    '<th class="num bk-wide">' + esc(tx('% of income')) + '</th></tr></thead>';
}
/** the P&L's Compare-with list: same days last year · period before · none */
function bkPlCompareHTML() {
  return '<select data-cbsid="CMP041-S01"' + bkMountAttribute('CMP041') + ' class="inp" id="pl_cmp" data-testid="pl_cmp" aria-label="' + esc(tx('Compare with')) + '" onchange="bkPlCompare(this.value)">' +
    [['year', 'Same days last year'], ['period', 'Period before'], ['none', 'No comparison']].map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === BK_PL.compare ? ' selected' : '') + '>' + esc(tx(x[1])) + '</option>'; }).join('') + '</select>';
}
/** the period choices of the P&L bar: the ones the server sent, then Custom dates */
function bkPlPresetOpts(reply) {
  return (reply.presets || []).map(function (x) { return [x.id, x.label]; }).concat([['custom', 'Custom dates']]);
}
/** the two date boxes of a custom P&L period */
function bkPlDatesHTML(reply, period) {
  /* unsaved-blur-ok: filter a report date only re-reads the report, nothing is saved */
  return '<input data-cbsid="CMP040-I02"' + bkMountAttribute('CMP040') + ' type="date" data-cbdate class="inp" id="pl_from" aria-label="' + esc(tx('From')) + '" value="' + esc(reply.from) + '" onchange="bkPlDates()"><span>→</span><input data-cbsid="CMP040-I02"' + bkMountAttribute('CMP040') + ' type="date" data-cbdate class="inp" id="pl_to" aria-label="' + esc(tx('To')) + '" value="' + esc(period.through || reply.to) + '" onchange="bkPlDates()">';
}
/** the P&L table body: Income (its groups and total), Expenses (the same), then the profit row */
function bkPlTableRows(reply, comparison, currency) {
  var by = reply.by_line || {},
    spanRow = '<td colspan="' + (comparison ? 5 : 2) + '"></td></tr>';
  return (
    bkStRow('bk-sec', esc(tx('Income')), []).replace('</tr>', spanRow) +
    bkPlGroups(by.income, currency, comparison, reply.from, reply.to) +
    bkPlSectionTotal(reply, comparison, currency, 'income', tx('Total income')) +
    bkStRow('bk-sec', esc(tx('Expenses')), []).replace('</tr>', spanRow) +
    bkPlGroups(by.expense, currency, comparison, reply.from, reply.to) +
    bkPlSectionTotal(reply, comparison, currency, 'expense', tx('Total expenses')) +
    bkPlProfitRow(reply, comparison, currency)
  );
}
/* the P&L tab: profit first, then income and expenses by the pack's heads with a subtotal each, beside the same range last year */
async function bkPL(body) {
  var query = bkPlQuery();
  try {
    var reply = BK.plLast = await api('booksPL', { query: query }); await bkTbLineLoaded(); /* Print and Export under the table live in the trial balance line's file */
    var currency = reply && reply.currency,
      comparison = reply.compare,
      period = reply.period || {},
      custom = BK_PL.preset === 'custom';
    var opts = bkPlPresetOpts(reply);
    var dates = custom ? bkPlDatesHTML(reply, period) : '';
    var cmpSel = (function () { return typeof CBCompare !== 'undefined' && CBCompare.on() ? (reply.count && CBCompare.seen('pl', reply.columns), CBCompare.rowHTML()) : bkPlCompareHTML() + (typeof bkPlByHTML === 'function' ? bkPlByHTML() : ''); })();
    var range = bkPlRangeHTML(reply, period, comparison, custom) + (currency ? ' · ' + bkAmountsIn(currency) : ''); /* W-22: the currency, in the range line (escaped there) */
    var lead = bkPlLeadFor(reply, comparison, currency) + bkPlGrossHTML(reply, currency);
    var head = bkPlHeadHTML(comparison);
    body.innerHTML =
      bkStmtCss() +
      bkPeriodBar({ tid: 'pl', aria: 'Period', opts: opts, cur: BK_PL.preset, pick: 'bkPlPick', step: 'bkPlStep', custom: custom, canNext: period.can_next, dates: dates, extra: cmpSel, range: range }) +
      lead +
      '<div class="bk-scroll"><table class="bk-st" data-testid="pl-table">' + head + '<tbody>' +
      bkPlTableRows(reply, comparison, currency) +
      '</tbody></table></div>' + (comparison ? bkOverNote(reply.over_rule, currency) : bkPlNoCompareNote(reply)) + bkStmtFootHTML('pl'); if (typeof CBCompare !== 'undefined') CBCompare.bind(body); if (typeof bkPlColsPaint === 'function') bkPlColsPaint(body, reply, currency); /* P-14 columns + chart, P-11 the all-dash share hidden */
    if (comparison) bkExplainPaint(body);
  } catch (e) {
    body.innerHTML = bkRefused(e, 'Profit and loss');
  }
}
/** ONEP-2: the as-at day the balance sheet opens at when the address carries one (to=), read once; the owner's default (today) stays when it carries none */
function bkBsSeed() {
  var day = bkCarriedDay('bsSeeded');
  if (day) { BK_BS.kind = 'custom'; BK_BS.asOf = day; }
}
/** the day a heading may say: the server's shown_as_at (AUDBS: the day the figures are read at, no longer capped to today), else the day asked */
function bkBsShownDay(reply) { return bkShownAsAt(reply); }
/** the ONE day a statement's heading may say (P1-3: the api's shown_as_at, the earlier of the day asked and the shop's today), else the day asked: the Trial balance heading and the Balance sheet read it here */
function bkShownAsAt(reply) { return (reply && (reply.shown_as_at || reply.asOf)) || ''; }
function bkProfitWord(figures) { var row = [].concat(figures); return tx(!row.some(function (n) { return n < 0; }) ? 'Profit' : row.some(function (n) { return n > 0; }) ? 'Profit (loss)' : 'Loss'); } /* LW25-28: one word for a row of figures. A loss is called a loss: the P&L's bottom lines and columns and the balance sheet's profit line read this. W20: that line carries its period, fy_from to the heading day */
function bkProfitShown(minor, figures) { return typeof minor !== 'number' || [].concat(figures).some(function (n) { return n > 0; }) ? minor : Math.abs(minor); } /* LW25-28: under the word Loss no figure carries a minus; under Profit (loss) a loss keeps it */
function bkBsLineName(x, reply) {
  var to = bkBsShownDay(reply);
  if (x.role !== 'profit_to_date' || !reply.fy_from || !to) return x.name;
  var books = bkBooksStart(), from = books && books > reply.fy_from ? books : reply.fy_from; /* the year's profit starts where the P&L's own range starts: the year, or the day the books began when that is later */
  var row = [x.amount_minor, x.prior_month_minor, x.prior_year_minor];
  return (row.some(function (n) { return n < 0; }) ? x.name.replace(/^Profit(?= for )/, bkProfitWord(row)) : x.name) + ' · ' + bkSpan(from, to);
}
function bkBsPick(v) {
  BK_BS.kind = v; BK_BS.step = 0;
  if (v === 'custom') BK_BS.asOf = BK_BS.asOf || bkToday();
  bkTab('bs');
}
function bkBsStep(n) { BK_BS.step = Math.min(0, (BK_BS.step || 0) + n); bkTab('bs'); }
function bkBsDate() { BK_BS.asOf = (document.getElementById('bs_asof') || {}).value || BK_BS.asOf; bkTab('bs'); }
/** a side of the balance sheet: the pack's own chart heads, each with its ledgers and a subtotal, then the side's carried total */
function bkBsSide(title, items, heads, currency, total, totalWas, testId, asOf, fyFrom, change, reply) {
  var view = typeof cbBsForm === 'object' ? cbBsForm.dayRows(items, heads, testId) : { items: items, heads: heads, cls: function (x, change, extra) { return extra || (change && x.change_over ? 'bk-over' : ''); } };
  var cells = function (x) {
    var row = [{ v: bkFig(x.amount_minor, currency) }, { v: bkFig(x.prior_month_minor, currency), wide: true }, { v: bkFig(x.prior_year_minor, currency) }];
    if (!change) return row;
    return row.concat('change_minor' in x ? [{ v: bkChange(x.change_minor, x.change_over, currency, 'BKS006-P01') }, { v: bkChangePct(x.change_bp, true, x.prior_year_minor, currency) }] : [{ v: '' }, { v: '' }]);
  };
  var out = bkStRow('bk-sec', esc(title), []).replace('</tr>', '<td colspan="' + (change ? 5 : 3) + '"></td></tr>');
  (view.heads || []).forEach(function (headGroup) {
    var mine = (view.items || []).filter(function (x) { return (x.group ? x.group.code : null) === headGroup.code; });
    var same = !headGroup.name || String(headGroup.name).toLowerCase() === String(title).toLowerCase() || (mine.length === 1 && String(mine[0].code) === String(headGroup.code)); /* a group named like its section (Equity under Equity), or a head that is one ledger (the GST net payable) is said once: no 'Total GST collected' over a net figure (YE-F-13) */
    if (!same) out += bkStRow('bk-grp', esc(headGroup.name), []).replace('</tr>', '<td colspan="' + (change ? 5 : 3) + '"></td></tr>');
    mine.forEach(function (x) {
      var pair = x.net_of && x.net_of.length === 2 ? x.net_of : null;
      var note = pair ? '<span class="bk-note" data-testid="st-netof" title="' + esc(tx('Net of') + ' ' + pair[0].name + ' ' + pair[0].code + ' ' + tx('less') + ' ' + pair[1].name + ' ' + pair[1].code) + '">' + esc(tx('net of') + ' ' + pair[0].name + ' ' + tx('less') + ' ' + pair[1].name) + '</span>' : '';
      out += bkStRow(view.cls(x, change), '<span class="bk-ind">' + (x.code ? bkDrillLink(x.code, x.name, 'bs', fyFrom, asOf, 'bs', tx('Balance sheet'), pair, false, x.amount_minor) : esc(bkBsLineName(x, reply || {}))) + note + (typeof cbBsForm === 'object' ? cbBsForm.sideNote(x, reply || {}) : '') + '</span>', cells(x));
    });
    if (!same) out += bkStRow(view.cls(headGroup, false, 'bk-sub'), esc(tx('Total') + ' ' + headGroup.name), cells(headGroup));
  });
  var known = (view.heads || []).map(function (headGroup) { return headGroup.code; });
  (view.items || []).filter(function (x) { return known.indexOf(x.group ? x.group.code : null) < 0; }).forEach(function (x) { /* a ledger on no listed head still shows: the lines must foot to the total the server carries (GF-05 M5) */
    out += bkStRow(view.cls(x, change), '<span class="bk-ind">' + (x.code ? bkDrillLink(x.code, x.name, 'bs', fyFrom, asOf, 'bs', tx('Balance sheet'), null, false, x.amount_minor) : esc(bkBsLineName(x, reply || {}))) + (typeof cbBsForm === 'object' ? cbBsForm.sideNote(x, reply || {}) : '') + '</span>', cells(x));
  });
  return out + bkStRow('bk-tot', esc(tx('Total') + ' ' + title.toLowerCase()), [{ v: bkFig(total, currency), tid: testId }, { v: bkFig(totalWas && totalWas.month, currency), wide: true }, { v: bkFig(totalWas && totalWas.year, currency) }].concat(change ? [{ v: '' }, { v: '' }] : []));
}
/** the period bar's range text: the day, then the month-ago and year-ago days when compared */
/** ACC-496: the year-ago date is said only when the column is (the server read a year-ago sheet that is not before the books) */
function bkBsYearDay(compare) {
  return compare.year && !compare.year.before_books ? ' · ' + bkDate(compare.year.as_at) : '';
}
function bkBsRange(reply, compare) {
  return tx('as at') + ' ' + bkDate(bkBsShownDay(reply)) + (reply.asOf && reply.asOf > bkToday() ? ' · ' + tx('year to date') : '') + (compare.month ? ' · ' + bkDate(compare.month.as_at) + bkBsYearDay(compare) : '');
}
/** the chip beside the period bar: ✓ balances, or a warning when assets and liabilities + equity differ (or the net assets do not agree) */
function bkBsBalancedChip(balanced, reply) {
  return '<span class="optchip" data-testid="bs-balanced" style="' + (balanced && reply.net_assets_ok !== false ? 'color:var(--ok-2)' : 'color:var(--warn-2)') + '">' + (balanced ? tx('✓ balances') : tx('⚠ does not balance')) + '</span>';
}
/** did the server read last year for any line (a year before the books began carries no change) */
function bkBsHasChange(reply) {
  return [].concat(reply.assets || [], reply.liabilities || [], reply.equity || []).some(function (entry) { return entry.change_minor != null; });
}
/** a side's total a month ago and a year ago, from the server's compare block (null when it sent none) */
function bkBsWas(compare, side) {
  return { month: compare.month && !compare.month.before_books ? compare.month[side] : null, year: compare.year && !compare.year.before_books ? compare.year[side] : null }; /* a day before the books start has no figures: the server says before_books, never a $0 */
}
/** the Balance sheet's first line: Net assets, beside a month ago and a year ago when the server read them */
function bkBsLeadHTML(reply, comparison, currency) {
  return bkResultHTML('bs-net', tx('Net assets'), bkMoney(reply.net_assets_minor, currency), Number(reply.net_assets_minor) < 0 /* sum-ok: the sign of the server's figure picks the colour, nothing is added */,
    (comparison.month ? ' <span class="bk-wide bk-result-sub">· ' + esc(tx('a month ago')) + ' ' + esc(comparison.month.before_books ? tx('before your books') : bkMoney(comparison.month.net_assets_minor, currency)) + '</span>' : '') +
    (comparison.year ? ' <span class="bk-result-sub">· ' + esc(tx('a year ago')) + ' ' + esc(comparison.year.before_books ? tx('before your books') : bkMoney(comparison.year.net_assets_minor, currency)) + '</span>' : ''));
}
function bkResultHTML(testId, label, figure, bad, afterHtml) { return '<div class="bk-result' + (bad ? ' bad' : '') + '" data-testid="' + testId + '"><b>' + esc(label) + ' ' + esc(figure) + '</b>' + afterHtml + '</div>'; } /* ACC-495/496 (mock 08, 09): the P&L's Profit and the balance sheet's Net assets are ONE result line, red when a loss / net liabilities; the figure is the server's, already worded by bkMoney, only the colour is decided, from its sign */
function bkBsComparePlace() { return typeof matchMedia === 'function' && matchMedia('(max-width:620px)').matches ? 'lead' : 'bar'; } /* the Compare dropdown: in the period bar on a wide screen, under the Net assets line on a phone (the bar has no room left there) */
/** the Compare dates dropdown (W-87): on a phone only a sheet with no change column has the month-ago and year-ago columns to bring in; a wide screen always has it in the bar */
function bkBsCompareButton(where, change) { return where !== bkBsComparePlace() || (where === 'lead' && change) ? '' : '<select data-cbsid="CMP041-S01"' + bkMountAttribute('CMP041') + ' class="inp sm bk-cmp-btn" data-testid="bs-compare" aria-label="' + esc(tx('Compare')) + '" onchange="bkBsCompare(this)"><option value="off">' + esc(tx('This date only')) + '</option><option value="on">' + esc(tx('Compare dates')) + '</option></select>'; } /* W6-19: a dropdown, not a button */
/** a phone shows the Balance sheet's current date only; this button brings the month-ago and year-ago columns in (W-87) */
function bkBsCompare(pick) { var table = document.querySelector('[data-testid=bs-table]'); if (!table) return; table.classList.toggle('bk-cmp-on', pick.value === 'on'); table.classList.toggle('bk-cmp-off', pick.value === 'off'); } /* every width: Compare dates shows the month-ago and year-ago columns, This date only hides them */
function bkBsCompareStart(body) { /* starts on Compare dates: the columns the width already shows stay as they were */ var pick = body.querySelector && body.querySelector('[data-testid=bs-compare]'); if (!pick) return; pick.value = 'on'; }
/** the closed month-by-month chart under the Balance sheet (cap-books-party.js), where that file is loaded */
function bkBsChart(body, reply) { if (typeof cbBsChartMount === 'function') cbBsChartMount(body, reply); bkBsCompareStart(body); }
/** ACC-496: the "A year ago" column is left out when the server read no year-ago sheet (the shop's books start later: all dashes); the server's own `before_books` / absence says so, nothing is worked out here */
function bkBsNoYear(comparison) {
  var empty = !comparison.year || !!comparison.year.before_books;
  return { cls: empty ? ' bk-noyear' : '', css: empty ? '<style>.bk-noyear th:nth-child(4),.bk-noyear td:nth-child(4){display:none}</style>' : '' };
}
/** DUP-A9: the server's own balanced verdict (routes/books.js /balance-sheet balanced), never a compare in the browser */
function bkBsBalanced(reply) {
  return !!reply.balanced;
}
/** what the Balance sheet asks the server: the picked day, or the view kind and its step */
function bkBsAsked() {
  return BK_BS.kind === 'custom' ? { asOf: BK_BS.asOf || bkToday() } : { kind: BK_BS.kind, step: BK_BS.step };
}
/** the as-at date box of a custom Balance sheet */
function bkBsDatesHTML(reply) {
  /* unsaved-blur-ok: filter a report date only re-reads the report, nothing is saved */
  return '<input data-cbsid="CMP040-I02"' + bkMountAttribute('CMP040') + ' type="date" data-cbdate class="inp" id="bs_asof" aria-label="' + esc(tx('As of')) + '" value="' + esc(bkBsShownDay(reply)) + '" onchange="bkBsDate()">';
}
/** the Balance sheet table's head: Ledger, This date, a month ago, a year ago, and Change and % when asked */
function bkBsHeadHTML(change) {
  return '<thead><tr><th>' + esc(tx('Ledger')) + '</th><th class="num">' + esc(tx('This date')) + '</th><th class="num bk-wide">' + esc(tx('A month ago')) + '</th><th class="num">' + esc(tx('A year ago')) + '</th>' + (change ? '<th class="num">' + esc(tx('Change')) + '</th><th class="num">%</th>' : '') + '</tr></thead>';
}
/** the last row of the Balance sheet: total liabilities and equity, with the month-ago and year-ago figures */
function bkBsTotalLeRow(reply, was, currency, change) {
  return bkStRow('bk-tot', esc(tx('Total liabilities and equity')), [{ v: bkFig(reply.total_liab_equity_minor, currency), tid: 'bs-total-le' }, { v: bkFig(was.month, currency), wide: true }, { v: bkFig(was.year, currency) }].concat(change ? [{ v: '' }, { v: '' }] : []));
}
/** the Balance sheet tab: net assets first, "as at" a day with ‹ ›, this date beside a month ago and a year ago, by the pack's own chart heads */
async function bkBS(body) {
  bkBsSeed();
  try {
    var reply = BK.bsLast = await api('booksBS', { query: bkBsAsked() }); await bkTbLineLoaded(); /* Print and Export under the table live in the trial balance line's file */
    var currency = reply && reply.currency,
      asAt = reply.as_at || {},
      comparison = reply.compare || {},
      custom = BK_BS.kind === 'custom',
      ok = bkBsBalanced(reply),
      groups = reply.groups || {},
      fyFrom = reply.fy_from || bkFyFrom(),
      change = bkBsHasChange(reply),
      noYear = bkBsNoYear(comparison);
    var opts = [['today', 'Today'], ['month', 'Last month end'], ['year', 'Last year end'], ['custom', 'Pick a date']]; /* unsaved-blur-ok: filter a report date only re-reads the report, nothing is saved */
    var dates = custom ? bkBsDatesHTML(reply) : '';
    var wasOf = function (side) { return bkBsWas(comparison, side); };
    var lead = bkBsLeadHTML(reply, comparison, currency);
    body.innerHTML =
      bkStmtCss() + noYear.css +
      bkPeriodBar({ tid: 'bs', aria: 'As at', opts: opts, cur: BK_BS.kind, pick: 'bkBsPick', step: 'bkBsStep', custom: custom, noPrev: BK_BS.kind === 'today', offWhy: 'Today has no earlier period: pick another view to go back', canNext: asAt.can_next, dates: dates, range: bkBsRange(reply, comparison),
        extra: bkBsBalancedChip(ok, reply) + bkBsCompareButton('bar') }) +
      lead + bkBsCompareButton('lead', change) + [reply.tax_waiting].filter(Boolean).map((words) => '<div class="ev-warnbox" role="status" data-testid="bs-tax-waiting">' + esc(words) + '</div>').join('') + /* the return page's own sentence */
      '<div class="bk-scroll"><table class="bk-st' + (change ? '' : ' bk-cols3') + noYear.cls + '" data-testid="bs-table">' + bkBsHeadHTML(change) + '<tbody>' +
      bkBsSide(tx('Assets'), reply.assets, groups.assets, currency, reply.total_assets_minor, wasOf('total_assets_minor'), 'bs-total-assets', reply.asOf, fyFrom, change, reply) +
      bkBsSide(tx('Liabilities'), reply.liabilities, groups.liabilities, currency, reply.total_liabilities_minor, wasOf('total_liabilities_minor'), 'bs-total-liabilities', reply.asOf, fyFrom, change, reply) +
      bkBsSide(tx('Equity'), reply.equity, groups.equity, currency, reply.total_equity_minor, wasOf('total_equity_minor'), 'bs-total-equity', reply.asOf, fyFrom, change, reply) +
      bkBsTotalLeRow(reply, wasOf('total_liab_equity_minor'), currency, change) +
      '</tbody></table></div>' + (change ? bkOverNote(reply.over_rule, currency, 'BKS006-P02', 'bs-over-note') : '') + bkStmtFootHTML('bs') + '<details id="bs_chart" data-testid="bs-chart" style="order:2"><summary>' + esc(tx('Month by month')) + '</summary></details>'; /* the note sits UNDER the table; ACC-473: the chart sits after it, closed until asked (cap-books-party.js) */
    bkBsChart(body, reply);
  } catch (e) {
    body.innerHTML = bkRefused(e, 'Balance sheet');
  }
}
/**
 * ⭐ ONE AGEING (W15-94, 2026-11-16): the server's days-past-due set (row.follow_up — engines CBLedger.ageing set 'followup', api books-engines.followRow), the same on
 * Receivables, Payables, Collections and the Day book's overdue chip. The old tables here named the India Schedule III keys (lt_6m, m6_1y …); an Australian shop's pack sends
 * lt_1m / m1_2 …, so its money fell into "Other" and the oldest word read "Not due". No pack bucket is read by any screen now, and there is no "Other": the five keys are
 * the whole answer. A bill with no due date ages from its bill date (follow_up.no_terms_minor says how much; the screen says so).
 * Due today sits in 1–30 days (FIN-72: a collector chases a bill on its due day).
 */
var BK_FOLLOW = ['not_due', 'd0_30', 'd31_60', 'd61_90', 'd90_plus'].map(function (key) { return [key, CB_SAID.age[key]]; });
/** the words of one follow-up code ('' for a code this screen does not know) */
function bkFollowWord(code) {
  var match = BK_FOLLOW.filter(function (item) {
    return item[0] === code;
  })[0];
  return match ? tx(match[1]) : '';
}
/** J-F-02: a party the server marks 'both' is on each side's list with THAT side's own figures (row.sides.customer / row.sides.supplier — the tile's source); the netted figure can be 0 while one half is 2,000. Any other row, or an older reply with no sides, comes back as it is. Nothing is worked out here. */
function bkSideHalf(item, who) {
  if (item.side === 'both' && item.sides && item.sides[who]) return Object.assign({}, item, item.sides[who], { side: who });
  return item;
}
/** a supplier the shop has paid ahead (Dr balance: paid with no bill) is an advance — they owe you; the balance sheet reclassifies it the same way (1700). It is never under To pay. */
function bkDuesAdvance(p) {
  return bkDuesSide(p) === 'pay' && Number(p.balance_minor) > 0;
}
/** a customer who paid ahead (a minus balance on the customer side: the shop owes THEM) is not counted among those who owe and is never reminded (DUES-CREDIT-SIDE-1; the api's side_groups.cadv) */
function bkDuesCustomerCredit(p) {
  return bkDuesSide(p) === 'rcv' && Number(p.balance_minor) < 0;
}
function bkDuesSide(p) {
  if (p.side === 'supplier') return 'pay';
  if (p.side === 'customer') return 'rcv';
  var b = p.buckets || {};
  if (p.side !== 'both' && 'lt_1y' in b && !('lt_6m' in b) && !('m6_1y' in b)) return 'pay';
  return Number(p.balance_minor) < 0 ? 'pay' : 'rcv';
}
/** the Dues grid's Party cell: the party's name, or "Unnamed party" */
function bkDuesPartyCell(p) {
  return esc(bkPartyLabel(p.party_id, p.name) || tx('Unnamed party'));
}
/** the Dues grid's Total-due cell: the balance (never signed: the group head says whose it is), its foreign part, and an advance note */
function bkDuesDueCell(p, currency) {
  return (
    '<b data-b="balance">' +
    esc(bkMoney(Math.abs(Number(p.balance_minor || 0)), currency)) +
    '</b>' +
    bkDuesForeign(p) +
    (bkDuesAdvance(p) ? ' <span data-b="advance" style="color:var(--grey)">· ' + esc(tx('advance paid — they owe you')) + '</span>' : '') +
    (bkDuesCustomerCredit(p) ? ' <span data-b="credit" style="color:var(--grey)">· ' + esc(tx('paid in advance — you owe them')) + '</span>' : '')
  );
}
/** the Dues grid's Oldest-due cell: the oldest due date with its age word, or a dash */
function bkDuesOldestCell(party) {
  var ageWord = bkDuesAge(party);
  if (!party.oldest_due) return bkLgDash();
  return '<span data-b="due">' + esc(bkDate(party.oldest_due)) + '</span>' + (ageWord ? ' <span data-b="age" style="color:var(--grey)">· ' + esc(tx(ageWord)) + '</span>' : '');
}
/* the column list of the Dues grid (who, bills, oldest, amount owed) */
function bkDuesCols(currency) {
  var dueCell = (p) => bkDuesDueCell(p, currency);
  var needsCell = (p) => bkNeedChips(p);
  var actCell = (p) => bkDuesActs(p);
  return [
    /* RW1-15: the name is the column that takes the room, so a party reads on one line beside its arrow */
    { key: 'party', label: tx('Party'), prio: 1, sort: 'party', w: 230, stretch: true, html: true, cell: bkDuesPartyCell },
    { key: 'needs', label: tx('Needs'), prio: 2, sort: 'needs', w: 250, html: true, cell: needsCell },
    { key: 'due', label: tx('Total due'), prio: 2, sort: 'due', num: true, w: 130, html: true, cell: dueCell },
    { key: 'oldest', label: tx('Oldest due'), prio: 3, sort: 'oldest', w: 220, html: true, cell: bkDuesOldestCell },
    { key: 'act', label: ' ', prio: 1, pin: 'end', w: 170, html: true, cell: actCell }
  ];
}
/** FX1: a party's foreign balance beside the books' figure — "USD 1,000 · ₹83,250" (the server's `foreign[]`, after b392; nothing for a party with none) */
function bkDuesForeign(party) {
  return (party.foreign || [])
    .filter(function (item) {
      return Number(item.balance_minor);
    })
    .map(function (item) {
      return (
        ' <span data-b="foreign" data-testid="dues-fx-' +
        esc(party.party_id) +
        '-' +
        esc(item.currency) +
        '" style="color:var(--grey)">· ' +
        esc(bkMoney(Math.abs(Number(item.balance_minor)), item.currency)) +
        '</span>'
      );
    })
    .join('');
}
/** the oldest late bucket the party has money in, else "Current" when all it owes is not yet due — the server's follow_up, in the words of BK_FOLLOW ('' when the row carries none) */
function bkDuesAge(party) {
  var follow = party.follow_up;
  if (!follow) return '';
  if (follow.worst) return bkFollowWord(follow.worst);
  return Number(follow.not_due) ? bkFollowWord('not_due') : '';
}
/** the money button's word on a Dues row */
function bkDuesVerb(party, receivable) {
  return bkDuesAdvance(party) ? 'Get back' : receivable && Number(party.balance_minor) < 0 ? 'Adjust' : receivable ? 'Receive' : 'Pay';
}
/** the buttons on a Dues row: Receive (or Pay) opens the ONE unit — an ADVANCE row says what it does: "Get back" (paid ahead to a supplier) or "Adjust" (a customer's advance), never "Pay" (M167); Remind (only on what is owed to you) messages the oldest open bill */
function bkDuesActs(party) {
  var kind = bkPartyKind(party.party_id), id = esc(party.party_id), receivable = kind === 'customer';
  return (
    '<span data-cbsid="CMP042-P01"' + bkMountAttribute('CMP042') + ' style="display:inline-flex;gap:6px" onclick="event.stopPropagation()">' +
    (kind === 'supplier' ? bkOwedFlags(party.party_id) : '') +
    '<button data-cbsid="CMP042-B01"' + bkMountAttribute('CMP042') + ' type="button" class="cbl-tbtn" data-testid="dues-pay-' +
    id +
    '" onclick="event.stopPropagation();payOpen(\'' +
    kind +
    "','" +
    id +
    "'," +
    esc(JSON.stringify(String(party.name || ''))) +
    ')">' +
    esc(tx(bkDuesVerb(party, receivable))) +
    '</button>' +
    (receivable && (typeof bkMayRemind !== 'function' || bkMayRemind()) && !bkDuesCustomerCredit(party)
      ? '<button data-cbsid="CMP042-B03"' + bkMountAttribute('CMP042') + ' type="button" class="cbl-tbtn" data-testid="dues-remind-' +
        id +
        '" onclick="event.stopPropagation();bkRemind(\'' +
        id +
        '\',this)">' +
        esc(tx('Remind')) +
        '</button>'
      : '') +
    '</span>'
  );
}
/** 'customer' (you receive) or 'supplier' (you pay): the party's side from the one /dues read, else the control account that is open */
function bkPartyKind(pid, ctrl) {
  var d = BK.dues && BK.dues[pid],
    side = d ? bkDuesSide(d) : (BK_CTRL[ctrl] || {}).side || 'rcv';
  return side === 'pay' ? 'supplier' : 'customer';
}
/**
 * ⭐ REMIND (M28) — a MESSAGE on the oldest open bill's line, through CBThread (R02). Never a new chit kind, never a new route: the oldest open bill is
 * the engine's own (/payments/preview lists the party's open bills oldest-due first — the list the Pay unit shows), its line is the first live line of
 * that chit, and the words are the shopkeeper's to edit before they send. The send, the busy state and the outcome are CBThread's.
 */
async function bkRemindTarget(pid) {
  var reply = await api('booksPayPreview', { body: { party_id: pid, direction: 'in', amount_minor: 1, currency: bkCur(), allocate: 'oldest_first' } });
  /* ⭐ THE ONE DUE FIGURE (R73): due_minor is the bill net of the party's receipts on account too — what the Collections list and the Cash view
     show; open_minor (what a payment may still be allocated to) is the Pay unit's figure and stands in only on an older server */
  var dueOf = function (item) {
    return Number(item.due_minor != null ? item.due_minor : item.open_minor);
  };
  var bill = ((reply && reply.proposal) || []).filter(function (item) {
    return dueOf(item) > 0 && !item.disputed;
  })[0];
  if (!bill) return bkRemindNone(reply, dueOf);
  bill = Object.assign({}, bill, { due_minor: dueOf(bill) });
  var isChit = cbIsChitId(bill.against_ref); /* INV-new-1: a bill typed, keyed or moved in has no chit, so no chit read and no thread */
  var chit = isChit ? await bkRemindChit(bill.against_ref) : { line: null, acts: null };
  var reach = await bkRemindReach(pid);
  return { party_id: pid, chit_id: isChit ? bill.against_ref : '', line_id: chit.line, actions: chit.acts, bill: bill, currency: reply.currency, party: (reply.party && reply.party.name) || '', reach: reach.reach, phone: reach.phone };
}
/** nothing to ask for: when money paid ahead covers the open bills that is said, else the press says there is no open bill */
function bkRemindNone(reply, dueOf) {
  var covered = ((reply && reply.proposal) || []).some(function (item) { return !item.disputed && Number(item.open_minor) > 0 && dueOf(item) <= 0; });
  if (!covered) throw new Error('nothing open');
  toast(tx('Paid ahead covers this bill.'));
  return null;
}
/** the chit behind a bill: its actions and its first live line; a failed read says so once and the reminder goes without them */
async function bkRemindChit(chitId) {
  try {
    var chitReply = await api('chit', { params: { id: chitId } });
    var liveLines = ((chitReply && chitReply.live_set) || []).filter(function (e) { return e && !e.removed && e.line_id; });
    return { acts: chitReply && chitReply.actions, line: liveLines.length ? liveLines[0].line_id : null };
  } catch (failure) {
    bkFailedRead('bill-line', failure, tx("Could not read the bill's details, so the reminder goes without them."), {});
    return { line: null, acts: null };
  }
}
/** { reach, phone }: can the reminder reach anyone? a party with no phone, no e-mail and not on the network is told the truth (reach null = not known: the old words stand); phone = the number to ring, '' when none */
async function bkRemindReach(pid) {
  try {
    var rec = await api('crmParty', { params: { id: pid } });
    return rec ? { reach: !!(rec.phone || rec.email || rec.on_chitbridge), phone: rec.phone || '' } : { reach: null, phone: '' };
  } catch (failure) {
    bkFailedRead('remind-reach', failure, tx('Could not check whether they can be reached.'), {});
    return { reach: null, phone: '' };
  }
}
var bkRemindBtnId = null; /** FIN-171: the testid of the Remind button that opened the box; Esc and Close both come to bkRemindClose and put the focus back on it */
function bkRemindClose() {
  closeModal();
  var press = bkRemindBtnId && document.querySelector('[data-testid="' + bkRemindBtnId + '"]'); if (press) press.focus({ preventScroll: true });
}
if (typeof CBSheetKeys !== 'undefined') CBSheetKeys.exitWhen('remind_thread', bkRemindClose, function () { return !!document.getElementById('remind_thread'); });
var bkMayRemind = () => typeof CBBooksActing === 'undefined' || CBBooksActing.mayCall('/api/crm/parties/:id/interactions', 'POST'); /* a reminder is recorded on the client's party: a firm's seat may not */
function bkRemind(pid, btn) {
  bkRemindBtnId = (btn && btn.getAttribute && btn.getAttribute('data-testid')) || bkRemindBtnId;
  if (typeof CBThread === 'undefined' || !CBThread) {
    toast(tx('Could not open the reminder'));
    return;
  }
  return CBAction.run(
    btn || null,
    function () {
      return bkRemindTarget(pid);
    },
    { key: 'remind:' + pid, failed: tx('No open bill to remind about'), outcome: bkRemindOpen }
  );
}
/** the reminder's words: a bill with a number says "bill INV-0042", one without says "your bill of 13 Dec 2026" (never "bill Bill of …"); the due or was-due verb follows the day */
function bkRemindWords(name, bill, currency, late) {
  var number = bill.bill_no || (bill.against_ref && !cbIsRawId(bill.against_ref) ? bill.against_ref : '');
  var what = number ? txf('bill {no}', { no: number }) : txf('your bill of {date}', { date: shopDay(bill.due_date, 'full') });
  return txf(
    late ? 'Hello {name}, a reminder: {what} for {amt} was due on {date}. Please pay when you can.' : 'Hello {name}, a reminder: {what} for {amt} is due on {date}. Please pay by then.',
    { name: name, what: what, amt: bkMoney(bill.due_minor, currency), date: shopDay(bill.due_date, 'full') }
  );
}
var bkRemindPlainLoad = null;
/** the window of a bill with no thread is its own file (cap-books-remind.js), loaded the first time it is needed */
function bkRemindPlainFile() {
  if (typeof bkRemindPlain === 'function') return Promise.resolve();
  bkRemindPlainLoad = bkRemindPlainLoad || new Promise(function (loaded, failed) {
    var script = document.createElement('script');
    script.src = '/app/cap-books-remind.js';
    script.onload = function () { loaded(); };
    script.onerror = function () { bkRemindPlainLoad = null; failed(new Error('not loaded')); };
    document.head.appendChild(script);
  });
  return bkRemindPlainLoad;
}
/* open the reminder thread for one bill with the reminder words already written */
function bkRemindOpen(target) {
  if (!target) return; /* nothing to ask for, and that was said */
  var name = target.party || '';
  /* R73: a bill not yet late IS due, not WAS due — the day decides the sentence (bkToday: the shop's day, never UTC) */
  var late = !!(target.bill.due_date && target.bill.due_date < bkToday());
  var text = bkRemindWords(name, target.bill, target.currency, late);
  if (!target.chit_id) return bkRemindPlainFile().then(function () { bkRemindPlain(target, text); }, function () { toast(tx('Could not open the reminder')); });
  /* where-used: out-of-scope the mount is bkDialogMount(n): the host screen's own code plus -U2n, so it cannot be one literal */
  ui.dialog({
    mount: bkDialogMount(4),
    pop: 'POP094',
    titleText: tx('Remind') + ' · ' + name,
    titleTestid: 'remind_title',
    body:
      '<div data-testid="remind_for" style="font-size:var(--fs-1);margin-bottom:8px">' +
      esc(bkBillNo(target.bill.bill_no, target.bill.against_ref, target.bill.due_date) + ' · ' + bkMoney(target.bill.due_minor, target.currency) + ' · ' + bkDate(target.bill.due_date)) +
      '</div>' +
      '<div id="remind_thread" data-testid="remind_thread"></div>',
    footerHtml: '<button data-cbsid="CMP005-B01"' + bkMountAttribute('CMP005') + ' onclick="bkRemindClose()">' + tx('Close') + '</button>'
  });
  CBThread.mount('remind_thread', {
    chit_id: target.chit_id,
    line_id: target.line_id || undefined,
    actions: target.actions || undefined,
    text: text,
    party: name,
    no_channel: target.reach === false,
    channel: 'external',
    thread_type: 'external',
    context: { host: 'dues', source: 'remind' }
  });
}
var BK_STANDING = { paid: 'Paid', part: 'Part paid', unpaid: 'Unpaid' };
/** the two things a reviewer and the books say about an open bill, beside Pay (W15-96): the auditor's hold (the Day book's mark) and "No tax invoice" (the Day book's evidence flag) — both the server's, on the bill's row */
function bkBillFlags(row) {
  var out = '',
    mark = row && row.mark;
  if (mark && (mark.class === 'hold' || mark.kind === 'on_hold'))
    out += ' <span class="optchip" data-b="mark-hold" style="color:var(--warn-2)">‖ ' + esc(tx('On hold')) + '</span>';
  if (row && row.evidence_flag === 'no_tax_invoice') out += ' <span class="optchip" data-b="no-tax-invoice" style="color:var(--warn-2)">⚠ ' + esc(tx('No tax invoice')) + '</span>';
  return out;
}
/** the flags of every open bill of a party, once, for its row's Pay (shown after its bills have been opened — a list does not read every party's bills) */
function bkOwedFlags(pid) {
  var rows = (BK.owed[pid] && BK.owed[pid].proposal) || [],
    held = rows.some(function (row) {
      return row.mark && (row.mark.class === 'hold' || row.mark.kind === 'on_hold');
    }),
    flagged = rows.some(function (row) {
      return row.evidence_flag === 'no_tax_invoice';
    });
  return bkBillFlags({ mark: held ? { class: 'hold' } : null, evidence_flag: flagged ? 'no_tax_invoice' : null });
}
/**
 * ⭐ W15-107 · THE BILLS OF A PARTY, as a sub-table the server pages (GET /party/:id/bills — open bills first, newest first, a page of 25, paid only when asked for).
 * Columns: Date · Bill · Due date · Days overdue · Status · Amount · Still owed · Reviewed. Every figure, the days late and the band are the SERVER's (the one ageing); the Reviewed cell is the
 * Day book's own mark (CBMark acc.audit — never a second mark), the hold and "No tax invoice" flags sit under the bill number (W15-96).
 * `list` is the table that asked (it paints again when each read lands). Shared by Dues and the CRM's Customers and Suppliers (app.html), so a party's bills read the same wherever its row opens.
 * State per party in BK.pb[pid]: { q: { state, band, sort, dir, page }, ans, busy }. A press (state · band · sort · page) sets q and reads again; nothing is filtered or counted here.
 */
var BK_PB_LIMIT = 25;
var BK_PB_TABS = [
  ['needs', 'Needs you'],
  ['open', 'Open'],
  ['all', 'All']
];
function bkPbOf(pid, list) {
  BK.pb = BK.pb || {};
  if (!BK.pb[pid]) BK.pb[pid] = { q: { tab: 'needs', paid: false, why: (list || 'dues') === 'dues' && typeof bkNeedPressed === 'function' ? bkNeedPressed() : '', band: '', sort: 'date', dir: 'desc', page: 1 }, ans: null, busy: false, list: list || 'dues' }; /* a party opened while a reason chip is pressed starts on that reason */
  if (list) BK.pb[pid].list = list;
  return BK.pb[pid];
}
/** what the bills read asks the server for one party: the tab, the why and band filters, the page and — off the Needs tab — the sort */
function bkPbRequest(pid, question) {
  var request = { side: bkPartyKind(pid), tab: question.tab, why: question.why || undefined, band: question.band || undefined, page: question.page, limit: BK_PB_LIMIT, pattern: bkPartyKind(pid) === 'customer' ? '1' : undefined }; /* Journey 12: how this customer pays (the api's lib/books-pay-pattern; a supplier's is never asked) */
  if (question.tab === 'all' && question.paid) request.state = 'paid';
  if (question.tab !== 'needs') {
    request.sort = question.sort;
    request.dir = question.dir;
  }
  return request;
}
/** the auditor's marks that arrived with a bills read join the mark control (the owner sees the chip, never sets one) */
function bkPbIngestMarks(reply) {
  var marks = bkMarkControl();
  if (marks && reply && reply.mark_actions)
    marks.ingest(
      (reply.bills || []).map(function (row) {
        return { entry_id: row.entry_id, mark: row.mark };
      }),
      { mark_actions: reply.mark_actions }
    );
}
/** read the bills of one party once at a time (a read already out wins), keep the answer on the party's state and refresh the list that shows it */
async function bkPbRead(pid) {
  var pbState = bkPbOf(pid);
  if (pbState.busy) return;
  pbState.busy = true;
  try {
    var reply = await api('booksPartyBills', { params: { id: pid }, query: bkPbRequest(pid, pbState.q) });
    bkPbIngestMarks(reply);
    pbState.ans = reply;
  } catch (failure) {
    pbState.ans = bkFailedRead('bills', failure, tx('The bills could not be read'), { bills: [] }); /* the row says the same words, stamped with the code */
  }
  pbState.busy = false;
  var listApi = CBList.get(pbState.list);
  if (listApi) listApi.refresh();
}
/** a press on the bills of party `pid`: set one part of the question and read again (a new tab, band or sort goes back to page 1); `later` = the answer is dropped and the pane reads when it is next drawn (a header chip moves many parties at once) */
function bkPbSet(pid, patch, keepPage, later) {
  var pane = bkPbOf(pid);
  Object.keys(patch).forEach(function (key) {
    pane.q[key] = patch[key];
  });
  if (!keepPage) pane.q.page = 1;
  pane.ans = later ? null : pane.ans && Object.assign({}, pane.ans, { stale: true });
  if (!later) bkPbRead(pid);
}
function bkPbHost(el) {
  var host = el && el.closest && el.closest('[data-pb]');
  return host ? host.getAttribute('data-pb') : null;
}
/** a press on a band, tab, paid, why or page control of a party's bills: set that one part of the question and read again */
function bkPbPress(el) {
  var pid = bkPbHost(el),
    action = el.getAttribute('data-pb-act'),
    value = el.getAttribute('data-pb-val'),
    pbState = pid && bkPbOf(pid);
  if (!pbState) return;
  if (action === 'band') bkPbSet(pid, { band: pbState.q.band === value ? '' : value });
  else if (action === 'tab') bkPbSet(pid, { tab: value, paid: false, why: '', band: '' });
  else if (action === 'paid') bkPbSet(pid, { paid: !pbState.q.paid });
  else if (action === 'why') bkPbSet(pid, { why: '' });
  else if (action === 'page') bkPbSet(pid, { page: Math.max(1, pbState.q.page + Number(value)) }, true);
}
function bkPbSort(key) {
  var pid = bkPbHost(window.event && window.event.target),
    s = pid && bkPbOf(pid);
  if (!s) return;
  var wide = key === 'date' || key === 'amount' || key === 'owed' || key === 'days';
  bkPbSet(pid, { sort: key, dir: s.q.sort === key ? (s.q.dir === 'desc' ? 'asc' : 'desc') : wide ? 'desc' : 'asc' });
}
/**
 * ⭐ W15-115 · ONE ACTION A BILL — the why-chip says why the bill needs you, the button does the one thing that fixes it: Attach (a tax invoice) · Release (a hold) · Answer (a query or a dispute) · Pay / Receive · Set terms.
 * Nothing posts by itself: Attach opens the file picker, Release asks first (W15-113), Pay opens the pay sheet, Answer opens the mark's sheet or the bill.
 */
function bkNeedAction(pid, row, kind) {
  var word = row.action === 'pay' ? (kind === 'customer' ? 'Receive' : 'Pay') : BK_NEED[row.why] ? BK_NEED[row.why][1] : '';
  if (!word) return '';
  if (row.action === 'terms') return bkSetTermsLink(pid);
  if (row.action === 'attach' && !row.chit_id) return '';
  return '<button type="button" class="cbl-tbtn bk-act" data-cbsid="CMP038-B01"' + bkMountAttribute('CMP038') + ' data-b="need-act-' + esc(row.action) + '" data-testid="bill-act-' + esc(row.ref) + '" onclick="event.stopPropagation();bkNeedDo(\'' + escJs(pid) + "','" + escJs(row.ref) + '\',this)">' + esc(tx(word)) + '</button>';
}
/** Attach: pick the file for the bill's chit; a held bill then offers its release, any other reads again (nothing posts by itself) */
async function bkNeedAttach(pid, row) {
  try {
    var added = await cbAttachPick(JSON.stringify({ chit_id: row.chit_id }));
    if (!added) return;
  } catch (failure) {
    bkQuiet('need-attach', failure);
    return;
  }
  var held = row.mark && (row.mark.class === 'hold' || row.mark.kind === 'on_hold');
  delete BK.owed[pid];
  if (held && bkMarkControl() && row.entry_id) bkAskRelease(pid, row);
  else bkPbSet(pid, {}, true);
}
/** Answer: a bill with a query opens the mark's sheet; any other opens the bill's own sheet */
function bkNeedAnswer(row, button) {
  var marks = bkMarkControl();
  if (marks && row.entry_id && row.reasons.indexOf('query') >= 0) marks.sheet(row.entry_id, { opener: button, title: bkBillTitle(row) });
  else if (row.chit_id && typeof openChitSheet === 'function') openChitSheet(row.chit_id);
}
/** the bill row (from the party's needs-you answer) a button was pressed on; undefined when it is gone */
function bkNeedRowOf(pid, ref) {
  var pbState = bkPbOf(pid);
  return ((pbState.ans && pbState.ans.bills) || []).filter(function (item) {
    return item.ref === ref;
  })[0];
}
/** Pay on a needs-you bill: the payment sheet, with the party's name for pages that load no party list */
function bkNeedPay(pid) {
  var party = BK.dues && BK.dues[pid];
  payOpen(bkPartyKind(pid), pid, String((party && party.name) || ''));
}
/** the one action a bill's button does: Pay · Attach · Release · Answer (the row's own `action`) */
async function bkNeedDo(pid, ref, button) {
  var row = bkNeedRowOf(pid, ref);
  if (!row) return;
  if (row.action === 'pay') bkNeedPay(pid);
  else if (row.action === 'attach') await bkNeedAttach(pid, row);
  else if (row.action === 'release') bkAskRelease(pid, row);
  else if (row.action === 'answer') bkNeedAnswer(row, button);
}
function bkBillTitle(row) {
  var number = bkMarkedNo(row);
  return [number && !cbIsRawId(number) ? number : '', row.date ? bkDate(row.date) : '', bkDoubledWords(row)].filter(Boolean).join(' · ');
}
/** who holds a bill and since when, from the hold's own fields (mark.by_name, mark.at); says nothing about an attachment */
function bkHeldBy(m) {
  m = m || {};
  var who = m.by_name || tx('someone else');
  return m.at ? txf('Held by {who} on {date}. Ask them to release it.', { who: who, date: bkDate(m.at) }) : txf('Held by {who}. Ask them to release it.', { who: who });
}
/** W15-113: a tax invoice is attached to a held bill → offer to release the hold; the owner confirms, nothing releases by itself */
function bkAskRelease(pid, row) {
  var marks = bkMarkControl();
  /* the hold is the AUDITOR's mark (api lib/mark-adopters: only grant:auditor sets): an owner who may not set one is told, not offered a button that would be refused */
  if (marks && row.entry_id && !marks.mayCheck(row.entry_id)) {
    if (typeof toast === 'function') toast(bkHeldBy(row.mark)); /* whoever set the hold releases it (DECISIONS 16 Nov); the owner's override is FIN-126 */
    return bkPbSet(pid, {}, true);
  }
  if (!marks || !row.entry_id || typeof CBConfirm !== 'function') return bkPbSet(pid, {}, true);
  CBConfirm(
    tx('Release the hold?'),
    '<p data-testid="release-body">' + esc(txf('{bill} is on hold. Take it off hold now?', { bill: bkBillTitle(row) })) + '</p>',
    tx('Release'),
    function () {
      return marks.set(row.entry_id, 'clear', '', null).then(function () {
        bkPbSet(pid, {}, true);
        return booksDuesLoad(true);
      });
    },
    false,
    function () {
      bkPbSet(pid, {}, true);
    }
  );
}
/** the strip over a party's bills: the three tabs with the server's counts (Paid a filter inside All), the age bands it counted and the on-account line */
function bkPbStripHTML(pbState, answer, currency) {
  var moneyOf = function (v) {
    return esc(bkMoney(Number(v), currency));
  };
  var counts = answer.counts || {},
    on = pbState.q.tab;
  /* the three tabs, the server's counts: Needs you (the default) · Open · All; Paid is answer filter inside All */
  var tabs = BK_PB_TABS.map(function (item) {
    var n = counts[item[0]];
    return (
      '<button type="button" class="cbl-nchip" data-cbsid="CMP036-K01"' + bkMountAttribute('CMP036') + ' data-b="tab-' + item[0] + '" data-testid="bills-tab-' + item[0] + '" data-pb-act="tab" data-pb-val="' + item[0] + '" aria-pressed="' + (on === item[0]) + '" onclick="bkPbPress(this)">' +
      esc(tx(item[1])) + (n != null ? ' <b>' + esc(String(n)) + '</b>' : '') + '</button>'
    );
  }).join('');
  if (on === 'all' && counts.paid != null)
    tabs += '<button type="button" class="cbl-nchip" data-cbsid="CMP033-B01" data-b="paid-filter" data-pb-act="paid" aria-pressed="' + !!pbState.q.paid + '" onclick="bkPbPress(this)">' + esc(tx('Paid')) + ' ' + esc(String(counts.paid)) + (pbState.q.paid ? ' ✕' : '') + '</button>';
  if (pbState.q.why)
    tabs += '<button type="button" class="cbl-nchip" data-cbsid="CMP033-B01" data-b="why-filter" data-pb-act="why" aria-pressed="true" onclick="bkPbPress(this)">' + esc(tx(BK_NEED[pbState.q.why][0])) + ' ✕</button>';
  /* the age bands the server counted (the one ageing): each answer chip that filters the bills below to that band; two to answer row on answer phone */
  var bands =
    on === 'needs'
      ? ''
      : BK_FOLLOW.filter(function (item) {
          return Number((answer.bands || {})[item[0]]) > 0;
        })
          .map(function (item) {
            var pressed = pbState.q.band === item[0],
              word = bkFollowWord(item[0]),
              cut = word.indexOf(' ') > 0 ? [word.slice(0, word.indexOf(' ')), word.slice(word.indexOf(' '))] : [word, ''];
            return (
              '<button type="button" class="cbl-nchip bk-band" data-cbsid="CMP033-B01" data-b="band-' + item[0] + '" data-pb-act="band" data-pb-val="' + item[0] + '" aria-pressed="' + pressed + '" onclick="bkPbPress(this)">' +
              esc(cut[0]) + '<span class="bk-bw">' + esc(cut[1]) + '</span> <b>' + moneyOf(answer.bands[item[0]]) + '</b>' + (pressed ? ' ✕' : '') + '</button>'
            );
          })
          .join('');
  /* the on-account line under the bills strip (net-gross sweep #3): the row above says the party's balance; the list adds up to "Still owed" only, so with money on account BOTH figures are said, from the server */ var onAccountOf = function (answer, currency) { const owedSaid = Number(answer.on_account_minor) > 0 && answer.owed_minor != null ? '<span data-b="owed-total">' + esc(txf('Still owed {amt} on these bills', { amt: bkMoney(answer.owed_minor, currency) })) + '</span> ' : ''; return Number(answer.on_account_minor) > 0 ? owedSaid + '<span data-b="on-account">' + esc(txf('{amt} on account, counted against the oldest bills', { amt: bkMoney(answer.on_account_minor, currency) })) + '</span>' : ''; };
  var onAccount = onAccountOf(answer, currency);
  return '<div class="cbl-nstrip" data-b="tab-strip">' + tabs + '</div>' + (bands || onAccount ? '<div class="cbl-nstrip bk-bands" data-b="band-strip">' + bands + onAccount + '</div>' : '');
}
/** the columns of a party's bills table, one list (the tab decides which are drawn): key, label, width, sort, the line it takes on a phone card, and its cell */
function bkPbColumns(pid, on, currency) {
  var grey = 'color:var(--grey);font-size:var(--fs-1)',
    kind = bkPartyKind(pid),
    moneyOf = function (v) {
      return esc(bkMoney(Number(v), currency));
    };
  var marks = bkMarkControl();
  /* the columns, one list: answer column the tab does not need is not drawn (Amount is the bill as it was: it says nothing more than Still owed until answer bill is part paid, so only All shows it).
     ln = the line answer phone card puts it on (1 · 2 · 0 = left off answer phone); end = pushed to the right of its line */
  var sortable = on !== 'needs';
  var spec = [
    { k: 'date', label: 'Date', w: 92, sort: sortable, ln: 1, cell: function (row) { return esc(bkDate(row.date)); } },
    { k: 'bill', label: docWordOfSide(kind), w: 104, sort: sortable, ln: 1, /* FW-43: a floor, so Date and Bill never print on one another when the side panel narrows the grid */ cell: function (row, index) { return bkBillPart({ ref: bkMarkedNo(row), chit_id: row.chit_id } /* bkBillPart hides a raw id */, 'bills-' + pid + '-' + index, true) + (typeof bkTwinCell === 'function' ? bkTwinCell(pid, row, bkPbOf(pid), currency) : bkDoubledWords(row) ? ' <small data-testid="bills-doubled">' + esc(bkDoubledWords(row)) + '</small>' : ''); } },
    { k: 'status', label: on === 'needs' ? 'Why' : 'Status', w: 200, ln: 1, cell: function (row) { return bkBillStatus(row, on); } },
    { k: 'due', label: 'Due date', w: 104, sort: sortable, ln: 2, cell: function (row) { return row.no_terms && row.status !== 'paid' ? '<span data-b="no-due-date" style="color:var(--grey)">' + esc(tx('No terms set')) + '</span>' : row.due_date ? esc(bkDate(row.due_date)) : '—'; } },
    { k: 'days', label: 'Days late', w: 96, r: true, sort: sortable, ln: 2, cell: function (row) { return row.status === 'paid' ? '—' : row.days_overdue == null ? (row.no_terms ? '—' : esc(tx('not due'))) : row.days_overdue === 0 ? esc(tx('due today')) : esc(String(row.days_overdue)); } },
    { k: 'amount', label: 'Amount', w: 100, r: true, sort: sortable, ln: 0, only: 'all', cell: function (row) { return moneyOf(row.amount_minor); } },
    { k: 'owed', label: 'Still owed', w: 104, r: true, sort: sortable, ln: 2, end: true, cell: function (row) { return row.owed_minor == null ? '<span style="' + grey + '">—</span>' : '<b data-b="owed">' + moneyOf(row.owed_minor) + '</b>' + bkFromAccountHTML(row.from_account_minor, currency); } },
    {
      k: 'reviewed', label: 'Reviewed', w: 150, ln: 0, /* FW-43: wide enough for its chips ("Question from…" was cut at the right edge) */
      cell: function (row) {
        var held = row.mark && (row.mark.class === 'hold' || row.mark.kind === 'on_hold'); /* answer hold is said ONCE, in Status; Reviewed holds the tick (and answer query) only */
        return !held && marks && row.entry_id && marks.row(row.entry_id) ? marks.chip(row.entry_id) : '<span style="' + grey + '">—</span>';
      }
    },
    { k: 'act', label: ' ', w: 96, ln: 1, end: true, cell: function (row) { return bkNeedAction(pid, row, kind); } }
  ].filter(function (col) {
    return !col.only || col.only === on;
  });
  return spec;
}
/** the table of a party's bills: the columns this tab needs, one row a bill, the server's sort */
function bkPbTableHTML(pid, pbState, answer, currency) { /* unsaved-exempt: a read-only table of bills; its one tick marks a bill reviewed and is sent by that press itself (bkMarkControl), so nothing typed waits for a Save */
  var on = pbState.q.tab,
    spec = bkPbColumns(pid, on, currency);
  var table = CBList.nextTable({
    id: 'bills-' + pid,
    sort: { k: pbState.q.sort, dir: pbState.q.dir },
    act: 'bkPbSort',
    empty: tx(on === 'needs' ? 'Nothing here needs you' : on === 'open' ? 'No open bills' : 'No bills here'),
    cols: spec.map(function (col) {
      return { k: col.k, label: tx(col.label), w: col.w, r: col.r, sort: col.sort, ln: col.ln, end: col.end };
    }),
    rows: (answer.bills || []).map(function (row, index) {
      return spec.map(function (col) {
        return col.cell(row, index);
      });
    })
  });
  return table;
}
/** the page line under a party's bills (Previous · Page n of m · Next); nothing when everything fits one page */
function bkPbPagerHTML(pid, pbState, answer) {
  var pages = Math.max(1, Math.ceil(Number(answer.total || 0) / BK_PB_LIMIT)), /* sum-ok: a page count of parties, no money */
    pager = '';
  if (pages > 1) {
    var press = function (side, label, off, step) {
      return '<button type="button" data-cbsid="CMP037-' + (side === 'prev' ? 'B06' : 'B07') + '" class="act quiet cbl-pgbtn" data-testid="bills-' + side + '-' + esc(pid) + '" data-pb-act="page" data-pb-val="' + step + '" onclick="bkPbPress(this)"' + (off ? ' disabled' : '') + '>' + (side === 'prev' ? '‹ ' + esc(label) : esc(label) + ' ›') + '</button>';
    };
    pager =
      '<div class="cbl-nstrip" data-b="bills-pager">' + press('prev', tx('Previous'), pbState.q.page <= 1, -1) + press('next', tx('Next'), pbState.q.page >= pages, 1) +
      '<span>' + esc(txf('Page {n} of {m}', { n: pbState.q.page, m: pages })) + '</span></div>';
  }
  return pager;
}
/** a party's bills as the Needs you · Open · All tabs: the server's counts, bands and one table (shared by Dues and the CRM party panes) */
function bkPartyBillsHTML(pid, list, currency) {
  var pbState = bkPbOf(pid, list),
    grey = 'color:var(--grey);font-size:var(--fs-1)';
  if (!pbState.ans) {
    bkPbRead(pid);
    return '<div style="' + grey + '">' + esc(tx('Reading the bills…')) + '</div>';
  }
  var answer = pbState.ans;
  if (answer.failed) return '<div style="' + grey + '">' + esc(tx('The bills could not be read')) + '</div>';
  var counts = answer.counts || {},
    on = pbState.q.tab;
  /* the clean bills fold into one line (W15-115): "✓ 130 bills in order" — pressed, they open on the Open tab */
  var fold =
    on === 'needs' && Number(counts.in_order) > 0
      ? '<div class="cbl-nstrip" data-b="in-order"><button type="button" class="cbl-nchip" data-cbsid="CMP033-B01" data-testid="bills-in-order" data-pb-act="tab" data-pb-val="open" onclick="bkPbPress(this)">✓ ' + esc(txn('{count} bill in order', '{count} bills in order', Number(counts.in_order))) + ' ▸</button></div>'
      : '';
  return '<div data-pb="' + esc(pid) + '"' + (answer.stale ? ' aria-busy="true" style="opacity:.6"' : '') + '>' + (typeof bkPayPatternOne === 'function' ? bkPayPatternOne(answer.pattern) : '') + bkPbStripHTML(pbState, answer, currency) + '<div class="bk-tabwrap">' + bkPbTableHTML(pid, pbState, answer, currency) + '</div>' + fold + bkPbPagerHTML(pid, pbState, answer) + '</div>';
}
/** no terms = no due date: the link goes to the ONE terms editor (CB Finance › Terms) — never a second one here */
function bkSetTermsLink(pid) {
  /* FIN-127: ONE "Set terms" a row (the Due date cell says "No terms set"). A plain press opens the party's terms in a side panel over this list; Ctrl / middle-click is the link's own: a new tab on the same editor. */
  var href = '/finance.html#terms' + (pid ? '/party/' + encodeURIComponent(pid) : '');
  return '<a data-b="set-terms" data-cbsid="CMP044-C02" href="' + esc(href) + '"' + (pid ? ' data-pid="' + esc(pid) + '" onclick="return bkTermsPanelOpen(event,this)"' : ' onclick="event.stopPropagation()"') + '>' + esc(tx('Set terms')) + '</a>';
}
var BK_TERMS_PANEL = { link: null, pid: null };
/** FIN-127: the ONE terms editor (CB Finance › Terms, ?panel=1: its party sheet alone) in a panel over the list; the list, its filters and its scroll stay where they are; Esc or Close returns to the same row */
function bkTermsPanelOpen(event, link) {
  event.stopPropagation();
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.button > 0) return true; /* the browser opens the new tab */
  event.preventDefault();
  bkTermsPanelClose(true);
  BK_TERMS_PANEL.link = link;
  BK_TERMS_PANEL.pid = link.getAttribute('data-pid');
  var panel = document.createElement('aside');
  panel.id = 'bk_terms_panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', tx('Party terms'));
  panel.setAttribute('data-testid', 'bk-terms-panel');
  panel.style.cssText = 'position:fixed;inset-block:0;inset-inline-end:0;width:min(480px,100vw);z-index:60;background:var(--card,#fff);color:var(--ink,#1D1B16);border-inline-start:1px solid var(--line,#DDD6C6);display:flex;flex-direction:column';
  panel.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-bottom:1px solid var(--line,#DDD6C6)"><b>' + esc(tx('Party terms')) + '</b><button type="button" class="btn" data-testid="bk-terms-close" data-cbsid="CMP005-B01" onclick="bkTermsPanelClose()">' + esc(tx('Close')) + '</button></div>' +
    '<iframe title="' + esc(tx('Party terms')) + '" src="/finance.html#terms/party/' + encodeURIComponent(BK_TERMS_PANEL.pid) + '?panel=1" style="flex:1;border:0;width:100%"></iframe>';
  document.body.appendChild(panel);
  document.addEventListener('keydown', bkTermsPanelKey);
  var close = panel.querySelector('button');
  if (close) close.focus();
  return false;
}
function bkTermsPanelKey(event) {
  if (event.key === 'Escape') bkTermsPanelClose();
}
/** close the panel and put the focus back on the row's link (the row, not the top of the page) */
function bkTermsPanelClose(quiet) {
  var panel = document.getElementById('bk_terms_panel');
  if (panel) panel.remove();
  document.removeEventListener('keydown', bkTermsPanelKey);
  var link = BK_TERMS_PANEL.link;
  BK_TERMS_PANEL.link = null;
  if (!quiet && link) {
    var back = document.body.contains(link) ? link : document.querySelector('a[data-b="set-terms"][data-pid="' + BK_TERMS_PANEL.pid + '"]');
    if (back) back.focus({ preventScroll: true });
  }
}
/** the terms editor in the panel says a save landed (or Esc was pressed inside it): the bills of that party are read again so every row re-ages from the new due dates at once */
window.addEventListener('message', function (event) {
  var data = event.data;
  if (event.origin !== location.origin || !data || data.cb !== 'terms-panel' || !document.getElementById('bk_terms_panel')) return;
  var pid = BK_TERMS_PANEL.pid;
  if (data.what === 'saved' && pid) {
    var open = bkPbOf(pid);
    open.ans = open.ans && Object.assign({}, open.ans, { stale: true });
    bkPbRead(pid);
    booksDuesLoad(true);
  }
  if (data.what === 'close' || data.what === 'saved') bkTermsPanelClose();
});
/** the ONE chip of a held bill with no tax invoice: the hold and its reason inside it, who and when on hover, a press opens the mark's sheet */
function bkBillHoldChip(row, markRow, warn) {
  var heldBy = [markRow.by_name, markRow.at ? bkDate(markRow.at) : ''].filter(Boolean).join(' · ');
  var chipCode = 'CMP058-B02'; /* the Day book's mark chip code (cap-mark.js), held in a name so the census reads it on the element */
  return '<button type="button" class="optchip" data-cbsid="' + chipCode + '" data-mk="open" data-id="' + esc(row.entry_id) + '" data-class="hold" data-b="mark-hold" ' + warn + ' title="' + esc(heldBy) + '" aria-label="' + esc(tx('On hold') + ' · ' + tx('No tax invoice')) + '">‖ ' + esc(tx('On hold')) + ' · ' + esc(tx('no tax invoice')) + '</button>';
}
/** Status, said once: Paid · Part paid · Unpaid, then WHY the bill needs you in ONE chip — "On hold · no tax invoice" — with who and when on hover (the hold is a press that opens the mark's sheet). `tab` = the tab asking: the days late are a column, so "overdue" is a chip only on Needs you */
function bkBillStatus(row, onTab) {
  var markRow = row.mark,
    held = markRow && (markRow.class === 'hold' || markRow.kind === 'on_hold'),
    reasons = row.reasons || [],
    warn = 'style="color:var(--warn-2)"',
    parts = ['<span class="optchip" data-b="standing-' + row.status + '"' + (row.status === 'unpaid' ? '' : ' style="color:var(--grey)"') + '>' + esc(tx(BK_STANDING[row.status])) + '</span>'];
  if (reasons.indexOf('no_tax_invoice') >= 0 && held) {
    /* ONE chip (W15-113): the hold and its reason inside it; heldBy and when on hover, the press opens the mark's sheet */
    parts.push(bkBillHoldChip(row, markRow, warn));
  } else {
    reasons.forEach(function (reason) {
      if (reason === 'overdue' && (!row.overdue || onTab !== 'needs')) return; /* ACC-412: the api's one overdue flag (billBands.overdue; false for a no-terms bill); else the Days overdue column says it */ /* the Days overdue column already says it */
      if (reason === 'no_terms' && onTab !== 'needs') return; /* the Due date cell says it, with the link that fixes it */
      var word = { disputed: CB_SAID.dispute, query: '? Open query', held: '‖ On hold', overridden: 'Waits for the auditor', no_tax_invoice: '⚠ No tax invoice', no_terms: 'No terms', overdue: 'Late' }[reason] || 'needs a look';
      parts.push('<span class="optchip" data-b="why-' + reason + '" ' + warn + '>' + esc(tx(word)) + '</span>');
    });
    if (parts.length > 2) parts.splice(2, parts.length - 2, '<span class="optchip" data-b="why-more" title="' + esc(reasons.map(function (r) { return tx(BK_NEED[r] ? BK_NEED[r][0] : 'needs a look'); }).join(' · ')) + '">+' + (parts.length - 2) + '</span>'); /* one why-chip says the main reason; the rest are a count (the full list on hover) */
  }
  if (parts.length > 1 && row.status === 'unpaid') parts.shift(); /* "Unpaid" is every open bill: said only when nothing else is */
  return '<span class="bk-st" style="display:inline-flex;gap:4px;flex-wrap:nowrap">' + parts.join(' ') + '</span>';
}
/** the words under a Collections / Payables row, each from the server's row: no due date (aged from the bill date) · disputed · FIN-15b an advance not yet used against a bill (why the ages and the balance differ) */
function bkDuesNotes(party, currency) {
  var follow = party.follow_up || null,
    money = function (value) {
      return esc(bkMoney(Math.abs(Number(value)), currency));
    };
  return (
    (follow && Number(follow.no_terms_minor)
      ? '<span data-b="no-due-date">' + esc(txf('{amt} has no due date — aged from the bill date', { amt: bkMoney(Number(follow.no_terms_minor), currency) })) + '</span>'
      : '') +
    (party.disputed_minor ? '<span data-b="disputed">' + esc(tx(CB_SAID.dispute)) + ' <b>' + money(party.disputed_minor) + '</b></span>' : '') +
    (Number(party.advance_minor) > 0 ? '<span data-b="advance">' + esc(txf('{amt} paid in advance is not yet used against a bill', { amt: bkMoney(Number(party.advance_minor), currency) })) + '</span>' : '')
  );
}
/** its next level (W15-108): an info strip (the age bands — each one a filter —, what has no due date, what is disputed) and then the bills as a real sub-table under its own header. The bands and every figure are the server's (GET /party/:id/bills); `list` = the CBList key that asked (R76: Collections is 'fin-collect'; the bills read repaints THAT list) */
function bkDuesNext(party, currency, list) {
  var notes = bkDuesNotes(party, currency);
  return (
    '<div data-testid="dues-next-' + esc(party.party_id) + '">' +
    (notes ? '<div class="cbl-nstrip" data-b="dues-notes">' + notes + '</div>' : '') +
    bkPartyBillsHTML(party.party_id, list || 'dues', currency) +
    '</div>'
  );
}
/* the Dues tab: what parties owe you and what you owe, grouped by side */
/** how urgent a party is: what is late (most money first), then how many bills need it */
function bkNeedRank(p) {
  var n = p.needs || {};
  return (Number(n.overdue_minor) || 0) * 1000 + (Number(n.bills) || 0);
}
/** the answer's own sums for the page's side (receivables = customers, payables = suppliers; no side = both): { parties, bills, <reason>, overdue_minor } */
function bkNeedsSum(side) {
  var all = (BK.duesRaw && BK.duesRaw.needs) || {},
    keys = side === 'rcv' ? ['customer'] : side === 'pay' ? ['supplier'] : ['customer', 'supplier'],
    out = { parties: 0, bills: 0, overdue_minor: 0, overdue_sides: [] };
  BK_NEED_ORDER.forEach(function (kind) {
    out[kind] = 0;
  });
  keys.forEach(function (key) {
    var part = all[key];
    if (!part) return;
    if (Number(part.overdue) > 0) out.overdue_sides.push({ key: key, count: Number(part.overdue), minor: part.overdue_minor == null ? null : Number(part.overdue_minor) }); /* FW-35: each side's own overdue, kept apart */
    Object.keys(out).forEach(function (field) {
      if (field === 'overdue_sides') return;
      if (part[field] == null) {
        if (field === 'overdue_minor') out[field] = null;
      } else if (out[field] != null) out[field] += Number(part[field]);
    });
  });
  return out;
}
/** the rows of the Dues list from the one /dues read the page holds: the parties with a balance, on the page's own side (Receivables also holds the advances paid; Payables holds no one who owes you) */
function bkDuesRows(onlySide) {
  var open = ((BK.duesRaw && BK.duesRaw.parties) || [])
    .map(function (item) {
      return onlySide ? bkSideHalf(item, onlySide === 'rcv' ? 'customer' : 'supplier') : item;
    })
    .filter(function (item) {
      return Number(item.balance_minor);
    });
  if (onlySide)
    open = open.filter(function (item) {
      return onlySide === 'rcv' ? bkDuesSide(item) === 'rcv' || bkDuesAdvance(item) : bkDuesSide(item) === 'pay' && !bkDuesAdvance(item);
    });
  return open;
}
/** the server's whole-set head for one Dues group (GET /dues side_groups { rcv, adv, pay } → { count, total_minor }), or null: an older api, or a seat the figures are hidden from */
function bkDuesServerHead(key) {
  var heads = BK.duesRaw && BK.duesRaw.side_groups, head = heads && heads[key];
  if (heads && !('cadv' in heads)) return null; /* an older api: its To collect head still holds the customers paid ahead, so no server head is believed and the page's own rows say it (DUES-CREDIT-SIDE-1) */
  return head && typeof head.count === 'number' && typeof head.total_minor === 'number' ? head : null;
}
/** They owe you / You owe: one head each, the customers first, with the party count and the net beside it */
function bkDuesGroup(currency) {
  return {
    default: 'side',
    order: ['rcv', 'cadv', 'adv', 'pay'],
    by: function (p) {
      if (bkDuesAdvance(p)) return [tx('Advance paid'), 'adv'];
      if (bkDuesCustomerCredit(p)) return [tx('Customers paid ahead'), 'cadv'];
      var s = bkDuesSide(p);
      return [tx(s === 'rcv' ? 'To collect' : CB_SAID.youOwe), s];
    },
    /* the group line: how many parties, and what they owe in all — the server's whole-set head (side_groups); a narrowed list says "n of m parties" and no money */
    fig: function (rows, mode, key) {
      var head = bkDuesServerHead(key);
      if (head) return rows.length !== head.count ? txf('{n} of {m} parties', { n: rows.length, m: head.count }) : txn('{count} party', '{count} parties', head.count) + ' · ' + bkOwes(head.total_minor, currency) + (key === 'pay' ? bkDuesHeldWords(currency) : '');
      var sum = CBUiMoney.sumMinor(rows.map(function (item) { return item.balance_minor || 0; }), currency); /* each party's own balance in the page's currency; none → no figure (CUR-1 D0) */
      return txn('{count} party', '{count} parties', rows.length) + (sum == null ? '' : ' · ' + bkOwes(sum, currency)); /* an older api sends no side_groups: the page's own sum, as before */
    },
    headTid: function (k) {
      return 'dues-side-' + k;
    }
  };
}
/** the text a Dues row is found by: party no · name · the label · the balance as the shop writes it */
function bkDuesSearchText(party, currency) {
    return [
      party.party_no,
      party.name,
      bkPartyLabel(party.party_id, party.name),
      party.balance_minor ? bkPlainMinor(Math.abs(party.balance_minor), currency) : ''
    ].join(' ');
}
/** the Dues list's sorts: party no · name · total due · oldest due · needs */
function bkDuesSorts() {
  return [
    {
      key: 'party',
      label: tx('Party no'),
      cmp: function (left, right) {
        return String(left.party_no || '').localeCompare(String(right.party_no || ''), undefined, { numeric: true });
      }
    },
    {
      key: 'name',
      label: tx('Name'),
      cmp: function (left, right) {
        return String(left.name || '').localeCompare(String(right.name || ''));
      }
    },
    {
      key: 'due',
      label: tx('Total due'),
      cmp: bkSortBy(function (p) {
        return Math.abs(p.balance_minor || 0);
      }, true)
    },
    {
      key: 'oldest',
      label: tx('Oldest due'),
      cmp: function (left, right) {
        return String(left.oldest_due || '9999').localeCompare(String(right.oldest_due || '9999'));
      }
    },
    {
      key: 'needs',
      label: tx('Needs'),
      cmp: function (left, right) {
        return bkNeedRank(right) - bkNeedRank(left);
      }
    }
  ];
}
/** the Side filter (both sides on the full list; none on Receivables or Payables, which are one side) */
function bkDuesSideFilter(onlySide) {
  return (onlySide
    ? []
    : [
        {
          key: 'side',
          label: tx('Side'),
          all: tx('Both sides'),
          options: [
            { v: 'rcv', label: tx('To collect') },
            { v: 'pay', label: tx(CB_SAID.youOwe) }
          ],
          match: function (party, filterValue) {
            return filterValue === 'pay' ? bkDuesSide(party) === 'pay' && !bkDuesAdvance(party) : bkDuesSide(party) === 'rcv' || bkDuesAdvance(party);
          }
        }
      ]);
}
const bkDuesEmptyWord = (onlySide) => ({ rcv: 'Nobody owes you money', pay: 'You owe nobody' })[onlySide] || 'Nothing is due'; const bkDuesAskOf = (onlySide, more) => (onlySide === 'rcv' ? Object.assign({ pattern: '1' }, more) : more); const bkDuesPatternBox = (onlySide, body, reply) => onlySide === 'rcv' && typeof bkPayPatternMount === 'function' && bkPayPatternMount(body, reply); /* Journey 11: the Payment pattern box under the Receivables list, where cap-books-paypattern.js is loaded */
/** the Dues page's frame: the New-document door on a one-sided list (W-17: New sales invoice on Receivables, New bill on Payables, app/books-start.js), the needs head, the list's host */
function bkDuesFrameHTML(onlySide) {
  return '<div class="attn-col">' + (onlySide && typeof CBBooksStart !== 'undefined' ? CBBooksStart.docDoor(onlySide === 'rcv' ? 'sale_invoice' : 'supplier_bill', onlySide === 'rcv' ? 'receivables' : 'payables') : '') + '<div id="bk_needs_head"></div><div id="bkl_dues" data-testid="dues-list"></div></div>';
}
/** the Dues list: who owes what, their needs and the oldest due, from the one /dues read; onlySide 'rcv' | 'pay' (CB Accounts: Receivables / Payables) opens the same list on that side */
async function bkDues(body, onlySide) {
  try {
    var reply = await bkDuesPages(function (more) { return api('booksDues', { query: bkDuesAskOf(onlySide, more) }); });
    var currency = reply && reply.currency;
    await bkDuesHeldRead(reply, onlySide);
    bkDuesStore(reply);
    BK.duesSide = onlySide || null;
    body.innerHTML = bkDuesFrameHTML(onlySide);
    bkNeedsHead();
    CBList.mount(document.getElementById('bkl_dues'), {
      key: 'dues',
      t: tx,
      rows: function () { return bkDuesRows(BK.duesSide); },
      /* W15-116 / W15-117: ⚑ Needs you — the server's count of parties, the row's own needs, the most late first; Next › opens the next party */
      needs: bkDuesNeeds(),
      id: function (p) {
        return p.party_id;
      },
      defaultCols: 'top3', columns: bkDuesCols(currency),
      rowTid: function (p) {
        return 'dues-' + p.party_id;
      },
      /* They owe you / You owe: one head each, the customers first */
      group: bkDuesGroup(currency),
      search: function (p) {
        return bkDuesSearchText(p, currency);
      },
      sorts: bkDuesSorts(),
      filters: bkNeedFilters().concat(bkDuesSideFilter(onlySide)),
      next: function (p) {
        return bkDuesNext(p, currency);
      },
      empty: { title: tx(bkDuesEmptyWord(onlySide)) }
    }); bkDuesPatternBox(onlySide, body, reply);
  } catch (failure) {
    body.innerHTML = scrErr(failure, tx('what parties owe')); /* the ONE failure card: the api's code and words, never a private sentence */
  }
}
/**
 * ⭐ THE SHOP'S YEAR IS THE SERVER'S — ONE PLACE (WX-R2R + CX2, 2026-10-13; one painter since INT5b): GET /books/health answers
 * year { fiscal_year, from, start_month } — the pack on the Country setup's year start, the same default the TB / P&L / BS reads take. BK.year
 * holds it (accounts.html boot · bkHealthLoad). Its first month, else the pack's (shopReg — CX2), else April (an older api, a page without
 * helpers.js); the name is the pack's (split '2026-27' · single '2026'). Period 1 is that first month — what the server numbers.
 */
function bkFyPack() {
  return typeof shopReg === 'function' ? shopReg() : null;
}
/** N4 (NEUTRAL-CORE): the month the shop's year starts - the books setting (BK.year.start_month), else its pack's; no April of our own. Before either has arrived (the books open only after the server's gate) the calendar year (1) stands in, as a shape not a statement */
function bkYearStart() {
  var pack = bkFyPack(), month = Number(BK.year && BK.year.start_month) || (pack && pack.fiscalYear && pack.fiscalYear.startMonth);
  if (!(month >= 1 && month <= 12) && typeof cbQuiet === 'function') cbQuiet('books: no year start from the server or the pack yet, the calendar year stands in as a shape', new Error('year start unknown'));
  return month >= 1 && month <= 12 ? month : 1;
}
function bkFyStartYear(date) {
  return date.getMonth() + 1 >= bkYearStart() ? date.getFullYear() : date.getFullYear() - 1;
}
function bkFyName(y) {
  var r = bkFyPack(),
    single = r && r.fiscalYear && r.fiscalYear.label ? r.fiscalYear.label === 'single' : bkYearStart() === 1;
  return single ? String(y) : y + '-' + String((y + 1) % 100).padStart(2, '0');
}
function bkFyNow() {
  return BK.year && BK.year.fiscal_year ? String(BK.year.fiscal_year) : bkFyName(bkFyStartYear(new Date()));
}
function bkFyFrom() {
  return (BK.year && BK.year.from) || bkFyStartYear(new Date()) + '-' + String(bkYearStart()).padStart(2, '0') + '-01';
}
/** the twelve month names of the shop's year, period 1 first (April for India, July for Australia, January for a calendar year) */
function bkMonths() {
  var s = bkYearStart() - 1,
    list = monthNames('short');
  return list.map(function (_, index) {
    return list[(s + index) % 12];
  });
} /* T2-WEBPRIMS: the words are CBLocale's (helpers.js monthNames) */
/** the year before `fy` in the server's own labels ("2026-27" → "2025-26"; a calendar year "2026" → "2025") */
function bkFyPrev(fy) {
  var y = Number(String(fy).slice(0, 4)) - 1;
  return String(fy).length === 4 ? String(y) : y + '-' + String((y + 1) % 100).padStart(2, '0');
}
/** the year and month a day falls in — the server's own row first (GET /periods start_date…end_date), the shop's year start when the month has no row yet */
function bkPeriodOfDay(dayKey, lockState) {
  var held = bkPeriodHolding(Object.values((lockState && lockState.info) || {}), dayKey); /* DUP-7: the one "which month holds this day" */
  if (held) return { fy: String(held.fiscal_year), p: Number(held.period) };
  var startMonth = bkYearStart(),
    month = Number(dayKey.slice(5, 7)),
    firstYear = month >= startMonth ? Number(dayKey.slice(0, 4)) : Number(dayKey.slice(0, 4)) - 1;
  return { fy: bkFyName(firstYear), p: ((month - startMonth + 12) % 12) + 1 };
}
/** "This FY (Jul–Jun)" / "Whole year (Jul–Jun)" — the word with the shop's own months, ONE catalogue sentence (CX2) */
function bkFyWord(word) {
  var months = bkMonths();
  return txf((word || 'This FY') + ' ({a}–{b})', { a: tx(months[0]), b: tx(months[11]) });
}
/** the period's status is a server enum — it becomes a word through CBLockWords.stateWord (ONE word per state, E13), never shown raw */
/** W15-71: the seat that only READS the client's books (an auditor under a grant): every write control is left out, not greyed; the server refuses the writes too */
function bkReadOnlySeat() {
  var seat = typeof CBBooksActing !== 'undefined' && CBBooksActing.current ? CBBooksActing.current() : null;
  return !!seat && seat.role === 'auditor';
}
/** the one read of the signed-in role for the seat tests below ('' when nobody is signed in) */
function bkSessionRole() { return typeof SESSION !== 'undefined' && SESSION ? SESSION.role : ''; }
function bkIsOwner() {
  return bkSessionRole() === 'entity' && !bkReadOnlySeat();
} /* the server enforces it; this only decides who is offered the buttons */
/** W26: the shop's own Bookkeeper (an in-house seat the owner gave the books to). The SERVER says what the seat may do — GET /bank/statement-files carries may { write, post } (the same tests the writes gate on) — and bkSeatRead keeps the answer; the page holds no rule of its own. bkIsBookkeeper() is true only for a signed-in shop employee the server lets write; it never makes a seat the owner
 * (lock, year close and the rest stay on bkIsOwner; reverse too: bkMayReverse). BK_SEAT.post = may record entries (POST /events), so a bank line can be added from the sheet.
 */
var BK_SEAT = { write: false, post: false, said: false, writeWhy: '', postWhy: '' }; /* said = the server has answered; the two Why are ITS sentences for a refused write / post (FIN-129: a refused action is greyed WITH them) */
function bkSeatRead(reply) {
  var may = (reply && reply.may) || {}, write = may.write || {}, post = may.post || {};
  BK_SEAT.write = write.may === true; BK_SEAT.post = post.ok === true;
  BK_SEAT.said = !!(reply && reply.may);
  BK_SEAT.writeWhy = BK_SEAT.write ? '' : String(write.why || '');
  BK_SEAT.postWhy = BK_SEAT.post ? '' : String(post.why || '');
}
function bkIsBookkeeper() {
  return bkSessionRole() === 'actor' && !bkReadOnlySeat() && BK_SEAT.write;
}
function bkMayWrite() { return bkIsOwner() || bkIsBookkeeper(); } /* who may record and attach, in one place */
function bkMayReverse() { return bkMayWrite() && !bkIsBookkeeper(); } /* Reverse: the owner, as decided */
var BK_PERIOD_SYM = { open: '○', soft_locked: '🔒', hard_locked: '⛔' };
/** the month rows of GET /periods keyed 'fiscal_year|month' → { rows: status, info: the row, years: the fiscal years held }; a row with no month 1-12 (the opening period) is left out */
function bkPeriodRowsIndex(periods) {
  var index = { rows: {}, info: {}, years: {} };
  (periods || []).forEach(function (periodRow) {
    var month = Number(periodRow.period);
    if (month < 1 || month > 12) return;
    index.rows[periodRow.fiscal_year + '|' + month] = periodRow.status;
    index.info[periodRow.fiscal_year + '|' + month] = periodRow;
    index.years[periodRow.fiscal_year] = 1;
  });
  return index;
}
/** the two single facts of the periods answer: the books' start day (W-16: until the api's one books' start #1629 is read from /bank/statement-files, the first month holding an entry) and the server's one count of months to lock (W4-13) */
function bkPeriodsFacts(reply) {
  return {
    booksStart: (reply && reply.books_start && reply.books_start.start_date) || null,
    toLock: reply && Number.isInteger(reply.months_to_lock) ? reply.months_to_lock : null
  };
}
/**
 * ⭐ ONE READ of the twelve months: GET /api/books/periods (no fy) answers every month of every year the data holds, with its
 * status. BK.lk = { rows: { 'fy|p': status }, years: [newest first], fy: the year on screen }. A month with no row is open (the
 * server makes a year's months the first time an entry lands in it). Month lock and Packs both read it; the year they show is one.
 */
async function bkPeriodsLoad() {
  var reply = await api('booksPeriods'),
    periods = (reply && reply.periods) || [],
    index = bkPeriodRowsIndex(periods),
    facts = bkPeriodsFacts(reply),
    lockState = (BK.lk = BK.lk || {});
  index.years[bkFyNow()] = 1;
  lockState.rows = index.rows;
  lockState.booksStart = facts.booksStart;
  lockState.toLock = facts.toLock;
  lockState.info = index.info;
  lockState.entryYears = bkEntryYearsOf(periods);
  lockState.years = Object.keys(index.years).sort().reverse();
  if (!lockState.fy || !index.years[lockState.fy]) lockState.fy = bkFyNow();
  return lockState;
}
/** the newest hard-locked month in the periods list the screen already holds, as 'fy|month' ('' when none): only it may be reopened (the server refuses the rest in words) */
function bkLastHardKey() {
  var rows = (BK.lk && BK.lk.rows) || {}, best = null;
  Object.keys(rows).forEach(function (key) {
    if (rows[key] !== 'hard_locked') return;
    var parts = key.split('|'), month = Number(parts[1]);
    if (!best || parts[0] > best[0] || (parts[0] === best[0] && month > best[1])) best = [parts[0], month, key];
  });
  return best ? best[2] : '';
}
/** the newest closed year in the periods list: a year whose twelve months are all hard-locked ('' when none is known) */
function bkLastClosedYear() {
  var rows = (BK.lk && BK.lk.rows) || {}, years = (BK.lk && BK.lk.years) || [], best = '';
  years.forEach(function (fy) {
    for (var m = 1; m <= 12; m++) if (rows[fy + '|' + m] !== 'hard_locked') return;
    if (fy > best) best = fy;
  });
  return best;
}
/* a select of the financial years for the Month lock and Packs tabs */
function bkFyPicker(id, testId, style) {
  return (
    '<select data-cbsid="CMP041-S01"' + bkMountAttribute('CMP041') + ' class="inp" id="' +
    id +
    '" data-testid="' +
    testId +
    '" aria-label="' +
    esc(tx('Financial year')) +
    '" onchange="bkFyPick(this.value)" style="' +
    (style || 'flex:1 1 110px;min-width:0') +
    '">' +
    BK.lk.years
      .map(function (y) {
        return '<option value="' + esc(y) + '"' + (y === BK.lk.fy ? ' selected' : '') + '>' + esc(y) + '</option>';
      })
      .join('') +
    '</select>'
  );
}
function bkFyPick(v) {
  BK.lk.fy = v;
  if (BK.tab === 'lock') bkLockRowsPaint();
  else bkPackCtlPaint();
}
/**
 * ⚠️⚠️ A PACK IS ITS FILE (2026-09-30, review M10). Download saved the manifest — a list of names and fingerprints —
 * and "We have it" then told the server the shop holds its ledger files, which is the fact that later allows old
 * detail to be summarised away. So: Download fetches the real zip; "We have it" exists only for a pack that HAS a
 * file, and unless that file came down in this session the owner is asked first; a pack with no file says so and
 * offers neither.
 * ⭐ ONE reader of "has it a file": has_file when the server says it (on the row, or on GET /packs/:id beside `file`),
 * else the older `stored` / `download`. null = the row does not say — GET /packs/:id is asked before anything is offered.
 */
function bkPackHasFile(listedPack, reply) {
  var pick = function (source) {
    return !source ? null : typeof source.has_file === 'boolean' ? source.has_file : typeof source.stored === 'boolean' ? source.stored : null;
  };
  var hasFile = pick(reply);
  if (hasFile == null && reply) hasFile = pick(reply.pack);
  if (hasFile == null && reply && ('file' in reply || 'download' in reply)) hasFile = !!(reply.file || reply.download);
  if (hasFile == null) hasFile = pick(listedPack);
  return hasFile;
}
/** the pack row's Handed-over cell: when it was acknowledged, else "make it again" for a pack with no file, else the "We have it" button */
function bkPackAckCell(item, hasFile, id) {
  return item.acknowledged_at
          ? '✓ ' + esc(bkDate(item.acknowledged_at))
          : hasFile === false
            ? '<span data-testid="pack-nofile-' + id + '" style="color:var(--warn-2)">' + tx('No file · make it again') + '</span>'
            : '<div class="supacts" style="margin:0"><button data-cbsid="CMP042-B10"' + bkMountAttribute('CMP042') + ' data-testid="pack-ack-' +
              id +
              '" onclick="bkPackAck(\'' +
              id +
              '\')">' +
              tx('We have it') +
              '</button></div>';
}
/** the pack row's Download cell: the button, nothing for a pack with no file */
function bkPackGetCell(hasFile, id) {
  return hasFile === false
            ? ''
            : '<div class="supacts" style="margin:0"><button data-cbsid="CMP042-B11"' + bkMountAttribute('CMP042') + ' data-testid="pack-get-' +
              id +
              '" onclick="bkPackGet(\'' +
              id +
              '\')">' +
              tx('Download') +
              '</button></div>';
}
/** one row of the Packs table: kind · period · made · fingerprint · handed over · download */
function bkPackRowHTML(item) {
  BK.packRows[item.pack_id] = item;
  var hasFile = bkPackHasFile(item, null),
    id = esc(item.pack_id);
  var acknowledged = bkPackAckCell(item, hasFile, id);
  var getButton = bkPackGetCell(hasFile, id);
  return (
    '<tr data-testid="pack-' +
    id +
    '"><td>' +
    esc(tx({ month: 'Month', year: 'Year', exit: 'Exit' }[item.kind] || item.kind || '')) +
    '</td><td>' +
    esc(item.fiscal_year || '') +
    (item.period ? ' · ' + esc(item.period) : '') +
    '</td><td>' +
    esc(bkDate(item.created_at)) +
    '</td>' +
    '<td class="mono" title="' +
    esc(item.sha256 || '') +
    '">' +
    esc(String(item.sha256 || '').slice(0, 10)) +
    '</td>' +
    '<td>' +
    acknowledged +
    '</td><td>' +
    getButton +
    '</td></tr>'
  );
}
/* the Packs tab: the handover packs built so far and the form to build one */
async function bkPacks(body) { /* unsaved-exempt: its one box is the month a pack is read and downloaded for; choosing a month writes nothing */
  try {
    var reads = await Promise.all([api('booksPacks'), bkPeriodsLoad()]),
      packs = reads[0];
    BK.packRows = {};
    BK.packGot = BK.packGot || {};
    var rows = ((packs && packs.packs) || [])
      .map(bkPackRowHTML)
      .join('');
    body.innerHTML =
      '<div id="pk_ctl" data-testid="pk_ctl"></div>' +
      '<div id="pk_out" data-testid="pk_out" style="font-size:var(--fs-1)"></div>' +
      (rows
        ? bkTable([{ t: tx('Kind') }, { t: tx('Period') }, { t: tx('Made') }, { t: tx('Fingerprint') }, { t: tx('Handed over') }, { t: '' }], rows)
        : emptyState('📦', tx('No packs yet'), ''));
    bkPackCtlPaint();
  } catch (e) {
    body.innerHTML = bkErr(e);
  }
}
/** the pack controls: the year, then a month that IS locked (a pack is made from a locked month). No locked month → the sentence is the button to Month lock */
function bkPackCtlPaint() {
  var el = document.getElementById('pk_ctl'),
    lock = BK.lk;
  if (!el) return;
  var locked = bkMonths()
    .map(function (item, index) {
      return [index + 1, item, lock.rows[lock.fy + '|' + (index + 1)]];
    })
    .filter(function (x) {
      return x[2] === 'soft_locked' || x[2] === 'hard_locked';
    });
  el.innerHTML =
    '<div class="supacts" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:9px">' +
    bkFyPicker('pk_fy', 'pk_fy') +
    '<select data-cbsid="CMP041-S01"' + bkMountAttribute('CMP041') + ' class="inp" id="pk_p" data-testid="pk_p" aria-label="' + esc(tx('Month')) + '" onchange="bkPackPick()" style="flex:1 1 110px;min-width:0"' +
    '><option value="">' +
    esc(tx('Month')) +
    '</option><option value="year">' +
    esc(bkFyWord('Whole year')) +
    '</option>' +
    locked
      .map(function (x) {
        return '<option value="' + x[0] + '">' + esc(tx(x[1])) + '</option>';
      })
      .join('') +
    '</select>' +
    '<button data-cbsid="CMP042-B12"' + bkMountAttribute('CMP042') + ' class="supact-pri" data-testid="pk_build" id="pk_build" onclick="bkPackBuild()" disabled>' +
    tx('Make a pack') +
    '</button></div>' +
    (locked.length
      ? ''
      : '<div class="supacts" style="margin-bottom:9px"><button data-cbsid="CMP042-B13"' + bkMountAttribute('CMP042') + ' data-testid="pk_lockfirst" onclick="bkTab(\'lock\')">🔒 ' +
        tx('Lock a month first') +
        '</button></div>');
}
function bkPackPick() {
  var node = document.getElementById('pk_build');
  if (node) node.disabled = !(document.getElementById('pk_p') || {}).value;
}
/* build a handover pack for the chosen year and month */
async function bkPackBuild() {
  var out = document.getElementById('pk_out');
  var node = (document.getElementById('pk_fy') || {}).value,
    picked = (document.getElementById('pk_p') || {}).value,
    month = parseInt(picked, 10);
  if (!month && picked !== 'year') return; /* the button is off until a month or the whole year is chosen; this is the same fence for a key press */
  try {
    await api('booksPackBuild', { body: month ? { kind: 'month', fiscal_year: node, period: month } : { kind: 'year', fiscal_year: node, period: null } });
    bkTab('packs');
  } catch (e) {
    if (out) out.textContent = bkWhy(e, tx('Could not make it'));
  }
}
/** the one sentence for a pack with nothing to download — said, and the row stops offering Download / We have it */
function bkPackNoFile(id) {
  if (BK.packRows && BK.packRows[id]) BK.packRows[id].has_file = false;
  var out = document.getElementById('pk_out');
  if (out) out.innerHTML = '<span data-testid="pack-nofile-said" style="color:var(--warn-2)">' + esc(tx('No file for this pack · make it again')) + '</span>';
  var tr = document.querySelector('[data-testid="pack-' + id + '"]');
  if (tr && !tr.querySelector('[data-testid^="pack-nofile-"]')) {
    /* flip the ROW, never the whole list */
    tr.children[4].innerHTML = '<span data-testid="pack-nofile-' + esc(id) + '" style="color:var(--warn-2)">' + tx('No file · make it again') + '</span>';
    tr.children[5].innerHTML = '';
  }
}
/** fetch the pack zip with the session: { res, blob }, or null (after saying there is no file) when the server has none or it is empty; a refusal is thrown with its words and code */
async function bkPackFetchFile(id) {
  var base = (typeof CFG !== 'undefined' && CFG.API_BASE) || '';
  var res = await fetch(base + EP.booksPackFile.p.replace(':id', encodeURIComponent(id)), {
    cache: 'no-store',
    headers: CBBooksActing.tokenHeader()
  });
  if (res.status === 409 || res.status === 404) {
    bkPackNoFile(id);
    return null;
  } /* made while storage was not connected */
  if (!res.ok) throw typeof cbRefusalRead === 'function' ? await cbRefusalRead(res, tx('Could not download it')) : new Error(tx('Could not download it')); /* the pack file's refusal keeps its words and code */
  var blob = await res.blob();
  if (!blob || !blob.size) {
    bkPackNoFile(id);
    return null;
  }
  return { res: res, blob: blob };
}
/**
 * ⭐ THE PACK ITSELF comes down — the zip at /packs/:id/file, as bytes, with the session (api() speaks JSON only). The
 * manifest is still shown beside it: the file list and fingerprints are what make the zip checkable.
 */
async function bkPackGet(id) {
  var out = document.getElementById('pk_out');
  await bkOnce('packget:' + id, document.querySelector('[data-testid="pack-get-' + id + '"]'), async function () {
    try {
      var reply = await api('booksPackGet', { params: { id: id } });
      if (bkPackHasFile(BK.packRows && BK.packRows[id], reply) === false) {
        bkPackNoFile(id);
        return;
      }
      var file = await bkPackFetchFile(id);
      if (!file) return;
      bkPackDownload(file.res, file.blob, id);
      BK.packGot = BK.packGot || {};
      BK.packGot[id] = true; /* this session holds the file — "We have it" is now a plain yes */
      if (out) out.innerHTML = bkPackManifestHtml(reply);
    } catch (e) {
      if (out) out.textContent = bkWhy(e, tx('Could not download it'));
    }
  });
}
/* record that a handover pack was received, after the owner says it was saved */
async function bkPackAck(id) {
  await bkOnce('packack:' + id, document.querySelector('[data-testid="pack-ack-' + id + '"]'), async function () {
    try {
      if (!(BK.packGot && BK.packGot[id])) {
        /* not downloaded in this session: is there a file at all? then the owner says so themselves */
        var reply = await api('booksPackGet', { params: { id: id } });
        if (bkPackHasFile(BK.packRows && BK.packRows[id], reply) !== true) {
          bkPackNoFile(id);
          return;
        }
        var yes = await new Promise(function (res) {
          confirmAsk(
            tx('Saved this pack?'),
            esc(tx('Download it first if you have not')),
            tx('We have it'),
            function () {
              res(true);
            },
            false,
            function () {
              res(false);
            }
          );
        });
        if (!yes) return;
      }
      await api('booksPackAck', { params: { id: id }, body: {} });
      bkTab('packs');
    } catch (e) {
      toast(bkWhy(e, tx('Could not record it')));
    }
  });
}
/* the Opening balances page lives in app/cap-opening.js (obView): a start date, the grid, the live Difference, what is saved */
function bkOpeningView(body) {
  return typeof obView === 'function' ? obView(body) : null;
}
/* ══ 4 · CHEQUES AND WHAT IS WAITING — the two things that were on no screen (2026-09-30, review M12) ═════════ */
/** the first of the values that is truthy, else the last: the `a || b || fallback` chain as one call */
function bkFirstOf() {
  for (var i = 0; i < arguments.length - 1; i++) if (arguments[i]) return arguments[i];
  return arguments[arguments.length - 1];
}
/**
 * ⚠️⚠️ A CHEQUE COULD NEVER CLEAR. Both screens record one, the server holds it correctly until it clears — and no
 * screen ever called the step, so the customer's balance never moved. The steps are offered wherever a held cheque
 * is listed: in the Receive form the moment it is recorded, and on the Ledger's Cheques view.
 * ⭐ The server decides every step (a refusal is shown in its own words); this only remembers what it was told.
 * ⚠️ WHAT IS LISTED: GET /api/books/cheques (the cheques still held, from any session or the counter), plus the ones
 * recorded in this session. Each server row carries `next` — the steps the engine accepts NOW; BK_CHQ_NEXT is only
 * the fallback for a row that came without it, and says what the engine says: received → deposited → cleared or
 * bounced; a cleared cheque later dishonoured is an owner reversal, not a step (engines v1.8.1).
 */
BK.cheques = BK.cheques || {};
var BK_CHQ_WORD = { received: 'Received', deposited: 'Deposited', cleared: 'Cleared', bounced: 'Bounced' };
var BK_CHQ_NEXT = { received: ['deposited'], deposited: ['cleared', 'bounced'], cleared: [], bounced: [] };
function bkChequeStatus(s) {
  s = String(s || '').replace(/^cheque_/, '');
  return BK_CHQ_WORD[s] ? s : 'received';
}
function bkChequeNext(c) {
  return c && Array.isArray(c.next) ? c.next : BK_CHQ_NEXT[c && c.status] || [];
}
/* keep one cheque's latest state in the BK.cheques cache */
function bkChequeKeep(cheque) {
  var id = cheque && (cheque.payment_id || cheque.id);
  if (!id) return null;
  var before = BK.cheques[id] || {};
  BK.cheques[id] = {
    payment_id: id,
    party_id: bkFirstOf(cheque.party_id, before.party_id, null),
    name: bkFirstOf(cheque.name, cheque.party_name, before.name, ''),
    amount_minor: cheque.amount_minor != null ? cheque.amount_minor : before.amount_minor,
    currency: bkFirstOf(cheque.currency, before.currency, null),
    cheque_no: bkFirstOf(cheque.cheque_no, cheque.number, before.cheque_no, ''),
    cheque_bank: bkFirstOf(cheque.cheque_bank, cheque.bank, before.cheque_bank, ''),
    cheque_date: bkFirstOf(cheque.cheque_date, cheque.date, before.cheque_date, null),
    status: bkChequeStatus(bkFirstOf(cheque.status, before.status)),
    next: Array.isArray(cheque.next) ? cheque.next : cheque.status ? null : bkFirstOf(before.next, null),
    direction: bkFirstOf(cheque.direction, before.direction, 'in')
  }; /* T3-P1-MONEY (widened): in = received · out = written by the shop — CB Finance › Cheques groups on it; a recorded Receive is `in` */
  return BK.cheques[id];
}
/* the buttons for the steps a cheque may take next */
function bkChequeStepsHTML(cheque) {
  if (!cheque) return '';
  var id = esc(cheque.payment_id),
    next = bkChequeNext(cheque);
  return (
    '<span data-testid="chq-status-' +
    id +
    '" style="font-weight:600">' +
    tx(BK_CHQ_WORD[cheque.status]) +
    '</span>' +
    (next.length
      ? ' <span class="supacts" style="display:inline-flex;gap:6px;margin:0 0 0 8px">' +
        next
          .map(function (item) {
            /* class cbl-tbtn (T3-P1-MONEY): the list's own small button — a bare <button> wore the browser's colours and failed AA in Dark; outside a list the class has no rule */
            return (
              '<button data-cbsid="CMP042-B15"' + bkMountAttribute('CMP042') + ' type="button" class="cbl-tbtn" data-testid="chq-' +
              item +
              '-' +
              id +
              '" onclick="bkChequeStep(\'' +
              id +
              "','" +
              item +
              '\')">' +
              tx(BK_CHQ_WORD[item]) +
              '</button>'
            );
          })
          .join('') +
        '</span>'
      : '')
  );
}
/** the question before a bounce: true = yes, false = cancel */
function bkChequeBounceAsk() {
  return new Promise(function (res) {
    confirmAsk(
      tx('Cheque bounced?'),
      esc(tx('They owe this amount again')),
      tx('Bounced'),
      function () {
        res(true);
      },
      true,
      function () {
        res(false);
      }
    );
  });
}
/** the cheque's next step sent; a clearing that settles a bill entered twice is asked first → false when the person says no */
async function bkChequeSend(id, to, acknowledge) {
  try {
    await api('booksChequeStep', { params: { id: id }, body: acknowledge ? { status: to, acknowledge: acknowledge } : { status: to } });
    return true;
  } catch (failure) {
    var asked = failure && failure.status === 409 && failure.data && failure.data.warnings;
    if (acknowledge || !asked || !asked.length) throw failure;
    var yes = await new Promise(function (resolve) {
      confirmAsk(tx('Seems duplicated'), esc(asked.map(function (one) { return one.words; }).join(' ')), tx('Pay anyway'), function () { resolve(true); }, false, function () { resolve(false); });
    });
    return yes ? bkChequeSend(id, to, asked.map(function (one) { return one.code; })) : false;
  }
}

/* move a cheque to its next step (deposit, clear, bounce), asking first for a bounce */
async function bkChequeStep(id, to) {
  var cheque = BK.cheques[id];
  if (!cheque || bkChequeNext(cheque).indexOf(to) < 0) return;
  /* a bounce puts the debt back (and reverses a cleared one) — asked first */
  var inForm = !!document.getElementById('pay_chq_steps');
  if (to === 'bounced') {
    var yes = await bkChequeBounceAsk();
    if (inForm) booksAfterPay(); /* the question took the Receive form's place — repaint the party behind it */
    if (!yes) return;
  }
  await bkOnce('chq:' + id, null, async function () {
    var node = function (t) {
      var element = document.getElementById('chq_out');
      if (element) element.textContent = t;
      else if (t) toast(t);
    };
    document.querySelectorAll('[data-testid^="chq-"][data-testid$="-' + id + '"]').forEach(function (item) {
      if (item.tagName === 'BUTTON') item.disabled = true;
    });
    try {
      if (!(await bkChequeSend(id, to))) return bkChequeRepaint(id);
      cheque.status = to;
      cheque.next = null;
      node(''); /* the next steps are the engine's to say — the fallback table until the list is read again */
      if (to === 'cleared' || to === 'bounced') {
        delete BK.stmt[cheque.party_id];
        delete BK.owed[cheque.party_id];
        booksDuesLoad(true);
      }
    } catch (e) {
      node(bkWhy(e, tx('Could not change it')));
    }
    bkChequeRepaint(id);
  });
}
