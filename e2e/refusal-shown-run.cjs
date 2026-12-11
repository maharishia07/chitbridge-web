'use strict';
/* e2e/refusal-shown-run.cjs — runs e2e/refusal-shown.pw.cjs in the browser image on a booked SIT box and prints its lines (laneRefusalShown proof, by hand, never CI).
   OWNS     signing a fresh qa-refusal-* shop in on the box under test, shipping the pw script and the token to the browser host, one docker run, the screenshots copied back to OUT.
   CALLED BY by hand after: box-book.sh <box> <lane> ..., sit-level.sh with LEVEL_WEB_REF=develop (red) or the PR branch (green).
   USAGE    node e2e/refusal-shown-run.cjs <box> [--host <box>] [--out <dir>]   (the host defaults to the box itself; sit-grund has the image when it is free: CB_ERRCAP_NM names the node_modules dir under ~)
   CARD     29-qa-test-tooling-ux-locale-and-design-system */
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const TOOLS = process.env.CB_TOOLSET || 'C:/dev/toolset';
const L = require(TOOLS + '/sitfull/lib.cjs'), REG = require(TOOLS + '/sit-servers.cjs');
process.env.CB_DEVICE_ID = 'refusal-dev';
const argAt = (flag, fallback) => (process.argv.indexOf(flag) > 0 ? process.argv[process.argv.indexOf(flag) + 1] : fallback);
const box = process.argv[2], host = argAt('--host', box), out = argAt('--out', path.join(os.tmpdir(), 'refusal-shots'));
const KEY = path.join(os.homedir(), '.ssh/sit_oracle');
const ssh = (ip, cmd, input) => cp.execFileSync('ssh', ['-o', 'ConnectTimeout=15', '-i', KEY, 'ubuntu@' + ip, cmd], { encoding: 'utf8', input, maxBuffer: 1 << 28, windowsHide: true });
(async () => {
  const BOX = REG.byName(box), HOST = REG.byName(host);
  const handle = 'qa-refusal-' + Date.now().toString(36), email = handle + '@test.chitbridge';
  await L.raw(box, 'POST', '/api/entities/register', null, { email, user_id: handle, display_name: 'QA refusal shown', context: { country: 'AU', currency_code: 'AUD', timezone: 'Australia/Sydney' } });
  let token = null;
  for (const otp of L.codes(box)) { const verified = await L.raw(box, 'POST', '/api/entities/verify', null, { email, otp }); if (verified.ok) { token = verified.body.token; break; } }
  if (!token) throw new Error('no token on ' + box);
  const health = await L.raw(box, 'GET', '/health');
  console.log('box', box, 'web', BOX.web_base, 'commit', health.body && health.body.commit);
  ssh(HOST.ip, 'mkdir -p ~/refusal-proof/shots && cat > ~/refusal-proof/token.txt', token);
  ssh(HOST.ip, 'cat > ~/refusal-proof/pw.cjs', fs.readFileSync(path.join(__dirname, 'refusal-shown.pw.cjs'), 'utf8'));
  const run = 'docker run --rm --network host -v $HOME/' + (process.env.CB_ERRCAP_NM || 'walk') + '/node_modules:/w/node_modules:ro -v $HOME/refusal-proof:/e -e NODE_PATH=/w/node_modules -e BASE=' + BOX.web_base + ' -e TOKEN_FILE=/e/token.txt -e DEVICE=refusal-dev -e OUT=/e/shots mcr.microsoft.com/playwright:v1.65.1-jammy node /e/pw.cjs 2>&1';
  let text; try { text = ssh(HOST.ip, run); } catch (failure) { text = String(failure.stdout || '') + '\nCONTAINER-EXIT ' + failure.status; }
  ssh(HOST.ip, 'rm -f ~/refusal-proof/token.txt');
  console.log(text);
  fs.mkdirSync(out, { recursive: true });
  for (const shot of ['practice-door', 'grant-screen']) {
    try { cp.execFileSync('scp', ['-q', '-i', KEY, 'ubuntu@' + HOST.ip + ':refusal-proof/shots/' + shot + '.png', path.join(out, shot + '.png')], { windowsHide: true }); } catch (failure) { console.log('no screenshot ' + shot); }
  }
  console.log('screenshots in', out);
})();
