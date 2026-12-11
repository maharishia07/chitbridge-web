'use strict';
/* OWNS: the machine-readable result of one walk run (JSON next to findings.txt), the walk feed of the coverage map (Athi 11 Dec: "feed walk results into the coverage map").
   One file per run: <shots>/walk-result-<name>.json, schema walk-result/1. Per step: id, text, verdict PASS|FAIL|NOTE, route (the page/view the map knows), url, testids and labels pressed,
   endpoints called (METHOD /path, ids as :id, with the status), shots (new png files in the shots folder during the step). Per values cell: hand value against screen value.
   It only RECORDS: it never changes what a walk tests or how a step passes. The docs collector (toolset/coverage/walk-feed.cjs) turns a PASS that cites a shot into "proven by walk".
   CALLED BY: e2e/walk-circle-fresh.cjs, e2e/firm-parity-connect.cjs.  SHAs: env WALK_API_SHA / WALK_WEB_SHA (the box runners pass them); the collector checks them against develop, the script never claims "develop". */
const fs = require('fs'), path = require('path');
const ISO = () => new Date().toISOString();
/** "GET https://x/api/books/entries/123e4567-...?x=1" -> "GET /api/books/entries/:id" (the register's own key shape) */
function endpointKey(method, url) {
  let p = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0].split('#')[0];
  p = p.replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, '/:id').replace(/\/\d{3,}(?=\/|$)/g, '/:id');
  return method.toUpperCase() + ' ' + p;
}
const routeOf = (url, base) => { try { const u = new URL(url, base || 'http://x'); return u.pathname.replace(/^\//, '') + (u.hash || ''); } catch (_) { return ''; } };
function create({ dir, name, base, box, country, seat }) {
  const run = { schema: 'walk-result/1', name, run_id: name + '-' + ISO().slice(0, 16).replace(/[-:T]/g, ''), started: ISO(), finished: null, base: base || '', box: box || '', country: country || '',
    seat: seat || '', api_sha: process.env.WALK_API_SHA || '', web_sha: process.env.WALK_WEB_SHA || '', steps: [], values: [], parity: [], screen_cells: [], screen_api: null, findings: [] };
  let cur = null, page = null;
  const listPng = () => { try { return fs.readdirSync(dir).filter((f) => /\.png$/.test(f)).map((f) => [f, fs.statSync(path.join(dir, f)).mtimeMs]); } catch (_) { return []; } };
  const api = {
    run,
    /** hook the page: every /api response is credited to the step being run; every click leaves its data-testid and label */
    async attach(pg, ctx) {
      page = pg;
      pg.on('response', (r) => { try { const u = r.url(); if (cur && u.includes('/api/') && !u.includes('/events/stream')) cur.api[endpointKey(r.request().method(), u)] = r.status(); } catch (_) {} });
      try {
        await (ctx || pg.context()).addInitScript(() => {
          document.addEventListener('click', (e) => {
            try {
              const t = e.target && e.target.closest && e.target.closest('[data-testid],button,a,[role=button],[role=tab],[role=menuitem]'); if (!t) return;
              const a = JSON.parse(sessionStorage.__wr || '[]'); a.push([t.getAttribute('data-testid') || '', String(t.getAttribute('aria-label') || t.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60)]);
              sessionStorage.__wr = JSON.stringify(a.slice(-300));
            } catch (_) {}
          }, true);
        });
      } catch (_) {}
    },
    begin(id, text) { cur = { id, text: String(text).slice(0, 240), t0: Date.now(), api: {}, shots0: new Map(listPng()) }; },
    /** verdict: 'PASS' | 'FAIL' | 'NOTE'; route = the page/view the map knows (e.g. accounts.html#bank) */
    async end(verdict, saw, route) {
      if (!cur) return; const c = cur; cur = null; let clicks = [];
      try { if (page) clicks = await page.evaluate(() => { const a = JSON.parse(sessionStorage.__wr || '[]'); sessionStorage.__wr = '[]'; return a; }); } catch (_) {}
      const shots = listPng().filter(([f, m]) => !c.shots0.has(f) || c.shots0.get(f) < m).map(([f]) => f);
      let url = ''; try { url = page ? page.url() : ''; } catch (_) {}
      run.steps.push({ id: c.id, text: c.text, verdict, saw: String(saw || '').slice(0, 300), route: route || routeOf(url, run.base), url: routeOf(url, run.base),
        testids: [...new Set(clicks.map((x) => x[0]).filter(Boolean))], labels: [...new Set(clicks.map((x) => x[1]).filter(Boolean))].slice(0, 60),
        endpoints: Object.entries(c.api).map(([k, s]) => ({ key: k, status: s })), shots, secs: Math.round((Date.now() - c.t0) / 1000) });
    },
    /** a step that records without a browser page of its own (a script that drives several contexts) */
    row(id, text, verdict, saw, o) { run.steps.push(Object.assign({ id, text: String(text).slice(0, 240), verdict, saw: String(saw || '').slice(0, 300), route: '', url: '', testids: [], labels: [], endpoints: [], shots: [], secs: 0 }, o || {})); },
    /** one values cell: figure id, what it is, the hand value, the screen it was read on, the amounts read there, state ok|bad|nr */
    value(fig, what, hand, screen, seen, state) { run.values.push({ fig, what: String(what).slice(0, 120), hand, screen, seen: (seen || []).slice(0, 8), state }); },
    /** SCREEN = API (11 Dec): every hooked figure a screen showed, with the api figure for the same shop, seat and as-at: { cells:[{screen,seat,shop,key,shown_minor,api_value,state,shot,window}], summary } (lib/screen-figures.cjs) */
    screenApi(o) { run.screen_cells = o.cells.map((c) => ({ screen: c.screen, seat: c.seat, shop: c.shop, key: c.key, tid: c.tid, shown_minor: c.shown_minor, api_value: c.api_value || null, window: c.window || {}, state: c.state, why: c.why || '', shot: c.shot || '' })); run.screen_api = { summary: o.summary, hooks: o.hooks || [], missing_hooks: o.missing_hooks || [], api_routes: o.api_routes || [] }; },
    /** a parity cell: owner against firm, figure by figure */
    parity(o) { run.parity.push(o); },
    findings(list) {
      run.findings = list.map((t) => {
        const s = String(t), k = /^(APP red|APP\?|APP)(?! CHECK ok)/.exec(s) || /^(NOTE|SCRIPT|NAV|REACH|DESIGN\?)/.exec(s), st = /\b(C\d{2}[a-z]?)\b/.exec(s);
        return { kind: k ? k[1] : 'FINDING', step: st ? st[1] : '', text: s.slice(0, 400) };
      });
    },
    write(extra) { run.finished = ISO(); Object.assign(run, extra || {}); try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'walk-result-' + name + '.json'), JSON.stringify(run, null, 1) + '\n'); } catch (e) { console.log('walk-result not written: ' + e.message); } },
  };
  return api;
}
module.exports = { create, endpointKey, routeOf };
