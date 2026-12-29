// The web app opening with no signal at all, from the copy of it that public/sw.js keeps in the browser. Each test has a
// website of its own, which it can take down, slow down or update.
const fs = require('fs');
const path = require('path');
const { test: base, ok, same, wait } = require('../support/helpers');
const { APP, OUT } = require('../support/places');
const startSite = require('../support/site');

const LIVE = path.join(OUT, 'live');
const YARD = 'Willowbrook Farm';

const test = base.extend({
  // Asking for `api` is what signs somebody in.
  site: async ({ api, context }, give) => {
    context.setDefaultTimeout(9000);
    const site = await startSite(LIVE, { inside: 404 });
    await give(site);
    site.close();
  },
});
test.use({ serviceWorkers: 'allow' });

/** The names of the app's files that the browser has put away. */
const files = (page) =>
  page.evaluate(async () => {
    const all = await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()));
    return all.flat().map((r) => new URL(r.url).pathname);
  });
const until = async (what, check) => {
  for (const end = Date.now() + 8000; Date.now() < end; await wait(120)) {
    const found = await check().catch(() => undefined);
    if (found) return found;
  }
  throw new Error(`Waited too long for ${what}`);
};
/** Opens the app in a new tab, as you would coming back to it. */
const open = async (context, url, words = YARD) => {
  const tab = await context.newPage();
  await tab.goto(url);
  await tab.getByText(words).first().waitFor();
  return tab;
};
/** Goes to the website for the first time, and waits for the browser to have put away all it needs. */
const visit = async (page, site) => {
  await page.goto(`${site.url}/yard`);
  await page.getByText(YARD).first().waitFor();
  return until('the app to be kept', async () => {
    const have = await files(page);
    const letters = have.filter((f) => /\.ttf$/.test(f)).length;
    const yard = await page.evaluate(() => localStorage.getItem('hoofandhome:last-seen'));
    return have.includes('/') && have.some((f) => /entry/.test(f)) && letters >= 6 && yard && have;
  });
};
const goOffline = (context, site) => {
  site.down = true;
  return context.setOffline(true);
};
const version = (page) => page.evaluate(() => window.version);
const opts = { tag: '@errors-expected' };

test('one visit is enough: opens with no signal, on any page', opts, async ({ context, page, site }) => {
  const have = await visit(page, site);
  ok(
    have.every((f) => f === '/' || /_expo\/static|\/assets\//.test(f)),
    `only the app’s own files: ${have}`,
  );
  await goOffline(context, site);
  for (const at of ['/', '/yard', '/horse/h_none']) await (await open(context, site.url + at, /No signal|Willowbrook/)).close();
  const tab = await open(context, `${site.url}/yard/billing`, /No signal/);
  const missing = await tab.evaluate(() => [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family));
  same(missing, [], 'missing lettering');
});

test('it can be put on a home screen: its name and picture are there', opts, async ({ page, site }) => {
  await page.goto(`${site.url}/yard`);
  const got = await page.evaluate(() =>
    Promise.all(
      [...document.querySelectorAll('link[rel="manifest"], link[rel="apple-touch-icon"]')].map(async (link) => {
        const r = await fetch(link.href);
        return `${r.status} ${r.headers.get('content-type')}`;
      }),
    ),
  );
  same(got, ['200 application/json', '200 image/png'], 'details and picture');
});

test('with signal, a new version shows straight away', opts, async ({ context, page, site }) => {
  const before = await visit(page, site);
  site.version = 'bbbb1111';
  const tab = await open(context, `${site.url}/yard`);
  same(await version(tab), 'bbbb1111', 'version');
  const after = await until('the old version to go', async () => {
    const have = await files(tab);
    const code = have.filter((f) => /entry/.test(f));
    return code.length === 1 && /bbbb1111/.test(code[0]) && have;
  });
  const rest = (list) => list.filter((f) => !/entry/.test(f)).sort();
  same(rest(after), rest(before), 'everything else is still kept');
  await goOffline(context, site);
  same(await version(await open(context, `${site.url}/yard`)), 'bbbb1111', 'version with no signal');
});

test('weak signal: opens the one it has, and gets the new version for next time', opts, async ({ context, page, site }) => {
  await visit(page, site);
  site.version = 'cccc2222';
  site.slow = 5500;
  const started = Date.now();
  const tab = await open(context, `${site.url}/yard`);
  const took = Date.now() - started;
  ok(took > 2900, `gives the new one a chance first: opened after ${took} ms`);
  ok(took < site.slow, `doesn’t wait for ever: opened after ${took} ms`);
  same(await version(tab), undefined, 'the one it had');
  await until('the new version', async () => (await files(tab)).some((f) => /cccc2222/.test(f)));
  same(await version(await open(context, `${site.url}/yard`)), 'cccc2222', 'next time');
});

test('a page that isn’t the app’s waits for its own, however slow', opts, async ({ page, site }) => {
  await visit(page, site);
  site.slow = 4000; // longer than the app gives its own page before opening the one it has
  await page.goto(`${site.url}/unsent`, { waitUntil: 'commit' });
  await page.getByRole('heading', { name: 'The Unsent Invoice' }).waitFor();
});

test('the website having problems doesn’t stop it opening', opts, async ({ context, page, site }) => {
  await visit(page, site);
  site.broken = true;
  const tab = await open(context, `${site.url}/yard/horses`, 'Bramble');
  same(await tab.getByText('having problems').count(), 0, 'error pages');
});

test('a new version whose code didn’t come: keeps the last one whole', opts, async ({ context, page, site }) => {
  await visit(page, site);
  const html = fs.readFileSync(path.join(LIVE, 'index.html'), 'utf8').replace(/entry-[0-9a-f]+\.js/g, 'entry-dddd3333.js');
  site.files = { '/': html, '/yard': html };
  site.version = 'nothing';
  const tab = await context.newPage();
  await tab.goto(`${site.url}/yard`);
  await tab.getByRole('button', { name: 'Try again' }).waitFor();
  ok(!(await files(tab)).some((f) => /dddd3333/.test(f)), 'the missing one isn’t kept');
  await goOffline(context, site);
  await open(context, `${site.url}/yard`);
});

test('another page on the same site is left alone', opts, async ({ context, page, site }) => {
  site.files['/wrapped/'] = '<!doctype html><title>x</title><h1>Something else</h1>';
  await visit(page, site);
  await open(context, `${site.url}/wrapped/`, 'Something else');
  await wait(300);
  await goOffline(context, site);
  await open(context, `${site.url}/yard`);
});

test('it can be switched off for everyone, the way sw.js says', opts, async ({ context, page, site }) => {
  await visit(page, site);
  const instructions = fs.readFileSync(path.join(APP, 'public/sw.js'), 'utf8').match(/^ \* {3}self\.addEventListener.*$/gm);
  same(instructions.length, 2, 'lines');
  site.files['/sw.js'] = instructions.map((line) => line.slice(5)).join('\n');
  const tab = await open(context, `${site.url}/yard`);
  await until('it to go', () =>
    tab.evaluate(async () => !(await navigator.serviceWorker.getRegistrations()).length && !(await caches.keys()).length),
  );
});
