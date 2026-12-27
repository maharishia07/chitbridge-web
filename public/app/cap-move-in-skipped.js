/* app/cap-move-in-skipped.js — Move in's SKIPPED ROWS: the list of rows the import held or skipped (with the reason), its download as a file, and the start-again door. Split out of cap-move-in.js (file-size ratchet, batch 1129; capability split), code moved verbatim.
 * OWNS      the after-import skipped-rows view: miSkippedColumns · miPaintSkipped · miDownload · miAgain · the proof of a journals move-in: miProofHTML · miPaintProof
 * CALLED BY cap-move-in.js (miDoneHTML draws the mi_skipped box, miImport paints it; the Download and Start again buttons call miDownload / miAgain); loaded beside it by accounts.html (the movein late group)
 * FLOW      miImport → miDoneHTML → miPaintSkipped(rows) → CBList over miSkippedColumns · Download → miDownload (a .csv of the skipped rows) · Start again → miAgain
 * CARD      14-accounting/move-in-from-xero-quickbooks
 * ID        BKS024
 * OWNER     cb-accounting
 * RISK      plain
 */
'use strict';
/** the skipped-rows list's Action column: a Held or Skipped chip */
function miSkippedStateColumn() {
  return {
    key: 'state',
    label: tx('Action'),
    prio: 2,
    w: 110,
    html: true,
    cell: function (row) {
      var held = !!row.code;
      return (
        '<span class="step ' + (held ? 'amber' : '') + '" data-testid="mi-state-' + esc(row.line) + '">' + esc(tx(held ? 'Held' : 'Skipped')) + '</span>'
      );
    }
  };
}
/** the skipped-rows list's columns: line · what · held or skipped chip · why */
function miSkippedColumns() {
  return [
    {
      key: 'line',
      label: tx('Line'),
      prio: 4, /* the Line goes first when the list is narrow, never the Why (an unexplained Skipped row) */
      sort: 'line',
      num: true,
      w: 80,
      cell: function (row) {
        return String(row.line);
      }
    },
    {
      key: 'what',
      label: tx('What'),
      prio: 1,
      sort: 'what',
      w: 260,
      cell: function (row) {
        return row.what || '';
      }
    },
    miSkippedStateColumn(),
    {
      key: 'why',
      label: tx('Why'),
      prio: 3,
      sort: 'why',
      w: 420,
      cell: function (row) {
        return row.why || '';
      }
    }
  ];
}
/** paint the list of rows the move-in skipped (and why) into its box; nothing when there is no result yet */
function miPaintSkipped() {
  var el = document.getElementById('mi_skipped');
  if (!el || !MOVE_IN_VIEW.out) return;
  var rows = MOVE_IN_VIEW.out.rows || [];
  if (!rows.length) {
    el.innerHTML = '<div style="color:var(--grey);font-size:var(--fs-1)">' + esc(tx('Nothing was skipped')) + '</div>';
    return;
  }
  CBList.reset('movein-skipped');
  CBList.mount(el, {
    key: 'movein-skipped',
    t: tx,
    rows: function () {
      return rows;
    },
    id: function (row) {
      return row.line;
    },
    rowTid: function (row) {
      return 'mi-skip-' + row.line;
    },
    defaultCols: 'top3', columns: miSkippedColumns(),
    sorts: [
      {
        key: 'line',
        label: tx('File order'),
        cmp: function (left, right) {
          return left.line - right.line;
        }
      }
    ],
    search: function (row) {
      return [row.what, row.why].join(' ');
    },
    empty: { title: tx('Nothing was skipped') }
  });
}
/* ── THE PROOF (proof_trial_balance, MOVEIN-JOURNALS-SCREEN-1): our books against THEIR closing trial balance, one row per ledger that differs ──
   the server names the state and the reason as CODES (compare.state · explained_by); the words for them are here, nothing is added or compared in the page */
