/* ACC-510 SIT step 1: a FRESH AU shop (GST registered, books enabled today) for the bank-statement re-walk. Handle is printed; the browser step signs in as it.
   usage: node acc510-setup.cjs <handle>   (sit-au; uses toolset/sitfull au-lib: register + tester-code sign-in; test seats are <handle>@test.chitbridge) */
process.env.CB_API_DIR = process.env.CB_API_DIR || 'C:/dev/chitbridge-api';
process.env.VIDEO_BOX = 'sit-au';
const A = require('C:/dev/toolset/sitfull/au-lib.cjs');
const handle = process.argv[2];
(async () => {
  const c = await A.register(handle, 'Fresh Walk Cafe 510 Pty Ltd (SIT)', { country: 'AU', currency_code: 'AUD', timezone: 'Australia/Sydney' });
  const cs = await c.get('/api/governance/country-setup');
  if (!cs.body.done) A.row('510-1', 'PUT country-setup AU', await c.put('/api/governance/country-setup', { country: 'AU', particulars: { period: 'quarterly', basis: 'cash' }, currency: 'AUD', fy_start_month: 7, timezone: 'Australia/Sydney', tax: { registered: true, number: '00000000019', scheme: 'regular' }, source: { country: 'au-audit', currency: 'au-audit', fy_start_month: 'au-audit', tax: 'au-audit' } }));
  A.row('510-2', 'POST books/enable', await c.post('/api/books/enable', { walkin_grain: 'bill' }));
  const st = await c.get('/api/books/status'); A.row('510-3', 'GET books/status', st, JSON.stringify(st.body).slice(0, 300));
})().catch((e) => console.log('FATAL', e.message));
