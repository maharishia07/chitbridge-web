#!/bin/sh
# box-crm265-run.sh - CRM-265 proof ON a SIT box (book it first: box-book.sh --wait sit-au <lane> ...). Runs e2e/box-crm265-add-tax.cjs in the box's browser container twice:
# mode fixed (this branch's cap-crm-add.js) must pass; mode base (origin/develop's) must FAIL (no tax box, the bill asks). Then the stored unit test in a node container: this branch passes, develop's fails.
# BOXNAME (default sit-au). Sends only files; the tester code is read from the api container, never printed. Shots come back to e2e/shots-crm265-<box>.
BOXNAME=${BOXNAME:-sit-au}; WEB=${WEB:-$(cd "$(dirname "$0")/.." && pwd)}
HOST=$(node C:/dev/toolset/sit-servers.cjs ip $BOXNAME); KEY=$HOME/.ssh/sit_oracle; SSH="ssh -o ConnectTimeout=15 -i $KEY ubuntu@$HOST"; W=/home/ubuntu/crm265
UNIT=crm-add-tax-number.test.cjs
$SSH "rm -rf $W && mkdir -p $W/e2e/shots $W/ut/tests $W/ut/public/app $W/ut2/tests $W/ut2/public/app" || exit 1
tar -C "$WEB" -cf - e2e/box-crm265-add-tax.cjs | $SSH "tar -C $W -xf -" || exit 1
cat "$WEB/public/app/cap-crm-add.js" | $SSH "cat > $W/e2e/cap-crm-add.fixed.js; cp $W/e2e/cap-crm-add.fixed.js $W/ut/public/app/cap-crm-add.js"
git -C "$WEB" show origin/develop:public/app/cap-crm-add.js | $SSH "cat > $W/e2e/cap-crm-add.base.js; cp $W/e2e/cap-crm-add.base.js $W/ut2/public/app/cap-crm-add.js"
cat "$WEB/public/app/party-id.js" | $SSH "cat > $W/ut/public/app/party-id.js; cp $W/ut/public/app/party-id.js $W/ut2/public/app/party-id.js"
cat "$WEB/tests/$UNIT" | $SSH "tee $W/ut/tests/t.cjs > $W/ut2/tests/t.cjs"
URL=https://$(echo $HOST | tr . -).sslip.io
IMG=mcr.microsoft.com/playwright:v1.65.1-jammy
for MODE in fixed base; do
  $SSH "cd $W && API=\$(docker ps --format '{{.Names}}' | grep -- '-api-1\$' | head -1) && TC=\$(docker exec \$API printenv TESTER_CODE) && docker run --rm --network host --user \$(id -u):\$(id -g) -e HOME=/tmp -e BOX_RUN=1 -e TC=\"\$TC\" --ipc=host --cpus 1.5 --memory 3g -v $W:/w -w /w $IMG sh -c 'cd /w && { [ -d node_modules/@playwright/test ] || npm i @playwright/test@1.65.1 --no-save --no-audit --no-fund >/w/npm.log 2>&1; }; NODE_PATH=/w/node_modules timeout 600 node e2e/box-crm265-add-tax.cjs --mode=$MODE --base=$URL --box=$BOXNAME'"
  echo "browser walk mode=$MODE exit $?"
done
for D in ut ut2; do
  $SSH "docker run --rm -v $W/$D:/u -w /u/tests $IMG node t.cjs"; echo "unit test on $D (ut = this branch, ut2 = develop) exit $?"
done
OUT=$WEB/e2e/shots-crm265-$BOXNAME; mkdir -p $OUT && $SSH "cd $W/e2e/shots && tar -cf - ." | tar -C $OUT -xf - 2>/dev/null
echo "shots in $OUT"
