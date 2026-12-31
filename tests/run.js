// `npm test`: builds the app, starts what the tests need on this computer, runs them, and stops it all again.
//
//   npm test                          everything
//   npm test -- money                 the web app's tests in app/money.js
//   npm test -- -g "part of a month"  the web app's tests with these words in their name
//   npm test -- --project sample      the web app's tests on the sample yard (or: server)
//   npm test -- phone                 the iPhone and Android apps' tests
//   npm test -- phone -t "a photo"    those of them with these words in their name
//   npm test -- rules                 the database's own rules
//
// Anything else after `--` goes to Playwright, or after "phone" to Jest, so their own options work too, such as --headed.
// README.md says what's tested, and how to write a test.
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { APP, CONNECT, FUNCTIONS, LIVE, SAMPLE, SERVER } = require('./support/places');

/** Something the person has to put right, said plainly, without a list of the code that noticed. */
class Stop extends Error {}

/** With DAYS set, it's as if it were that many days from now, which only the web app's tests of the sample yard can do. */
const DAYS = !!process.env.DAYS;
const [first, ...others] = process.argv.slice(2);
const part = ['phone', 'rules'].includes(first) ? first : first || DAYS ? 'web' : 'everything';
const wanted = (name) => part === name || part === 'everything';
const options = part === 'web' ? process.argv.slice(2) : others;

const say = (line) => console.log(line);
const time = (from) => {
  const seconds = Math.round((Date.now() - from) / 1000);
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
};

/** Checks everything's here, and says how to get anything that isn't. */
async function check() {
  if (DAYS && part !== 'web') throw new Stop('DAYS is only for the web app’s tests.');
  const has = (file) => fs.existsSync(path.join(APP, file));
  if (!has('node_modules/expo')) throw new Stop('The app’s own packages aren’t here yet. Run: npm ci');
  if (!has('tests/node_modules/@playwright/test')) {
    throw new Stop('The tests have tools of their own, which aren’t here yet. Run: npm ci --prefix tests');
  }
  if (wanted('web') && !require('./playwright.config').use.launchOptions.executablePath) {
    throw new Stop('The tests’ browser isn’t here yet. Run: npm exec --prefix tests -- playwright install chromium');
  }
  if (!DAYS && !require('./support/database').findPostgres()) {
    throw new Stop(
      'The tests need Postgres, for a stand-in for the server. They start one of their own: it only has to be installed.\n' +
        'On a Mac: brew install postgresql@16. On Ubuntu or Debian: sudo apt-get install postgresql',
    );
  }
  for (const port of [SAMPLE, LIVE, SERVER, CONNECT, FUNCTIONS]) {
    const free = await new Promise((done) => {
      const probe = net.createServer().once('error', () => done(false));
      probe.listen(port, '127.0.0.1', () => probe.close(() => done(true)));
    });
    if (!free) throw new Stop(`Something else is using port ${port}, which the tests need. Are they running already?`);
  }
}

/** What's to be stopped at the end, last first. */
const started = [];
async function tidyUp() {
  while (started.length) await started.pop()();
}

/** Runs one of the tools, showing what it says, and gives back whether all was well. */
function run(script, args) {
  return new Promise((done) => {
    const at = spawn(process.execPath, [path.join(__dirname, 'node_modules', script), ...args], { cwd: APP, stdio: 'inherit' });
    started.push(() => at.kill());
    at.on('close', (code) => done(code === 0));
  });
}

/** The database's own rules about who may see and change what: each file is a list of checks, written in SQL. */
function rules(database) {
  const folder = path.join(APP, 'supabase/tests');
  const results = fs.readdirSync(folder).map((file) => {
    const { worked, said } = database.run(path.join(folder, file));
    const passed = said.match(/ok: /g)?.length ?? 0;
    say(worked ? `  ${file}: ${passed} checks passed` : `  ${file}:\n${said.replace(/.*NOTICE: +ok: .*\n/g, '')}`);
    return worked;
  });
  return results.every(Boolean);
}

async function web() {
  const began = Date.now();
  const build = require('./support/build');
  const startSite = require('./support/site');
  say('Building the app…');
  const builds = await Promise.all([build('sample'), !DAYS && build('live')]);
  say(builds.some((b) => b.made) ? `Built, in ${time(began)}.` : 'It hasn’t changed since the last build, so that’s used again.');
  for (const [i, port] of [SAMPLE, LIVE].entries()) {
    if (builds[i]) started.push((await startSite(builds[i].dir, { port })).close);
  }
  return run('@playwright/test/cli.js', ['test', '--config', path.join(__dirname, 'playwright.config.js'), ...options]);
}

/** Their packages have things to say about each other, which is what --silent is for. */
const phone = () => run('jest/bin/jest.js', ['--config', path.join(__dirname, 'jest.config.js'), '--silent', ...options]);

async function main() {
  const began = Date.now();
  await check();
  let database;
  if (!DAYS) {
    const { findPostgres, startDatabase } = require('./support/database');
    database = startDatabase(findPostgres());
    started.push(database.stop);
    const functions = wanted('web') && (await require('./support/connect')({ stripe: CONNECT, port: FUNCTIONS, server: SERVER }));
    if (functions) started.push(functions.close);
    const server = await require('./support/server')({ port: SERVER, database: database.config, functions: functions?.at });
    started.push(server.close);
  }

  const results = [];
  for (const [name, title, test] of [
    ['rules', 'The database’s own rules', rules],
    ['web', 'The web app', web],
    ['phone', 'The iPhone and Android apps', phone],
  ]) {
    if (!wanted(name)) continue;
    say(`\n${title}`);
    results.push([title, await test(database)]);
  }

  say('');
  for (const [title, passed] of results) say(`${passed ? '✓' : '✗'} ${title}`);
  const passed = results.every(([, p]) => p);
  say(`${passed ? 'Everything passed' : 'Something failed: see above'}, in ${time(began)}.`);
  return passed;
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => void tidyUp().finally(() => process.exit(130)));
main()
  .catch((e) => {
    console.error(e instanceof Stop ? e.message : e);
    return false;
  })
  .then(async (passed) => {
    await tidyUp();
    process.exit(passed ? 0 : 1);
  });
