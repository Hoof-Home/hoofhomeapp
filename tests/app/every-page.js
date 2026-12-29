// Opens every page as each kind of person, looking for errors, odd words, sideways scrolling and bad titles, and on the
// server for anything refused.
const { test, ok } = require('../support/helpers');
const pages = require('../support/pages');

const PARTS = 3; // so that several can be done at once
for (const [who, tag, urls] of [
  ['yard owner', [], pages.yard],
  ['staff', ['@staff'], pages.staff],
  ['horse owner', ['@olivia'], pages.olivia],
  ['nobody signed in', ['@nobody'], pages.nobody],
])
  for (const size of ['phone', 'computer'])
    for (let part = 1; part <= PARTS; part++)
      test(
        `${who}, ${size}, part ${part}`,
        { tag: size === 'computer' ? [...tag, '@computer'] : tag },
        async ({ go, page, text }) => {
          const wrong = [];
          for (const url of urls.filter((_, i) => i % PARTS === part - 1)) {
            await go(url);
            await page.waitForTimeout(250);
            const said = await text();
            const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
            const title = await page.title();
            if (over > 0) wrong.push(`${url} scrolls sideways by ${over}`);
            if (pages.WRONG.test(said)) wrong.push(`${url} shows ${pages.WRONG.exec(said)[0]}`);
            if (/couldn’t be saved/.test(said)) wrong.push(`${url} says a change couldn’t be saved`);
            if (!/^[^a-z].* · Hoof & Home$/.test(title)) wrong.push(`${url} is titled ${title}`);
          }
          ok(!wrong.length, wrong.join('\n'));
        },
      );
