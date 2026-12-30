/*
 * cap-attention.js — THE "NEEDS ATTENTION" STRIP (W15-102): one line, always at the top of the Day book, the Ledgers and the BAS page —
 * "⚠ n no tax invoice · ○ n no file · ○ n no source · ? n open queries" — each count a button that opens the entries behind it, newest first, a page at a time.
 * OWNER     cb-finance
 * OWNS      CBAttention.mount(host, { from, to }) · CBAttention.evidenceCounts(id) (the ONE evidence count on the page, AW-14) · the list under the strip (CBList.nextTable + the pager pair)
 * CALLED BY cap-books.js (bkDaybook, bkLedgers) · cap-period.js (the BAS page) — the same strip, the same counts
 * FLOW      GET /api/books/attention?from&to (the SERVER counts, over the range, by the Day book's own rules — api lib/books-evidence attentionIn) → four counts → a press → the same route with kind= and a page
 * ⭐ NOTHING IS COUNTED IN THE BROWSER (growth5y: a year of entries is never fetched to be counted). At 0 the strip says "✓ all evidence in place".
 * CARD      14-accounting/ACC-358-AUDIT-MARKERS-REQUIREMENT
 * IDS       CMP033-B01 (a count that opens its list) · CMP037-B06/B07 (the pager pair) · CMP039-B01 (a header sort, from CBList.nextTable)
 */
