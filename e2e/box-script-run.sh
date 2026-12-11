#!/bin/sh
# boxrun.sh [walk args] - run the circle walk ON sit-au in the box's browser container (Athi 10 Dec: nothing heavy on the laptop).
# Sends the script + e2e/lib + the walk panel, runs inside the image with host network, copies the shots and findings back. The tester code is read from the api container (never printed).
WEB=${WEB:-C:/dev/.wt/showwalk-web}; W=/home/ubuntu/parity
SCRIPT=${SCRIPT:-firm-parity-box.cjs}
HOST=$(node C:/dev/toolset/sit-servers.cjs ip sit-au); KEY=$HOME/.ssh/sit_oracle; SSH="ssh -o ConnectTimeout=15 -i $KEY ubuntu@$HOST"
$SSH "mkdir -p $W/e2e/shots $W/e2e/lib $W/public && rm -f $W/e2e/shots/*" || exit 1
tar -C $WEB -cf - e2e/$SCRIPT e2e/lib | $SSH "tar -C $W -xf -" || exit 1
# SCREEN = API (11 Dec): the parity script joins the screens to the api-compare readers; PATHCHECK_DIR picks the checkout the two files come from
PC=${PATHCHECK_DIR:-C:/dev/toolset/pathcheck}; tar -C $PC -cf - api-compare.cjs compare.cjs | $SSH "mkdir -p $W/e2e/lib/pathcheck && tar -C $W/e2e/lib/pathcheck -xf -" || exit 1
SCRIPT=${SCRIPT:-firm-parity-box.cjs}; ARGS="$*"
$SSH "cd $W && TC=\$(docker exec cbnet-api-1 printenv TESTER_CODE) && docker run --rm --network host --user \$(id -u):\$(id -g) -e HOME=/tmp -e BOX_RUN=1 -e WALK_API_SHA=\"$WALK_API_SHA\" -e WALK_WEB_SHA=\"$WALK_WEB_SHA\" -e TC=\"\$TC\" --ipc=host --cpus 1.5 --memory 3g -v $W:/w -w /w mcr.microsoft.com/playwright:v1.65.1-jammy sh -c 'cd /w && { [ -d node_modules/@playwright/test ] || npm i @playwright/test@1.65.1 --no-save --no-audit --no-fund >/w/npm.log 2>&1; }; NODE_PATH=/w/node_modules timeout 2400 node e2e/$SCRIPT --base=https://$(echo $HOST | tr . -).sslip.io $ARGS'"
RC=$?
mkdir -p $WEB/e2e/shots && $SSH "cd $W/e2e && tar -cf - shots" | tar -C $WEB/e2e -xf - 2>/dev/null
echo "boxrun exit $RC"
