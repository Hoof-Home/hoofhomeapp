// How the tests of the web app are run. `npm test` starts everything they need first: see run.js and README.md.
const fs = require('fs');
const os = require('os');
const { chromium, defineConfig } = require('@playwright/test');
const { LIVE, SAMPLE } = require('./support/places');

// The browser that goes with this version of Playwright, or one that's on this computer already.
const browser = [chromium.executablePath(), '/opt/pw-browsers/chromium'].find((b) => fs.existsSync(b));

module.exports = defineConfig({
  testDir: 'app',
  testMatch: '*.js',
  outputDir: '.out/failures',
  fullyParallel: true,
  // Most of a test is waiting for the app to do something, so there can be more of them at once than there are processors.
  workers: Math.ceil(os.availableParallelism() * 1.5),
  timeout: 90_000,
  forbidOnly: !!process.env.CI,
  reporter: [[process.stdout.isTTY ? 'line' : 'dot']],
  use: {
    permissions: ['clipboard-read', 'clipboard-write'],
    screenshot: 'only-on-failure',
    // The copy of the app that a browser keeps gets in the way of tests that aren't about it (opening.js is).
    serviceWorkers: 'block',
    launchOptions: {
      executablePath: browser,
      // Nothing can go out: the browser can only find this computer.
      args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    },
  },
  // The same tests twice: on the sample yard, which is kept in the browser, and on a server, as the live app is.
  projects: [
    {
      name: 'sample',
      grepInvert: /@server/,
      testIgnore: ['opening.js', 'signal.js'], // these are about the server
      use: { baseURL: `http://127.0.0.1:${SAMPLE}` },
    },
    // The server's clock can't be moved, so with DAYS set only the sample yard's tests are run.
    ...(process.env.DAYS
      ? []
      : [{ name: 'server', grepInvert: /@sample/, use: { baseURL: `http://127.0.0.1:${LIVE}`, server: true } }]),
  ],
});