(function (root) {
  'use strict';
  var ATTENTION_WORDS = {
    title: 'Needs attention',
    ok: '✓ all evidence in place',
    noentries: 'No entries in this period, so nothing to check',
    flag: 'no tax invoice',
    none: 'no file',
    nodoc: 'no receipt', /* R7-12: the same name as the Evidence chip (CBEvidence.words.nodoc) */
    query: 'open queries',
    reading: 'Reading…',
    failed: 'The evidence counts could not be read',
    date: 'Date',
    entry: 'Entry',
    what: 'What',
    amount: 'Amount',
    prev: 'Previous',
    next: 'Next',
    empty: 'Nothing here'
  };
  var KINDS = [
    ['flag', '⚠', 'no_tax_invoice', 'flag'],
    ['none', '○', 'no_file', 'none'],
    ['nodoc', '○', 'no_source', 'nodoc'],
    ['query', '?', 'open_queries', 'query']
  ];
  var LIMIT = 25;
  var STATE = {};
  /* R8-13 ONE NAME PER COUNT: the strip's evidence counts read the chip's own words (CBEvidence.words, cap-evidence.js), lower-cased after translation, so "11 no receipt" here is the same count as the "11 No receipt" chip and every row. No second spelling kept here. */
  var CHIP_KEYS = { flag: 'flag', none: 'none', nodoc: 'nodoc' };
  var chipWord = function (k) {
    var words = root.CBEvidence && root.CBEvidence.words;
    return words && CHIP_KEYS[k] && words[k] ? String(words[k]) : '';
  };
  var translate = function (k) {
    var shared = chipWord(k);
    if (shared) return typeof root.tx === 'function' ? root.tx(shared).toLowerCase() : shared.toLowerCase();
    return typeof root.tx === 'function' ? root.tx(ATTENTION_WORDS[k] || k) : ATTENTION_WORDS[k] || k;
  };
  function key(id) {
    return STATE[id] || (STATE[id] = { counts: null, kind: '', page: 1, list: null, failed: false });
  }
  function range(host) {
    return { from: host.getAttribute('data-from'), to: host.getAttribute('data-to') };
  }
  function read(host, query) {
    var r = range(host);
    return root.api('booksAttention', { query: Object.assign({ from: r.from, to: r.to }, query || {}) });
  }
  function draw(host) {
    var slot = key(host.id),
      counts = slot.counts;
    if (slot.failed) {
      host.innerHTML = '<div class="attn-strip" data-b="attn-failed"' + (slot.err && slot.err.code ? ' data-cb-error-code="' + esc(slot.err.code) + '"' : '') + '>' + esc(root.failWords(slot.err, translate('failed'))) + '</div>'; /* the server's refusal sentence and its code (MARK_*), else 'failed' */
      return;
    }
    if (!counts) {
      host.innerHTML = '<div class="attn-strip" data-b="attn-reading">' + esc(translate('reading')) + '</div>';
      return;
    }
    var total = 0;
    var chips = KINDS.map(function (item) {
      var n = counts[item[2]];
      if (n == null) return ''; /* marking is not switched on: no query count to show */
      total += n;
      if (!n) return '';
      return (
        '<button type="button" class="attn-chip" data-cbsid="CMP033-B01" data-b="attn-' + item[0] + '" data-testid="attn-' + item[0] + '" aria-pressed="' + (slot.kind === item[0]) + '" onclick="CBAttention.open(\'' + escJs(host.id) + '\',\'' + item[0] + '\')">' +
        '<span aria-hidden="true">' + item[1] + '</span> <b>' + esc(String(n)) + '</b> ' + esc(item[3] === 'query' && typeof root.txn === 'function' ? root.txn('open query', 'open queries', n) : (slot.own || {})[item[3]] || translate(item[3] === 'flag' ? 'flag' : item[3] === 'none' ? 'none' : item[3] === 'nodoc' ? 'nodoc' : 'query')) + '</button>'
      );
    }).filter(Boolean).join(' · ');
    var emptyRange = counts.total === 0; /* row 23: a range with no entry holds no evidence to be "in place" (the server's own `total`); an older answer without it keeps the old line */
    var body = total === 0 ? (emptyRange ? '<span class="attn-empty" data-b="attn-empty" data-testid="attn-empty">' + esc(translate('noentries')) + '</span>' : '<span class="attn-ok" data-b="attn-ok" data-testid="attn-ok">' + esc(translate('ok')) + '</span>') : chips;
    var title = total === 0 ? '' : '<b class="attn-t">' + esc(translate('title')) + '</b> '; /* W-13b: nothing needs attention: the strip says only "✓ all evidence in place", never under a "Needs attention" title */
    host.innerHTML = '<div class="attn-strip" role="status" data-testid="attn-strip">' + title + body + '</div>' + (slot.list ? listHTML(host, slot) : '');
  }
  function listHTML(host, slot) {
    var list = slot.list,
      rows = (list.entries || []).map(function (e) {
        return [
          esc(typeof root.bkDate === 'function' ? root.bkDate(e.posting_date) : e.posting_date),
          '<span class="mono">' + esc(e.entry_no) + '</span>',
          esc(e.narration || e.event_type || ''),
          e.total_minor == null ? '—' : esc(typeof root.bkMoney === 'function' ? root.bkMoney(e.total_minor) : e.total_minor)
        ];
      });
    var table = root.CBList.nextTable({
      id: 'attn-list',
      act: 'void',
      empty: translate('empty'),
      cols: [
        { k: 'date', label: translate('date'), w: 96 },
        { k: 'entry', label: translate('entry'), w: 120 },
        { k: 'what', label: translate('what') },
        { k: 'amount', label: translate('amount'), w: 120, r: true }
      ],
      rows: rows
    });
    var pages = Math.max(1, Math.ceil(Number(list.count || 0) / LIMIT)),
      press = function (side, off, step) {
        return '<button type="button" data-cbsid="CMP037-' + (side === 'prev' ? 'B06' : 'B07') + '" class="act quiet cbl-pgbtn" data-testid="attn-' + side + '"' + (off ? ' disabled' : '') + ' onclick="CBAttention.page(\'' + escJs(host.id) + '\',' + step + ')">' + (side === 'prev' ? '‹ ' + esc(translate('prev')) : esc(translate('next')) + ' ›') + '</button>';
      };
    return (
      '<div class="attn-list" data-testid="attn-list"><div class="cbl" style="overflow-x:auto">' + table + '</div>' +
      (pages > 1 ? '<div class="attn-pager">' + press('prev', slot.page <= 1, -1) + press('next', slot.page >= pages, 1) + ' <span>' + slot.page + ' / ' + pages + '</span></div>' : '') + '</div>'
    );
  }
  function attentionCss() {
    if (!root.document || root.document.getElementById('attn-css')) return;
    var styleNode = root.document.createElement('style');
    styleNode.id = 'attn-css';
    styleNode.textContent =
      '.attn-strip{display:flex;flex-wrap:wrap;gap:2px 6px;align-items:center;padding:4px 12px;margin:0 0 6px;min-height:32px;border:1px solid var(--line,#d9d9d9);border-radius:10px;background:var(--card,#fff);font-size:var(--fs-1,13px)}' +
      '.attn-t{text-transform:uppercase;letter-spacing:.04em;font-size:11px;color:var(--grey,#666)}' +
      '.attn-strip button.attn-chip{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;gap:4px;align-items:center;min-height:24px;padding:0 8px;border-radius:6px;font:inherit}.attn-strip button.attn-chip:hover{background:var(--hov,#f1f1f1)}.attn-strip button.attn-chip:focus-visible{outline:2px solid var(--blue,#2563eb)}' +
      '.attn-chip[aria-pressed="true"],#bk_body .attn-chip[aria-pressed="true"]{background:var(--blue-t,#e0e9ff);font-weight:700}.attn-ok{color:var(--ok-2,#15683b);font-weight:600}.attn-empty{color:var(--grey,#666)}' +
      '.attn-col{display:block}.attn-flex{display:flex;flex-direction:column;height:100%;min-height:0}.attn-flex>#bk_lt{flex:1 1 0;min-height:0;height:auto}' +
      '.lt-attn{flex:0 0 auto;max-height:45%;overflow:auto;padding:4px 8px 0}.lt-attn .attn-strip{margin:0 0 4px;min-height:28px}' +
      '.attn-list{margin:0 0 10px}.attn-pager{display:flex;gap:8px;align-items:center;padding:6px 0}';
    root.document.head.appendChild(styleNode);
  }
  /** mount the strip in `host` (an element with an id) for the range { from, to }; reads the counts once, again when the range changes */
  function mount(host, period, onCounts, pageWords) {
    if (!host) return;
    attentionCss();
    if (typeof root.bkReadOnlySeat === 'function' ? root.bkReadOnlySeat() : false) { host.innerHTML = ''; return; } /* l16 fable2 R2-3: the evidence counts are the owner's to-do read: the accountant reads them (api ADVISER_EXTRA_READS), the auditor's door is closed, so his page does not ask and shows no failure line */
    host.setAttribute('data-from', period.from);
    host.setAttribute('data-to', period.to);
    var slot = key(host.id);
    slot.counts = null;
    slot.list = null;
    slot.kind = '';
    slot.failed = false;
    slot.own = pageWords || {}; /* a page's own words for a count (the drawn Ledgers and Day book say "without a receipt") */
    draw(host);
    read(host).then(
      function (reply) {
        slot.counts = reply;
        draw(host);
        if (typeof onCounts === 'function') onCounts(reply);
      },
      function (failure) {
        slot.failed = true;
        slot.err = failure;
        draw(host);
      }
    );
  }
  function load(id, kind, page) {
    var host = root.document.getElementById(id),
      slot = key(id);
    if (!host) return;
    slot.kind = kind;
    slot.page = page;
    read(host, { kind: kind, page: page, limit: LIMIT }).then(
      function (reply) {
        slot.list = reply;
        draw(host);
      },
      function (failure) {
        slot.failed = true;
        slot.err = failure;
        draw(host);
      }
    );
  }
  /** a count pressed: its entries, newest first; the same count pressed again closes the list */
  function open(id, kind) {
    var s = key(id);
    if (s.kind === kind) {
      s.kind = '';
      s.list = null;
      draw(root.document.getElementById(id));
      return;
    }
    load(id, kind, 1);
  }
  function page(id, step) {
    var s = key(id);
    load(id, s.kind, Math.max(1, s.page + step));
  }
  /** the server's count of what wants the owner over the range (no tax invoice, or an open query) — the ⚑ Needs you toggle of the Day book says it; null until the strip has read */
  function needs(id) {
    var c = key(id).counts;
    if (!c) return null; /* FW2-13: not read yet (or failed) is UNKNOWN, never 0: the list never says "All clear" while the strip is reading */
    return c.needs > 0 ? Number(c.needs) : 0;
  }
  /** AW-14: THE evidence counts of a mounted strip, keyed as the chip's states (flag · none · nodoc): the server's attentionIn over the range, the one count every
   *  other place on the page shows (the Day book head chip reads THIS, never counts its loaded rows); null until the strip has read, or when it failed */
  function evidenceCounts(id) {
    var c = key(id).counts;
    if (!c) return null;
    return { flag: Number(c.no_tax_invoice) || 0, none: Number(c.no_file) || 0, nodoc: Number(c.no_source) || 0 };
  }
  root.CBAttention = { mount: mount, open: open, page: page, needs: needs, evidenceCounts: evidenceCounts, styles: attentionCss, words: ATTENTION_WORDS };
})(typeof window !== 'undefined' ? window : this);
