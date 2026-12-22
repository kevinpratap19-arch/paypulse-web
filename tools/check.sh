#!/bin/bash
# Tests the page in Chrome. Used by .github/workflows/publish.yml
set -e
if [ ! -f index.html ]; then
  echo "::error::There is no index.html at the top of this repository. The page must be named exactly index.html."
  exit 1
fi
npm install --no-save --no-package-lock --ignore-scripts playwright@1.49.1
command -v google-chrome || npx playwright install --with-deps chromium
node tests/statements.test.mjs
node tests/data.test.mjs
node tests/bank-sms.test.mjs
