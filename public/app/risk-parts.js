/* app/risk-parts.js — CBRiskParts: the five parts of Risk & Compliance, each one file with one registration, so a part can be switched off or taken out alone.
 * ID        LIB014
 * OWNER     cb-compliance
 * OWNS      CBRiskParts.add(part) · shown(prefs) · tile(part, ctx) · body(part, ctx) · head(part, ctx) · off(prefs)
 * CALLED BY cap-books-risk.js · app/risk-form.js · place-risk-<key>.js (each calls add; this file stands on the page before books-places.js, which fetches them)
 * FLOW      add ──▶ shown (the books switch part 'risk-<key>' is on, books-form.js; the person has not hidden it) ──▶ tile / body; a part that throws empties only itself
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (no figure is worked out here)
 *
 * A part: { key, order, title, tile(ctx) → { big, under, bad } | null, head(ctx) → { title, box } (optional), body(ctx) → html, load(ctx) → Promise (optional, after paint) }.
 * ctx: { kind, answer, data, failed, say: { tx, txf, esc, money, date } }.
 */
'use strict';
(function (root) {
  var parts = Object.create(null);

  function addPart(part) {
    if (!part || !part.key || typeof part.body !== 'function') throw new Error('a risk part needs a key and a body');
    if (parts[part.key]) throw new Error('the risk part ' + part.key + ' is registered twice');
    parts[part.key] = part;
  }
  /** the keys the person switched off (ui preference risk_parts_off) */
  var hiddenKeys = function (prefs) { return (prefs && Array.isArray(prefs.risk_parts_off) ? prefs.risk_parts_off : []); };
  /** is the books switch on for this part: a new form waits for the owner's acceptance there (books-form DEFAULT_PARTS) */
  var switchedOn = function (key) { return typeof root.bookForm === 'function' && root.bookForm('risk-' + key); };
  /** the parts to draw, in order; a part not drawn leaves the server's plain band */
  function shown(prefs) {
    var hidden = hiddenKeys(prefs);
    return Object.keys(parts)
      .map(function (key) { return parts[key]; })
      .filter(function (part) { return hidden.indexOf(part.key) < 0 && switchedOn(part.key); })
      .sort(function (first, second) { return first.order - second.order; });
  }
  /** one call into a part; a throw is logged and costs that part only */
  function safely(part, name, ctx) {
    try {
      return { said: part[name] ? part[name](ctx) : null };
    } catch (error) {
      console.warn('risk part ' + part.key + ': ' + name, error);
      return { failed: true };
    }
  }
  function tile(part, ctx) {
    var out = safely(part, 'tile', ctx);
    return out.failed ? { big: ctx.say.tx('Could not be read'), under: '', bad: false } : out.said;
  }
  function body(part, ctx) {
    var out = safely(part, 'body', ctx);
    return out.failed ? '<p class="hint">' + ctx.say.esc(ctx.say.tx('Could not be read')) + '</p>' : out.said || '';
  }

  /** a part's own title and small boxes: { title, box }, or nothing */
  function head(part, ctx) {
    return safely(part, 'head', ctx).said || null;
  }

  root.CBRiskParts = { add: addPart, shown: shown, tile: tile, body: body, head: head, off: hiddenKeys };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBRiskParts;
})(typeof window !== 'undefined' ? window : globalThis);