var MI_PROOF_STATE = { matched: 'Our books match their trial balance, ledger by ledger.', explained: 'Our books differ from their trial balance, and every difference is explained.', unexplained: 'Our books differ from their trial balance, and some differences are not explained.' };
var MI_PROOF_WHY = { suspense: 'Sits in Suspense until the rest arrives.', unexplained: 'Not explained yet.', unmapped_account: 'They have a ledger we do not: move the chart of accounts in first.' };
/** "57 of 57 accounts match": the server's counts (compared, differences) said as words; nothing when it sent no `compared` */
function miProofCountHTML(compare) {
  var total = Number(compare.compared);
  if (!(total > 0)) return '';
  var match = Math.max(0, total - (compare.differences || []).length); /* sum-ok: a count of ledgers, not money; the server sends compared and the differences */
  return '<div data-testid="mi-proof-count" style="margin-bottom:6px">' + esc(txn('{match} of {count} account matches', '{match} of {count} accounts match', total, { match: match })) + '</div>';
}
/** the proof block of a finished run: the state in words, then the differences list (an empty box when nothing was compared) */
function miProofHTML(done) {
  if (!done || !done.compare) return '';
  var compare = done.compare;
  return (
    '<div data-testid="mi-proof" style="margin:8px 0"><div data-testid="mi-proof-state" data-state="' + esc(compare.state) + '" style="font-weight:600;margin-bottom:6px">' +
    esc(tx(MI_PROOF_STATE[compare.state] || 'The proof was read.')) +
    '</div>' + miProofCountHTML(compare) + '<div id="mi_proof" data-testid="mi-proof-list" style="min-height:' + ((compare.differences || []).length ? '160' : '0') + 'px"></div></div>'
  );
}
/** the proof list's columns: ledger · theirs · ours · the difference (Dr/Cr words, M25) · why */
function miProofColumns() {
  var amountOf = function (key) {
    return function (row) {
      return bkDrCr(row[key], bkCur());
    };
  };
  return [
    { key: 'ledger', label: tx('Ledger'), prio: 1, w: 220, cell: function (row) { return (row.code ? row.code + ' ' : '') + (row.name || ''); } },
    { key: 'theirs', label: tx('Theirs'), prio: 2, num: true, w: 130, cell: amountOf('theirs_minor') },
    { key: 'ours', label: tx('Ours'), prio: 2, num: true, w: 130, cell: amountOf('ours_minor') },
    { key: 'difference', label: tx('Difference'), prio: 1, num: true, w: 130, cell: amountOf('difference_minor') },
    { key: 'why', label: tx('Why'), prio: 3, w: 300, cell: function (row) { return tx(MI_PROOF_WHY[row.explained_by] || ''); } }
  ];
}
/** paint the proof's differences into their box (nothing when the books matched) */
function miPaintProof() {
  var el = document.getElementById('mi_proof'),
    compare = MOVE_IN_VIEW.out && MOVE_IN_VIEW.out.compare;
  if (!el || !compare || !(compare.differences || []).length) return;
  CBList.reset('movein-proof');
  CBList.mount(el, {
    key: 'movein-proof',
    t: tx,
    rows: function () {
      return compare.differences;
    },
    id: function (row) {
      return row.code || row.name;
    },
    rowTid: function (row) {
      return 'mi-proof-' + (row.code || row.name);
    },
    defaultCols: 'top3', columns: miProofColumns(),
    sorts: [{ key: 'ledger', label: tx('Ledger'), cmp: function (left, right) { return String(left.code || left.name).localeCompare(String(right.code || right.name)); } }],
    search: function (row) {
      return [row.code, row.name, row.explained_by].join(' ');
    },
    empty: { title: tx('No differences') }
  });
}
/* the skipped rows as a .csv (line · what · why) — the same three columns the server's skippedCsv writes */
function miDownload() {
  var rows = (MOVE_IN_VIEW.out && MOVE_IN_VIEW.out.rows) || [],
    quoted = function (value) {
      return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
    };
  var text =
    ['line,what,why']
      .concat(
        rows.map(function (item) {
          return [item.line, item.what, item.why].map(quoted).join(',');
        })
      )
      .join('\n') + '\n';
  var node = document.createElement('a');
  node.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  node.download = 'skipped-' + (MOVE_IN_VIEW.f.kind || 'rows') + '.csv';
  document.body.appendChild(node);
  node.click();
  setTimeout(function () {
    try {
      URL.revokeObjectURL(node.href);
      node.remove();
    } catch (failure) {
      // the file was already saved; only the temporary link stays, so say so and move on
      if (typeof cblog === 'function') cblog('warn', 'move-in: the skipped-rows download link was not cleaned up — ' + ((failure && failure.message) || 'no answer'));
    }
  }, 500);
}
function miAgain() {
  miFresh();
  if (MOVE_IN_VIEW.st) {
    MOVE_IN_VIEW.st.reset();
    MOVE_IN_VIEW.st.paint();
  }
}
