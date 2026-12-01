#!/usr/bin/env bash
# Installs Playwright's Chromium for the CI browser jobs, and its system packages only when the
# runner needs them. The browser itself is cached in ~/.cache/ms-playwright by an `actions/cache`
# step keyed by the Playwright version (#362); on a cache hit `playwright install` skips the
# download.
#
# The GitHub-hosted Ubuntu image already has the shared libraries Chromium needs (it ships Chrome
# itself), so the script first launches the browser: when it starts, nothing else is installed and
# no `apt` run costs the job a minute. Only when the launch fails are the packages installed
# (`playwright install-deps`, from the Ubuntu mirrors). When those are down too the job goes on
# with the browser alone and the tests fail on their own if a library is really missing (no
# screenshot test depends on system fonts: the visual suite runs in Playwright's container).
#
# PLAYWRIGHT_FORCE_DEPS=true installs the packages without trying the launch (a runner image
# change that breaks rendering without breaking the launch, for example a missing font).
#
# Usage: tools/ci/install-chromium.sh
set -euo pipefail

npx playwright install chromium

launches() {
  node -e "
    const { chromium } = require('playwright-core');
    chromium.launch().then((browser) => browser.close()).then(
      () => process.exit(0),
      (error) => { console.error(String(error).split('\n')[0]); process.exit(1); },
    );
  "
}

if [ "${PLAYWRIGHT_FORCE_DEPS:-}" != "true" ] && launches; then
  echo "Chromium starts on this runner: no system packages to install"
  exit 0
fi

echo "Installing the system packages for Chromium"
timeout 600 npx playwright install-deps chromium || {
  echo "::warning::System packages for Chromium failed to install (Ubuntu mirror?); using the browser only"
}
