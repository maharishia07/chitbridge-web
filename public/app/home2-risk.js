/* app/home2-risk.js — CBHome2Risk: the one line under Do first that leads to Risk & Compliance, drawn when the server names cash short or cash below zero (split out: home2.js sits at its file-size ceiling).
 * ID        LIB012
 * OWNER     cb-ux-locale with cb-compliance
 * OWNS      the Risk & Compliance line of Home; its figures are GET /api/books/risk as answered (nothing added or worked out here)
 * CALLED BY home2-first.js (learn, at every repaint of Do first); loaded before it by index.html with risk-words.js
 * FLOW      Home is painted → home.shell.facts('/api/books/risk') once per login → cash short or cash below zero → one link to /accounts.html#risk. The read takes seconds on a large shop, so nothing waits for it
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      plain
 */
'use strict';
(function (root) {
  var READ = '/api/books/risk', PAGE = '/accounts.html#risk';
  var held = { token: null, answer: null };

  function said(label) { return typeof root.tx === 'function' ? root.tx(label) : label; }
  /** the words with their figures put in, translated where this page can */
  function fill(label, values) {
    if (typeof root.txf === 'function') return root.txf(label, values);
    return said(label).replace(/\{(\w+)\}/g, function (whole, key) { return key in values ? values[key] : whole; });
  }
  /** the money and date writers the line hands to the one set of words: the books' currency is the answer's own */
  function writers(currency) {
    return {
      tx: said,
      txf: fill,
      money: function (minor) { return root.CBLocale.money(minor / Math.pow(10, root.CBMoney.decimals(currency)), currency); }, /* sum-ok: the server's minor units written as the currency's own units for the eye */
      date: function (day) { return root.CBLocale.date(day); }
    };
  }
  /** the line's HTML; '' when the server names no cash short and no cash below zero */
  function lineHTML(answer) {
    var summary = root.CBRiskWords.whole(answer) && answer.summary;
    if (!summary || !(summary.short || summary.below_zero_now)) return '';
    var esc = root.esc, words = root.CBRiskWords.parts(summary, writers(answer.currency));
    return '<b>' + esc(said('Risk & Compliance')) + '</b><span>' + esc(words.join(' · ')) + '</span><span class="ix-risk-go">' + esc(said('Open')) + ' ›</span>';
  }
  /** is this a shop's own signed-in Home: a firm's Home, and a firm acting for a client, show no line */
  function ownShop(home) {
    var firm = root.CBPractice || {}, acting = root.CBBooksActing || {};
    return !home.out && !(firm.isFirm && firm.isFirm()) && !(acting.current && acting.current());
  }
  /** the line stands right under Do first; no words = no line */
  function draw(home, inner) {
    var after = home.df, line = after.parentNode.querySelector('.ix-risk');
    if (!inner) { if (line) line.remove(); return; }
    if (!line) {
      line = root.document.createElement('a');
      line.className = 'ix-risk';
      line.href = PAGE;
      line.setAttribute('data-testid', 'ix2-risk');
      line.setAttribute('data-cbsid', 'HOM001-B28');
      after.parentNode.insertBefore(line, after.nextSibling);
    }
    if (line.getAttribute('data-sig') !== inner) { line.setAttribute('data-sig', inner); line.innerHTML = inner; }
  }
  /** run `work` after the browser has drawn what is on the page now */
  function afterPaint(work) {
    if (!root.requestAnimationFrame) return root.setTimeout(work, 0);
    return root.requestAnimationFrame(function () { root.setTimeout(work, 0); });
  }
  /** the one read, its answer drawn when it comes; a seat that may not read it (403: the counter) or a failed read shows no line */
  function readLine(home, token, asked) {
    home.shell.facts(READ).then(function (reply) {
      if (asked !== held) return;
      held.answer = reply;
      paint(home, token);
    }, function (failure) { if (root.cbQuiet) root.cbQuiet('home2risk:read', failure); });
  }
  /** ask once per login, only after Home is painted. token = the login this repaint belongs to */
  function paint(home, token) {
    if (!home.df || !home.df.parentNode || !home.shell.facts) return;
    if (token !== held.token) {
      held = { token: token, answer: null };
      var asked = held;
      if (token && ownShop(home)) afterPaint(function () { if (asked === held) readLine(home, token, asked); });
    }
    draw(home, ownShop(home) ? lineHTML(held.answer) : '');
  }
  root.CBHome2Risk = { paint: paint, lineHTML: lineHTML };
})(typeof window !== 'undefined' ? window : globalThis);
