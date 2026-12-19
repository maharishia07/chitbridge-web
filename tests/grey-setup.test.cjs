'use strict';
/* GREY-VERT (the owner, 21 Nov) + W-60 (5 Dec: no empty dashed card): at sign-up a business setup the api marks ready:false sits behind "Other setups ▸" as a plain
   disabled line with the Home tile's sentence "Being finished · not ready yet", cannot be chosen, and is never the default; a ready one stays choosable. regVerticalChooser and the default
   pick from public/app/register-form.js run in a vm with stand-in globals. Run: node tests/grey-setup.test.cjs */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const SRC = fs.readFileSync(__dirname + '/../public/app/register-form.js', 'utf8');
const grab = (name) => {
  const at = SRC.search(new RegExp('^(async )?function ' + name + '[(]', 'm'));
  if (at < 0) throw new Error('no ' + name);
  let depth = 0, i = SRC.indexOf('{', at);
  for (; i < SRC.length; i++) { if (SRC[i] === '{') depth++; else if (SRC[i] === '}' && --depth === 0) break; }
  return SRC.slice(at, i + 1);
};
const list = [
  { key: 'base', label: 'Base', vertical: null, capabilities: ['core'], is_default: true, ready: true },
  { key: 'service-desk', label: 'Service Desk vertical', vertical: 'service-desk', capabilities: ['core'], is_default: false, ready: false },
  { key: 'practice', label: "I'm an accounting or audit firm", vertical: 'accounting-firm', declares_firm: true, capabilities: ['core'], is_default: false, ready: true }
];
const cx = { REG: { verticals: list, constitution: 'base' }, tx: (s) => s, txf: (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => (o || {})[k] || ''),
  esc: (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'), escJs: (s) => String(s) };
vm.createContext(cx);
vm.runInContext([grab('regSetupLabel'), grab('regSetupTile'), grab('regOtherSetups'), grab('regVerticalChooser'), 'this.chooser = regVerticalChooser;'].join('\n'), cx);
const html = cx.chooser();
const tiles = html.split(/(?=<div data-cbsid="SCR053-C03")/);
const tile = (key) => tiles.find((t) => t.indexOf('data-testid="reg-vertical-' + key + '"') >= 0) || '';
const desk = tile('service-desk').split('</div>')[0], base = tile('base');
ok(/aria-disabled="true"/.test(desk) && /<details[^>]*reg-other-setups/.test(html) && html.indexOf('reg-other-setups') < html.indexOf('reg-vertical-service-desk'), 'a ready:false setup is a disabled line behind Other setups');
ok(!/dashed/.test(html) && !/cbsh-box off/.test(html), 'no empty dashed card');
ok(desk.includes('Being finished · not ready yet'), 'the grey setup carries the Home tile sentence');
ok(!/onclick=/.test(desk), 'the grey setup has no click: it cannot be chosen');
ok(/onclick="REG\.constitution='base'/.test(base) && !/cbsh-box off/.test(base), 'a ready setup stays choosable');
const firm = tile('practice');
ok(/onclick="REG.constitution='practice'/.test(firm) && !/cbsh-box off/.test(firm), 'W3-04: the firm setup is a ready tile that posts the constitution practice');
ok(firm.includes('I&#39;m an accounting or audit firm'), 'W3-04: the firm tile reads exactly "I am an accounting or audit firm" (the api row label, painted for declares_firm; no screen tests the vertical)');
ok(firm.includes('Includes: core'), 'W3-04: the firm tile keeps its Includes tooltip');
ok(/const defaultSetup =[\s\S]*x\.is_default && x\.ready !== false[\s\S]*x\.ready !== false/.test(fs.readFileSync(__dirname + '/../public/app/register-country.js', 'utf8')), 'the default pick never lands on a setup that is not ready');
console.log(n + ' passed');
