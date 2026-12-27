/* app/risk-form.js — Risk & Compliance with a part switched on, in the shape of a front page (app/figure-page.js): Do first, one large figure for each kind, and the pressed kind's part below.
 * ID        LIB102
 * OWNER     cb-compliance
 * OWNS      CBRiskForm.paint(host, parts) · CBRiskForm.pick(key) → false when that kind is not on the page
 * CALLED BY cap-books-risk.js (rkPaint) · app/risk-first.js (a press on a Do first link)
 * FLOW      parts switched on ──▶ paint ──▶ the figures are each part's tile; the part shown is the person's choice, else the first thing to do ──▶ head and body of that part only
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures through each part; nothing is added or counted here)
 */
'use strict';
(function (root) {
  /** the person's choice ('' = not chosen yet) and the kinds now on the page */
  var view = { picked: '', keys: [] };
  var kindOf = function (key) { return root.RISK.answer.kinds.find(function (kind) { return kind.key === key; }); };

  function figure(part) {
    var said = rkStillReading(part) ? { big: tx('Being read'), under: '' } : CBRiskParts.tile(part, rkPartContext(part, kindOf(part.key)));
    return said && { key: part.key, label: tx(part.title), figure: said.big, notes: said.under ? [esc(said.under)] : [], warn: !!said.bad };
  }
  /** what a part draws; a kind that was not looked at or not read says so instead (the cash part reads its own figures and says it itself) */
  function inside(part, kind, ctx) {
    if (kind.state !== 'looked' && part.key !== 'cash') return '<p class="hint">' + esc(rkStateWords(kind, [])) + '</p>';
    var points = rkBandPoints(kind);
    var drawn = CBRiskParts.body(part, ctx) || '<ul class="rk-points">' + rkBandLines(kind, points, rkStateWords(kind, points)) + '</ul>';
    var gaps = kind.state === 'looked' ? CBRiskWords.gaps(kind, { tx: tx, txf: txf }) : '';
    return drawn + (gaps ? '<p class="hint" data-testid="rk-gaps">' + esc(gaps) + '</p>' : '');
  }
  function card(part) {
    var kind = kindOf(part.key), waiting = rkStillReading(part), ctx = rkPartContext(part, kind);
    var head = (!waiting && CBRiskParts.head(part, ctx)) || {};
    return '<section class="card rk-card cb-figure-grow" data-testid="rk-' + esc(part.key) + '" data-state="' + esc(kind.state) + '"><div class="rk-card-head">' +
      (head.title === '' ? '' : '<h2>' + esc(head.title || tx(part.title)) + '</h2>') + (head.box || '') + rkOpenLink(part.key) + '</div>' +
      '<div class="rk-card-body">' + (waiting ? '<p class="hint">' + esc(tx('Being read')) + '</p>' : inside(part, kind, ctx)) + '</div></section>';
  }
  /** the person's choice, else the kind of the first thing to do, else the first kind */
  function shownKey(first) {
    var wanted = [view.picked].concat(first.map(function (one) { return one.kind; }), view.keys);
    return wanted.find(function (key) { return view.keys.indexOf(key) >= 0; });
  }
  function paint(host, parts) {
    var say = { tx: tx, txf: txf, esc: esc, money: rkMoney, date: rkDate };
    var onPage = parts.filter(function (part) { return !!kindOf(part.key); });
    var items = onPage.map(figure).filter(Boolean);
    view.keys = items.map(function (item) { return item.key; });
    var at = shownKey(CBRiskFirst.items(root.RISK.answer, say));
    var part = onPage.find(function (one) { return one.key === at; });
    CBFigurePage.paint(host, { title: tx('Risk & Compliance'), lead: CBRiskFirst.html(root.RISK.answer, say), items: items, pressed: at, body: part ? card(part) : '' }, pick);
  }
  function pick(key) {
    if (view.keys.indexOf(key) < 0) return false;
    view.picked = key;
    rkPaint();
    return true;
  }

  root.CBRiskForm = { paint: paint, pick: pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBRiskForm;
})(typeof window !== 'undefined' ? window : globalThis);
