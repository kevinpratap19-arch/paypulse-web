#!/bin/bash
# Signs the tested page and puts it on the "live" branch, where the app looks for it.
set -e
git fetch --depth 1 origin live 2>/dev/null && git show FETCH_HEAD:update.json > /tmp/live.json 2>/dev/null || rm -f /tmp/live.json
node tools/sign.mjs index.html out /tmp/live.json
BUILD=$(cat out-build.txt)
cd out
git init -q -b live
git add -A
git -c user.name="PayPulse publisher" -c user.email="actions@users.noreply.github.com" commit -q -m "Page $BUILD"
git push -q --force "https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git" live
echo "### Version $BUILD is live" >> "$GITHUB_STEP_SUMMARY"
