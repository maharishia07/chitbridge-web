#!/bin/sh
# box-circle-run.sh [walk args] - run the circle walk ON a SIT box in the box's browser container (Athi 10 Dec: nothing heavy on the laptop).
# BOXNAME (default sit-au) picks the box, COUNTRY (default AU) is passed as --country=; 11 Dec 2026: one runner for the AU, IN, AE and NZ walks, one work folder and one shots folder per box so parallel runs never collide.
# Sends the script + e2e/lib + the walk panel, runs inside the image with host network, copies the shots and findings back to e2e/shots-<box>. The tester code is read from the api container (never printed).
BOXNAME=${BOXNAME:-sit-au}; COUNTRY=${COUNTRY:-AU}
HOST=$(node C:/dev/toolset/sit-servers.cjs ip $BOXNAME); KEY=$HOME/.ssh/sit_oracle; SSH="ssh -o ConnectTimeout=15 -i $KEY ubuntu@$HOST"
WEB=${WEB:-C:/dev/.wt/showwalk-web}; PANEL=C:/dev/toolset/walk-mocks/walk-panel.js; W=/home/ubuntu/circlewalk
[ "$BOXNAME" = sit-au ] || W=/home/ubuntu/circlewalk-$COUNTRY
$SSH "mkdir -p $W/e2e/shots $W/e2e/lib $W/public && rm -f $W/e2e/shots/*" || exit 1
tar -C $WEB -cf - e2e/lib e2e/walk-circle-fresh.cjs e2e/screen-figures.test.cjs public/config.js | $SSH "tar -C $W -xf -" || exit 1
# SCREEN = API (11 Dec): the walk joins what a screen shows to the api-compare readers (ONE comparison, docs toolset/pathcheck); PATHCHECK_DIR picks the checkout the two files come from
PC=${PATHCHECK_DIR:-C:/dev/toolset/pathcheck}; tar -C $PC -cf - api-compare.cjs compare.cjs | $SSH "mkdir -p $W/e2e/lib/pathcheck && tar -C $W/e2e/lib/pathcheck -xf -" || exit 1
cat $PANEL | $SSH "cat > $W/e2e/walk-panel.js" || exit 1
ARGS="$*"
$SSH "cd $W && API=\$(docker ps --format '{{.Names}}' | grep -- '-api-1\$' | head -1) && TC=\$(docker exec \$API printenv TESTER_CODE) && docker run --rm --network host --user \$(id -u):\$(id -g) -e HOME=/tmp -e BOX_RUN=1 -e WALK_API_SHA=\"$WALK_API_SHA\" -e WALK_WEB_SHA=\"$WALK_WEB_SHA\" -e TC=\"\$TC\" --ipc=host --cpus 1.5 --memory 3g -v $W:/w -w /w mcr.microsoft.com/playwright:v1.65.1-jammy sh -c 'cd /w && { [ -d node_modules/@playwright/test ] || npm i @playwright/test@1.65.1 --no-save --no-audit --no-fund >/w/npm.log 2>&1; }; NODE_PATH=/w/node_modules node e2e/screen-figures.test.cjs; NODE_PATH=/w/node_modules timeout 2400 node e2e/walk-circle-fresh.cjs --dwell=0 --box=$BOXNAME --country=$COUNTRY --base=https://$(echo $HOST | tr . -).sslip.io $ARGS'"
RC=$?
OUT=$WEB/e2e/shots; [ "$BOXNAME" = sit-au ] || OUT=$WEB/e2e/shots-$BOXNAME
mkdir -p $OUT && $SSH "cd $W/e2e/shots && tar -cf - ." | tar -C $OUT -xf - 2>/dev/null
echo "boxrun exit $RC ($BOXNAME $COUNTRY, shots in $OUT)"
