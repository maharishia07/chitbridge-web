'use strict';
// @type: unit
/**
 * g1-catalogue-tax-fields.test.cjs - NW-11 (G1, Task-17 re-score 4 Dec 2026): the catalogue item form drops "GST %" and "If zero, why" for a shop that said it is NOT registered.
 *
 * OWNS      the proof both ways, through the ONE web reader (app/tax-registration.js CBTaxReg, never a second test of the flag):
 *           not registered: no tax fields, and a save with no rate is not refused for a missing zero reason; registered: fields stay; unknown (never said, failed read): fields stay.
 * CALLED BY ci.yml (QA gate, beside g1-tax-registration); by hand: node e2e/g1-catalogue-tax-fields.test.cjs
 * FLOW      vm: load tax-registration.js with a fake api, lift gstFieldHTML / learnRegistration / readGst out of cap-catalogue.js, run each registration state, repaint on the late answer
 * CARD      28-platform-and-operations/country-setup
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const appDir = path.join(__dirname, '..', 'public', 'app');
const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
let failures = 0;
const check = (ok, message) => { console.log((ok ? '  ok ' : '  FAIL ') + message); if (!ok) failures++; };
const src = read('cap-catalogue.js').split('\r\n').join('\n'); /* a Windows checkout is CRLF */
const lift = (name) => { const m = new RegExp('  function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}\\n').exec(src); if (!m) throw new Error('missing ' + name); return m[0]; };

async function run(reply, fail) {
  const wrap = { innerHTML: '' }, inputs = {};
  const box = {
    Promise, Date, console, S: { registered: null, sel: null, mode: 'new' },
    api: async () => { if (fail) throw new Error('403'); return reply; },
    taxPack: () => ({ scheme: 'GST', supplyKinds: { 'gst-free': { name: 'GST-free supply' } } }),
    defaultRate: () => 10, esc: (t) => String(t), T: (t) => t, pData: (x) => x, itemOf: () => null,
    ctField: (id) => '<input id="ct_' + id + '">', el: (id) => (id === 'ct_gst_wrap' ? wrap : inputs[id] || null)
  };
  box.window = box; vm.createContext(box);
  vm.runInContext(read('tax-registration.js'), box);
  vm.runInContext(['gstFieldHTML', 'taxWordsShown', 'kindName', 'supplyKindIdOf', 'learnRegistration', 'applyRegistration', 'withTaxReader', 'readGst'].map(lift).join('\n'), box);
  wrap.innerHTML = vm.runInContext('gstFieldHTML({})', box); /* the form paints before the answer lands: unknown shows the fields */
  const before = wrap.innerHTML;
  vm.runInContext('learnRegistration()', box);
  await box.CBTaxReg.read(); await new Promise((r) => setTimeout(r, 0));
  const next = {};
  const refusal = vm.runInContext('readGst', box)(next);
  return { before, after: wrap.innerHTML, refusal, next };
}
const hasFields = (html) => /ct_gst/.test(html) && /ct_gst_kind/.test(html);

(async () => {
  const notRegistered = await run({ tax: { registered: false } });
  check(hasFields(notRegistered.before), 'before the answer lands the fields show (unknown is the safe side)');
  check(notRegistered.after === '', 'not registered: the "GST %" and "If zero, why" fields are gone');
  check(notRegistered.refusal === '' && notRegistered.next.gst_rate === undefined, 'not registered: a save sends no rate and is not refused for a missing zero reason');
  const registered = await run({ tax: { registered: true } });
  check(hasFields(registered.after), 'registered: both fields stay');
  const unknown = await run({ tax: {} });
  check(hasFields(unknown.after), 'never said: both fields stay');
  const failed = await run(null, true);
  check(hasFields(failed.after), 'a failed read: both fields stay');
  process.exit(failures ? 1 : 0);
})();
