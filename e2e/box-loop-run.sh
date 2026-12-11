#!/bin/sh
# box-loop-run.sh - ONE pass: circle walk (owner), then firm connect + parity for the SAME fresh owner (adviser and auditor).
# Pass WALK_API_SHA and WALK_WEB_SHA (the shas the box runs) so the coverage feed can prove the run was on develop.
# Book sit-au first: sh toolset/box-book.sh --wait=5 sit-au <lane> "<job>" 90. Usage: BOX_LANE=<lane> sh e2e/box-loop-run.sh [name]
D=$(cd "$(dirname "$0")" && pwd); OUT=${TMPDIR:-/tmp}; N=${1:-loop}
sh $D/box-circle-run.sh > $OUT/$N-circle.log 2>&1
OWN=$(grep -o "circlewalk-[0-9]*@test.chitbridge" $OUT/$N-circle.log | head -1 | sed 's/@.*//')
echo "owner seat: $OWN"; [ -n "$OWN" ] || { echo "no owner seat in the circle log"; exit 1; }
SCRIPT=firm-parity-connect.cjs sh $D/box-script-run.sh --owner=$OWN > $OUT/$N-parity.log 2>&1
grep -E "^total|^C[0-9]+ ·" $OUT/$N-circle.log | tail -3 | cut -c1-200; grep -E "^FC|^EQUAL|^DIFF|^NO-FIRM" $OUT/$N-parity.log | cut -c1-260
