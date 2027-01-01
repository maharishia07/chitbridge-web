/**
 * cap-evidence.js — CMP062 the Evidence chip and CMP063 the Evidence sheet: what stands behind a books row (ASA 500: the auditor vouches an entry to its source).
 * A chip on each Day book row says what is held: the files on its source document (Evidence 2), none yet (No file), no source document at all (No source: a hand-keyed entry or a bank fee; S1: a receipt can still be attached to the entry itself, so the owner and adviser Day books paint a quiet chip "Attach receipt" for a seat that may attach, "No receipt" for one that may not; the firm Day book keeps its dash), or, for a purchase that claims GST above the tax-invoice threshold with no file,
 * No tax invoice (a warning). A press opens the sheet: the source document (its number) and its files; a file opens in a new tab.
 * S1 (b887): the sheet of a seat that may attach (cfg.mayAttach) carries CMP063-B03 "Attach receipt" (a file on the entry itself; the server decides the type, the size and the seat) and the exact-copy note (evidence.duplicate, the server's own words).
 *
 * OWNS      the chip html · the sheet · the one door a file is read through (GET /api/books/evidence/:id, with the seat's own headers, never cached)
 * CALLED BY cap-books.js (the owner's and the adviser's Day book) · books-grant-view.js (the auditor's Day book) · books-grant-drill.js (the entry sheet)
 * FLOW      use({ raw }) → ingest(entries) once per page (the server sent `evidence` on each entry: nothing is computed here) → chip(entry) in each row → a press → sheet(entry) → a file → raw(path) → a blob → a new tab
 * CARD      14-accounting/ACC-358-AUDIT-MARKERS-REQUIREMENT
 *
 * ⭐ The server decides: the flag, its sentence and its cite arrive in `entry.evidence`; this file paints them and works out no tax and no threshold. A file is fetched with the Bearer token and the seat's headers (X-Books-For for a firm),
 * so a revoked grant stops at the next press. Only images and PDFs open for viewing; everything else downloads (the server says the same).
 *
 *   CBEvidence.use({ raw(path) → Promise<Response> }) → { ingest(list) · chip(entry) · sheet(entry, { opener }) }
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var EXCEPTION_MOST = 3; /* the standing rule: no label repeats more than three times on a screen */
  var seen = {}; /* entry_id → { entry, ctl }: the entries the page ingested, so a press finds its row */

  function evidenceText(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  var EVIDENCE_WORDS = {
    flag: 'No tax invoice',
    none: 'No file',
    nodoc: 'No receipt', /* R7-12: ONE name for this count (chip, strip and export); SRC-1 keeps it, a bank line is its own word below */
    bankLine: 'Bank line',
    reversal: 'Reversal', /* booksfix2-1224: a reversal needs no receipt of its own; it stands on the entry it reverses */
    ownRecord: 'No file needed', /* the shop's own sales invoice and a customer's money (server: own_record): never asked for a receipt */
    addFile: 'Attach a file',
    docHeld: 'Invoice held', /* FW-07: the chit IS the document (a sale bill the shop made, a bill from the rail): held, never "No file" */
    evidence: 'Evidence',
    head: 'Evidence for {no}',
    source: 'Source document',
    noSource: 'This entry has no source document (an opening balance, a receipt or a hand-keyed journal).',
    noFiles: 'No file is held on this document yet.',
    ownFiles: 'The files held are on this entry.',
    billIsDoc: 'The invoice is this document itself.',
    reversalWhy: 'A reversal needs no receipt of its own. It stands on the entry it reverses.',
    files: 'Files held',
    close: 'Close',
    open: 'Open',
    flagWhy: '{tax} is claimed on this purchase and no tax invoice is held on it.',
    heldBy: 'Tax invoice held: {who}',
    rule: 'Rule read',
    failed: 'Could not open that file. Nothing was changed.',
    ended: 'Access to these books has ended.',
    claimOne: '{amount} input tax claimed on 1 purchase without a tax invoice. You need the tax invoice to claim it.',
    claimMany: '{amount} input tax claimed on {n} purchases without a tax invoice. You need the tax invoice to claim it.',
    claimLessOne: '{gross} input tax claimed on 1 purchase without a tax invoice, less {returned} handed back by a return against it: {amount} claimed on the {form}. You need the tax invoice to claim it.',
    claimLess: '{gross} input tax claimed on {n} purchases without a tax invoice, less {returned} handed back by returns against them: {amount} claimed on the {form}. You need the tax invoice to claim it.',
    claimTie: 'Claimed {gross} less {returned} handed back ({items}) = {amount} claimed on the {form}',
    claimRiskOne: '{amount}{kind} if it is not claimed',
    claimRiskMany: '{amount}{kind} if they are not claimed',
    boxWord: 'Box',
    claimSee: 'See them',
    attach: 'Attach receipt',
    addedBy: 'Added by {who}',
    already: 'This file is already on this entry.',
    attaching: 'Attaching…',
    attached: 'Receipt attached.',
    attachFailed: 'Could not attach that file. Nothing was changed.',
    twin: 'Check: same file as entry {no}'
  };
  var EVIDENCE_CSS =
    '.ev{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--line,#DDD6C6);border-radius:99px;background:var(--card,#fff);color:inherit;font:inherit;font-size:var(--fs-1,12px);font-weight:700;padding:3px 10px;min-height:28px;cursor:pointer;white-space:nowrap}' +
    '.ev:focus-visible{outline:2px solid var(--blue,#1f5fa8);outline-offset:2px}' +
    '.ev-ok{border-color:var(--ok,#2E8B57);color:var(--ok-3,#0F5132)}' +
    '.ev-warn{border-color:var(--warn,#B7791F);background:var(--warn-tint,#FFF4D6);color:var(--warn-3,#7A4B00)}' +
    '.ev-quiet{color:var(--grey,#5E594D);font-weight:600}' +
    'dialog.ev-sheet{border:1px solid var(--line,#DDD6C6);border-radius:14px;padding:0;width:min(520px,calc(100vw - 24px));max-height:calc(100vh - 24px);background:var(--card,#fff);color:var(--ink,#1D1B16)}' +
    'dialog.ev-sheet::backdrop{background:var(--scrim,rgba(0,0,0,.4))}' +
    '.ev-in{padding:14px 16px;display:flex;flex-direction:column;gap:10px}' +
    '.ev-hd{display:flex;gap:8px;align-items:flex-start;justify-content:space-between}.ev-hd h2{margin:0;font-size:var(--fs-3,17px)}' +
    '.ev-x{border:0;background:transparent;font:inherit;font-size:20px;line-height:1;min-width:44px;min-height:44px;cursor:pointer;color:var(--grey,#5E594D)}' +
    '.ev-sub{font-size:var(--fs-1,12px);color:var(--grey,#5E594D)}' +
    '.ev-warnbox{border:1px solid var(--warn,#B7791F);background:var(--warn-tint,#FFF4D6);color:var(--warn-3,#7A4B00);border-radius:8px;padding:8px 10px;font-size:var(--fs-2,14px);font-weight:700}' +
    '.ev-warnbox small{display:block;font-weight:400;margin-top:4px;font-size:var(--fs-1,12px)}' +
    '.ev-list{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none}' +
    '.ev-file{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;justify-content:space-between;width:100%;box-sizing:border-box;border:1px solid var(--line,#DDD6C6);border-radius:10px;background:var(--card,#fff);color:inherit;font:inherit;font-size:var(--fs-2,14px);padding:8px 12px;min-height:44px;cursor:pointer;text-align:start}' +
    '.ev-file b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ev-file span{color:var(--grey,#5E594D);font-size:var(--fs-1,12px);}' +
    '.ev-out{font-size:var(--fs-1,12px);min-height:1em}.ev-out[data-tone=error]{color:var(--disp,#8E3517);font-weight:700}' +
    '@media (max-width:700px){.ev{min-height:44px;padding:3px 12px}' +
    /* (:not(#_) as list-ctl writes its own rules, or these lose to them) phone, Lines view: the chip, the risk count and the star share ONE line under the words (::after breaks it), none of them pulled over
       its neighbours (list-ctl's -6px), so nothing lies on anything and the card keeps its height; no lone dot beside the chip */
    '.cbl:not(#_) .cbl-lines .cbl-lflow:has(.ev){row-gap:2px}.cbl:not(#_) .cbl-lines .cbl-lflow:has(.ev)::after{content:"";order:1;flex-basis:100%;height:0}' +
    '.cbl:not(#_) .cbl-lines .cbl-lflow:has(.ev)>span:has(button){order:2;padding-block:1px}.cbl:not(#_) .cbl-lines .cbl-lflow>span:has(.ev){margin-inline-end:8px}' +
    '.cbl:not(#_) .cbl-lines .cbl-lflow>span:has(.ev)::after,.cbl:not(#_) .cbl-lines .cbl-lflow>span:has(+ span .ev)::after{content:none}' +
    '.cbl:not(#_) .cbl-lines .cbl-lflow:has(.ev) button,.cbl:not(#_) .cbl-lines .cbl-lflow:has(.ev) .cbl-chip{margin-block:0}}';
  var cssDone = false;
  function addCss() {
    if (cssDone || !doc) return;
    cssDone = true;
    var node = doc.createElement('style');
    node.setAttribute('data-cbevidence', '1');
    node.textContent = EVIDENCE_CSS;
    (doc.head || doc.documentElement).appendChild(node);
  }
  function sizeWords(bytes) {
    var n = Number(bytes) || 0;
    return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B';
  }

  /** the chip's state from what the server sent: { key, rank, tone, word } (key = the Day book's Evidence filter; rank = its sort, the ones needing action first) */
  /** LW25-08: THE one reading of where an entry's evidence is, for the chip (stateOf) and for the window (sourceLine): files · bank (the statement line, SRC-1) · bill (the chit IS the document, FW-07) · reversal (booksfix2-1224) · none (a source document with no file) · nodoc */
  function sourceKind(ev) {
    if (ev.count > 0) return 'files';
    if (!ev.doc && ev.bank_line) return 'bank';
    if (ev.doc && ev.doc_held) return 'bill';
    if (ev.reversal) return 'reversal';
    if (ev.doc) return 'none';
    return ev.own_record ? 'own' : 'nodoc';
  }
  /* the states that ask for nothing: a reversal stands on the entry it reverses; the shop's own record (server: own_record) */
  var QUIET_STATES = { reversal: { key: 'held', word: 'reversal', sym: '↩' }, own: { key: 'own', word: 'ownRecord', sym: 'clip' } };
  function stateOf(ev) {
    if (ev.flag === 'no_tax_invoice') return { key: 'flag', rank: 0, tone: 'warn', word: evidenceText(EVIDENCE_WORDS.flag), sym: '⚠' };
    var kind = sourceKind(ev);
    if (kind === 'files') return { key: 'held', rank: 3, tone: 'ok', word: evidenceText(EVIDENCE_WORDS.evidence) + ' ' + ev.count, sym: 'clip', count: ev.count };
    if (kind === 'bank') return { key: 'held', rank: 3, tone: 'ok', word: evidenceText(EVIDENCE_WORDS.bankLine), sym: '🏦' };
    if (kind === 'bill') return { key: 'held', rank: 3, tone: 'ok', word: evidenceText(EVIDENCE_WORDS.docHeld), sym: '📄' };
    if (QUIET_STATES[kind]) { var quiet = QUIET_STATES[kind]; return { key: quiet.key, rank: 3, tone: 'quiet', word: evidenceText(EVIDENCE_WORDS[quiet.word]), sym: quiet.sym, count: 0 }; }
    return { key: kind, rank: kind === 'none' ? 1 : 2, tone: 'quiet', word: evidenceText(EVIDENCE_WORDS[kind]), sym: 'clip', count: 0 };
  }
  /** the window's first line: the source document by its number, else what stateOf's own reading says: the bank line in the Day book's words with no row number (W-57), the reversal, the entry's own files, else no source */
  function sourceLine(ev) {
    if (ev.doc) return '<div data-testid="ev-source"><b>' + esc(evidenceText(EVIDENCE_WORDS.source)) + '</b>: ' + esc(ev.doc.ref || '') + '</div>';
    var kind = sourceKind(ev), acting = root.CBBooksActing;
    var said = ev.bank_line ? (acting && acting.bankLineWords ? acting.bankLineWords(Object.assign({}, ev.bank_line, { line_no: null, place: null }), root.CBLocale && root.CBLocale.date) : evidenceText(EVIDENCE_WORDS.bankLine))
      : evidenceText(kind === 'reversal' || ev.reversal ? EVIDENCE_WORDS.reversalWhy : kind === 'files' ? EVIDENCE_WORDS.ownFiles : EVIDENCE_WORDS.noSource);
    return '<div class="ev-sub" data-testid="ev-source">' + esc(said) + '</div>';
  }
  /** "Bank line 31 Oct": the word and the entry's own day (the statement line's date the books took it on); just "Bank line" when the entry carries no day */
  function bankLineWord(entry) {
    var day = String((entry && (entry.doc_date || entry.posting_date)) || '').slice(0, 10);
    var shown = '';
    try {
      shown = day && root.CBLocale && root.CBLocale.date ? root.CBLocale.date(day, { day: 'numeric', month: 'short' }) : '';
    } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('evidence:bank-day', failure); /* the word without a day */
    }
    return evidenceText(EVIDENCE_WORDS.bankLine) + (shown ? ' ' + shown : '');
  }
  /** the chip of the shop's own record: the file mark alone; its title offers the attach to a login that may */
  function ownLook(look, mayAttach) {
    return { key: look.key, tone: look.tone, sym: look.sym, count: 0, word: look.word, hint: mayAttach ? evidenceText(EVIDENCE_WORDS.addFile) : '' };
  }
  /** the look of the chip: the state's own, but a "no source" chip says what to do (the chip's word only; stateOf for filter, sort and count stays No source) */
  function chipLook(control, record, entry) {
    var look = stateOf(record);
    if (record.bank_line && look.key === 'held' && !record.count) return { key: look.key, tone: look.tone, sym: look.sym, word: bankLineWord(entry), hint: bankLineWord(entry) }; /* "Bank line 31 Oct": the statement line named, with the entry's day */
    if (look.key !== 'nodoc' && look.key !== 'own') return look;
    var mayAttach = control.cfg.attach && control.cfg.mayAttach && control.cfg.mayAttach();
    if (look.key === 'own') return ownLook(look, mayAttach);
    return { key: look.key, tone: look.tone, sym: look.sym, count: 0, word: evidenceText(EVIDENCE_WORDS.nodoc), hint: mayAttach ? evidenceText(EVIDENCE_WORDS.attach) : '' }; /* P2-8: the pill SAYS its state ("No receipt"); the owner's way to attach is the hint in its title */
  }

  /** UX-198: the mark on the chip: the ONE attach clip (cbAttachClip, app/attach-ui.js) for a file state, a warning sign for a flag; with no clip drawer on the page, the word alone */
  function chipMark(look) {
    if (look.sym !== 'clip') return '<span aria-hidden="true">' + look.sym + '</span>';
    return typeof root.cbAttachClip === 'function' ? root.cbAttachClip({ count: look.count, name: look.word }) : '';
  }
  /** P2-8: a word on the rows whose state is the exception on this page (a warning, three or fewer alike, or no mark to draw); the common state is the mark, never an empty oval, and the head's summary says its count once */
  function saysWord(control, look, mark) {
    if (look.key === 'own') return !mark; /* nothing is missing: the clip alone, no word on the row */
    return look.tone === 'warn' || !mark || control.stateCounts()[look.key] <= EXCEPTION_MOST;
  }
  /** the chip's button: the mark (a circle when the page draws none), the word when it is said, the word or the attach hint in its title */
  function chipButton(entry, look, mark, said) {
    var title = look.tone === 'quiet' || look.sym === 'clip' || look.hint ? ' title="' + esc(look.hint || look.word) + '" aria-label="' + esc(look.hint || look.word) + '"' : '';
    return '<button type="button" class="ev ev-' + look.tone + '" data-cbsid="CMP062-B01" data-ev-open="' + esc(entry.entry_id) + '" data-tone="' + look.tone + '" data-testid="ev-chip-' + esc(entry.entry_no || entry.entry_id) + '"' + title + '>' +
      (mark || '<span aria-hidden="true">○</span>') + (said ? ' ' + esc(look.word) : '') + '</button>';
  }
  function useEvidence(cfg) {
    addCss();
    var control = {
      cfg: cfg || {},
      /** remember the page's entries (the rows the chips stand on) */
      ingest: function (list) {
        control.states = null; /* the page's state counts are read again at the next chip */
        (list || []).forEach(function (entry) {
          if (entry && entry.entry_id) seen[String(entry.entry_id)] = { entry: entry, ctl: control };
        });
      },
      /** the chip for an entry (html); empty when the server sent no evidence (an older server) */
      /** how many of this page's entries hold each chip state (flag · none · nodoc · held): the exception test of a chip's word, counted once per ingest */
      stateCounts: function () {
        if (control.states) return control.states;
        var counts = {};
        Object.keys(seen).forEach(function (id) {
          if (seen[id].ctl !== control || !seen[id].entry.evidence) return;
          var key = stateOf(seen[id].entry.evidence).key;
          counts[key] = (counts[key] || 0) + 1;
        });
        control.states = counts;
        return counts;
      },
      chip: function (entry) {
        var record = entry && entry.evidence;
        if (!record || !entry.entry_id) return '';
        if (!seen[String(entry.entry_id)]) control.ingest([entry]);
        var look = chipLook(control, record, entry), mark = chipMark(look);
        return chipButton(entry, look, mark, saysWord(control, look, mark));
      },
      sheet: function (entry, o) {
        return openSheet(control, entry, o || {});
      }
    };
    return control;
  }

  /** the page a tab shows for a file: its name as the TITLE (a blob url alone would title the tab with a bare id) and the file in the browser's own viewer (a PDF in the PDF plugin, an image as an image) */
  function viewerPage(name, kind, fileUrl) {
    var label = esc(name || 'file');
    var body = kind === 'pdf' ? '<embed type="application/pdf" src="' + fileUrl + '">' : '<img alt="' + label + '" src="' + fileUrl + '">';
    return '<!doctype html><html><head><meta charset="utf-8"><title>' + label + '</title><style>html,body{margin:0;height:100%;background:var(--viewer-bg,#525659)}embed{width:100%;height:100%;display:block}img{max-width:100%;max-height:100%;display:block;margin:0 auto}</style></head><body>' + body + '</body></html>';
  }
  /** a link pressed on the page: the browser opens the tab itself, with no opener (a script that opens about:blank and sets its address later loses the blob: Chrome keys a blob url to the page that made it) */
  function pressLink(href, name, download) {
    var a = doc.createElement('a');
    a.href = href;
    a.rel = 'noopener noreferrer';
    if (download) a.download = name || 'file';
    else a.target = '_blank';
    (doc.body || doc.documentElement).appendChild(a);
    a.click();
    a.remove();
  }
  var alive = []; /* the blob urls of opened files: kept until this page goes, so a tab that is reloaded still finds its file (nothing is stored beyond the page) */
  if (root.addEventListener) root.addEventListener('pagehide', function () { alive.forEach(function (u) { try { root.URL.revokeObjectURL(u); } catch (failure) { if (root.cbQuiet) root.cbQuiet('evidence:revoke', failure); /* gone */ } }); alive = []; });

  /** a refused read says the server's reason (bkWhy, the books pages' one reader of it); the "access ended" words only when the server says access ended */
  function refusedWords(refusal) {
    if (refusal && refusal.code === 'BOOKS_GRANT_ENDED') return evidenceText(EVIDENCE_WORDS.ended);
    var failed = evidenceText(EVIDENCE_WORDS.failed);
    return typeof root.bkWhy === 'function' ? root.bkWhy(refusal, failed) : (refusal && refusal.code && refusal.message) || failed;
  }

  /** open one file through the seat's own door: images and PDFs in a new tab titled with the file's name; anything else downloads */
  function openFile(control, file, out) {
    function fail(text) {
      out.setAttribute('data-tone', 'error');
      out.textContent = text;
    }
    out.removeAttribute('data-tone');
    out.textContent = '';
    return control.cfg.raw('/api/books/evidence/' + encodeURIComponent(file.id)).then(
      function (res) {
        if (!res.ok) return res.json().catch(function (failure) { if (root.cbQuiet) root.cbQuiet('evidence:refusal-body', failure); return {}; }).then(function (body) { fail(refusedWords({ status: res.status, code: body.code, message: body.detail || body.message })); });
        return res.blob().then(function (blob) {
          var mime = String(blob.type || '').toLowerCase();
          var fileUrl = root.URL.createObjectURL(blob);
          alive.push(fileUrl);
          var kind = mime === 'application/pdf' ? 'pdf' : /^image\/(png|jpe?g|gif|webp|bmp)$/.test(mime) ? 'image' : null;
          if (!kind) return pressLink(fileUrl, file.name, true);
          var page = root.URL.createObjectURL(new root.Blob([viewerPage(file.name, kind, fileUrl)], { type: 'text/html' }));
          alive.push(page);
          pressLink(page, file.name, false);
        });
      },
      function (refusal) { fail(cbRefusalSaid(refusal, refusedWords(refusal))); }
    );
  }

  /** the sheet's file list (or the no-files line when the entry has a source but no file; nothing when it has no source) */
  function filesHTML(evidence) {
    var files = (evidence.files || []).length
    ? '<ul class="ev-list" data-testid="ev-files">' + evidence.files.map(function (f, n) {
        return '<li><button type="button" class="ev-file" data-cbsid="CMP063-B02" data-ev-file="' + n + '" data-testid="ev-file-' + n + '"><b>' + esc(f.name) + '</b><span>' + esc(sizeWords(f.size)) + ' · ' + esc(evidenceText(EVIDENCE_WORDS.open)) + addedBy(f) + '</span></button></li>';
      }).join('') + '</ul>'
    : evidence.doc ? '<div class="ev-sub" data-testid="ev-nofiles">' + esc(evidenceText(sourceKind(evidence) === 'bill' ? EVIDENCE_WORDS.billIsDoc : EVIDENCE_WORDS.noFiles)) + '</div>' : '';
    return files;
  }
  /** S1: the exact-copy note (the server found the very same file on another entry of this shop) and, for a seat that may attach, the Attach receipt control */
  function attachHTML(evidence, canAttach) {
    var d = evidence.duplicate;
    var note = d ? '<div class="ev-warnbox" role="status" data-testid="ev-duplicate">' + esc(d.note || evidenceText(EVIDENCE_WORDS.twin).replace('{no}', d.entry_no)) + '</div>' : '';
    var button = canAttach ? '<button type="button" class="ev-file" data-cbsid="CMP063-B03" data-ev-attach="1" data-testid="ev-attach"><b>' + esc(evidenceText(EVIDENCE_WORDS.attach)) + '</b><span>JPEG · PNG · PDF</span></button>' : '';
    return note + button;
  }
  /** who said the tax invoice is held: person, firm (an outside accountant), day; nothing when nobody said it */
  function heldHTML(held) {
    if (!held) return '';
    var day = root.CBLocale && root.CBLocale.date ? root.CBLocale.date(held.at, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    var who = [held.by_name, held.by_firm === held.by_name ? null : held.by_firm, day].filter(Boolean).join(', '); /* the firm's own login: its name once */
    return '<div class="ev-sub" data-testid="ev-held">' + esc(evidenceText(EVIDENCE_WORDS.heldBy).replace('{who}', who)) + '</div>';
  }
  /** the sheet's body: the flag's reason, where the entry's source is, and its files */
  function sheetHTML(evidence, no, canAttach) {
    var flag = evidence.flag === 'no_tax_invoice' ? '<div class="ev-warnbox" role="status" data-testid="ev-flag">' + esc(evidence.flag_why || evidenceText(EVIDENCE_WORDS.flagWhy).replace('{tax}', (typeof packWord === 'function' && packWord('taxName')) || 'Tax')) + (evidence.cite ? '<small>' + esc(evidenceText(EVIDENCE_WORDS.rule)) + ': ' + esc(evidence.cite) + '</small>' : '') + '</div>' : '';
    var srcLine = sourceLine(evidence);
    var files = filesHTML(evidence);
    return (
      '<div class="ev-in"><div class="ev-hd"><h2 data-testid="ev-title">' + esc(evidenceText(EVIDENCE_WORDS.head).replace('{no}', no)) + '</h2>' +
      '<button type="button" class="ev-x" data-cbsid="CMP063-B01" data-ev-close="1" aria-label="' + esc(evidenceText(EVIDENCE_WORDS.close)) + '">✕</button></div>' +
      flag + heldHTML(evidence.held) + srcLine + files + attachHTML(evidence, canAttach) + '<div class="ev-out" role="status" data-testid="ev-out"></div></div>'
    );
  }
  /** a press in the sheet closes it or opens a file; closing gives the focus back to the chip that opened it */
  function wireSheet(dialog, control, evidence, options, entry) {
    var out = dialog.querySelector('.ev-out');
    dialog.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!t) return;
      if (t.hasAttribute('data-ev-close')) dialog.close();
      else if (t.hasAttribute('data-ev-file')) openFile(control, evidence.files[Number(t.getAttribute('data-ev-file'))], out);
      else if (t.hasAttribute('data-ev-attach')) attachFile(control, entry, dialog, out);
    });
    dialog.addEventListener('close', function () {
      dialog.remove();
      if (options.opener && options.opener.focus) try { options.opener.focus(); } catch (failure) { if (root.cbQuiet) root.cbQuiet('evidence:focus', failure); /* the row repainted */ }
    });
    return out;
  }
  /** THE ONE pick-and-send of a receipt on an entry, for the shop's Day book and the firm's view of it: attach-ui.js picks and checks the file, `send(body)` is the seat's own call. null = nothing picked */
  function upload(entry, send) {
    return root.cbAttachChoose().then(function (file) {
      if (!file || !root.cbAttachAccept(file)) return null;
      return root.cbAttachB64(file).then(function (data) {
        return send({ entry_id: entry.entry_id, name: file.name, mime: file.type || 'application/octet-stream', data_base64: data });
      });
    });
  }
  /** who put a file there, when the server says so (a firm's seat under a grant): ' · Added by <name>, <firm>' */
  function addedBy(file) {
    var who = file.added_by && [file.added_by.name, file.added_by.firm].filter(function (part, at, parts) { return part && parts.indexOf(part) === at; }).join(', '); /* a firm signing in as itself is named once */
    return who ? ' · ' + esc(evidenceText(EVIDENCE_WORDS.addedBy).replace('{who}', who)) : '';
  }
  /** S1: pick a file and put it on the entry through the page's own door (cfg.attach(entry) → a promise; it refuses in the server's words); then the page repaints (cfg.after) and the sheet closes */
  function attachFile(control, entry, dialog, out) {
    out.removeAttribute('data-tone');
    out.textContent = '';
    return control.cfg.attach(entry).then(
      function (done) {
        if (!done) return; /* cancelled: nothing to say */
        if (done.already) return void (out.textContent = evidenceText(EVIDENCE_WORDS.already)); /* nothing was added: the sheet stays and says why */
        out.textContent = evidenceText(EVIDENCE_WORDS.attached);
        if (control.cfg.after) control.cfg.after(entry);
        dialog.close();
      },
      function (failure) {
        out.setAttribute('data-tone', 'error');
        out.textContent = (failure && failure.message) || evidenceText(EVIDENCE_WORDS.attachFailed);
      }
    );
  }
  /** CMP063 the sheet */
  function openSheet(control, entry, options) {
    var evidence = entry && entry.evidence;
    if (!evidence) return null;
    addCss();
    var dialog = doc.createElement('dialog');
    dialog.className = 'ev-sheet';
    dialog.setAttribute('data-cbsid', 'CMP063-D01');
    dialog.setAttribute('data-pop', 'POP212');
    dialog.setAttribute('data-testid', 'ev-sheet');
    var no = entry.entry_no || '';
    dialog.setAttribute('aria-label', evidenceText(EVIDENCE_WORDS.head).replace('{no}', no));
    dialog.innerHTML = sheetHTML(evidence, no, !!(control.cfg.attach && control.cfg.mayAttach && control.cfg.mayAttach()));
    (doc.body || doc.documentElement).appendChild(dialog);
    wireSheet(dialog, control, evidence, options, entry);
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
    var first = dialog.querySelector('.ev-file') || dialog.querySelector('.ev-x');
    if (first) first.focus();
    return dialog;
  }

  /* a press on a chip, anywhere on the page: capture phase, so the row behind it does not also open */
  if (doc && !root.__cbEvidenceWired) {
    root.__cbEvidenceWired = true;
    doc.addEventListener(
      'click',
      function (e) {
        var b = e.target && e.target.closest ? e.target.closest('[data-ev-open]') : null;
        if (!b) return;
        var hit = seen[b.getAttribute('data-ev-open')];
        if (!hit) return;
        e.preventDefault();
        e.stopPropagation();
        openSheet(hit.ctl, hit.entry, { opener: b });
      },
      true
    );
  }

  /**
   * the warning on a return: the server carried { count, tax_minor } (the claim on the purchases without a tax invoice, netted by the returns linked to them, books-evidence.unsupportedIn; it can exceed box 1B, so no box is named) — this words it and adds nothing up.
   * money(minor) is the page's own formatter (it knows the currency). → { text, see } or null when no claimed tax is without its tax invoice.
   */
  function claimWarning(claim, money, form) {
    if (!claim || !(claim.count > 0) || !(claim.tax_minor > 0)) return null;
    addCss(); /* the warning band is painted by a page that has not opened the chip yet */
    var net = claim.returned_minor > 0 && claim.gross_minor > 0; /* AU R8 (R5 #3): the list behind See them adds up to gross; the return handed back is said beside it, all three the server's, so 75.00 - 30.00 = 45.00 reads on the banner */
    var text = net ? evidenceText(claim.count === 1 ? EVIDENCE_WORDS.claimLessOne : EVIDENCE_WORDS.claimLess).replace('{gross}', money(claim.gross_minor)).replace('{returned}', money(claim.returned_minor)).replace('{amount}', money(claim.tax_minor)).replace('{n}', String(claim.count)) : evidenceText(claim.count === 1 ? EVIDENCE_WORDS.claimOne : EVIDENCE_WORDS.claimMany)
      .replace('{amount}', money(claim.tax_minor))
      .replace('{n}', String(claim.count));
    text = text.replace('{form}', form || 'return'); /* the server's own name for the return (reply.short), never a country word typed here */
    return { text: text, see: evidenceText(EVIDENCE_WORDS.claimSee) };
  }

  /** AU R8 (R5 #3): the line that makes the list behind See them add up: claimed - the returns listed with it = the figure on the return (form = the server's name for it); all four are the server's (unsupported_input), worded, none added here. '' with no return. */
  function claimTie(claim, money, form) {
    if (!claim || !(claim.returned_minor > 0) || !(claim.returned_items || []).length) return '';
    var items = claim.returned_items.map(function (it) { return (it.entry_no || '') + (it.against_no ? ' against ' + it.against_no : ''); }).join(', ');
    return evidenceText(EVIDENCE_WORDS.claimTie).replace('{gross}', money(claim.gross_minor)).replace('{returned}', money(claim.returned_minor)).replace('{items}', items).replace('{amount}', money(claim.tax_minor)).replace('{form}', form || 'return');
  }

  /**
   * ACC-357 (W15-103): the money at risk on the To pay line. The server carried both figures (net_minor, and unsupported_input.net_if_unclaimed_minor — what the return would say if those
   * purchases are not claimed); this words them and adds nothing up. money(minor) is the page's formatter; netMinor is the return's own net. → "A$6,000.00 if the 2 purchases … are not claimed" or null.
   */
  function claimRisk(u, netMinor, money) {
    if (!u || !(u.count > 0) || u.net_if_unclaimed_minor == null) return null;
    var now = Number(u.net_if_unclaimed_minor),
      kind = now < 0 ? ' ' + evidenceText('refund') : netMinor < 0 ? ' ' + evidenceText('to pay') : '';
    return evidenceText(u.count === 1 ? EVIDENCE_WORDS.claimRiskOne : EVIDENCE_WORDS.claimRiskMany)
      .replace('{amount}', money(Math.abs(now)))
      .replace('{kind}', kind)
      .replace('{n}', String(u.count));
  }

  root.CBEvidence = { use: useEvidence, upload: upload, stateOf: stateOf, claimWarning: claimWarning, claimTie: claimTie, claimRisk: claimRisk, words: { flag: EVIDENCE_WORDS.flag, none: EVIDENCE_WORDS.none, nodoc: EVIDENCE_WORDS.nodoc, held: 'File or bank line' } };
})(typeof window !== 'undefined' ? window : globalThis);
