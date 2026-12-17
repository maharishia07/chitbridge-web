#!/bin/sh
# run-party.sh <COUNTRY>... - run the lane's click proof ON the booked SIT box (BOXNAME, default sit-in) in its browser container; shots come back to the lane folder.
# The tester code is read from the api container, never printed.
BOXNAME=${BOXNAME:-sit-in}; WEB=${WEB:-$(cd "$(dirname "$0")/.." && pwd)}; SCRIPT=${SCRIPT:-e2e/box-cc1217-party-number.cjs}
HOST=$(node C:/dev/toolset/sit-servers.cjs ip $BOXNAME); KEY=$HOME/.ssh/sit_oracle; SSH="ssh -o ConnectTimeout=15 -i $KEY ubuntu@$HOST"; W=/home/ubuntu/cc1217
$SSH "rm -rf $W && mkdir -p $W/e2e/shots" || exit 1
tar -C "$WEB" -cf - $SCRIPT | $SSH "tar -C $W -xf -" || exit 1
URL=https://$(echo $HOST | tr . -).sslip.io; IMG=mcr.microsoft.com/playwright:v1.65.1-jammy
for CC in "$@"; do
  $SSH "cd $W && API=\$(docker ps --format '{{.Names}}' | grep -- '-api-1\$' | head -1) && TC=\$(docker exec \$API printenv TESTER_CODE) && docker run --rm --network host --user \$(id -u):\$(id -g) -e HOME=/tmp -e BOX_RUN=1 -e TC=\"\$TC\" --ipc=host --cpus 1.5 --memory 3g -v $W:/w -w /w $IMG sh -c 'cd /w && { [ -d node_modules/@playwright/test ] || npm i @playwright/test@1.65.1 --no-save --no-audit --no-fund >/w/npm.log 2>&1; }; NODE_PATH=/w/node_modules timeout 600 node $SCRIPT --country=$CC --base=$URL'"
  echo "country $CC exit $?"
done
OUT=$WEB/e2e/shots-cc1217-$BOXNAME; mkdir -p $OUT && $SSH "cd $W/e2e/shots && tar -cf - ." | tar -C $OUT -xf - 2>/dev/null
echo "shots in $OUT"
