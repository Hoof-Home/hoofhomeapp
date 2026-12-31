// The menu, and going back.
const { test } = require('../support/helpers');

for (const [size, tag, role] of [
  ['phone', [], 'tab'],
  ['computer', ['@computer'], 'link'],
]) {
  test(`the browser’s Back goes to the page they were last on, ${size}`, { tag }, async ({ go, tap, arrive, page }) => {
    await go('/yard');
    for (const [name, url] of [
      [/^Horses/, '/yard/horses'],
      [/^Diary/, '/yard/diary'],
      [/^Billing/, '/yard/billing'],
      [/^Diary/, '/yard/diary'],
    ]) {
      await tap(name, { role });
      await arrive(url);
    }
    for (const url of ['/yard/billing', '/yard/diary', '/yard/horses', '/yard']) {
      await page.goBack();
      await arrive(url);
    }
    await page.goForward();
    await arrive('/yard/horses');
  });

  test(`and from a horse and its owner, through each in turn, ${size}`, { tag }, async ({ go, tap, arrive, page }) => {
    await go('/yard');
    await tap(/^Horses/, { role });
    await tap(/^Pip Top 2/, { role: 'link' });
    await arrive('/horse/h_pip');
    await tap('Olivia Bennett', { role: 'link' });
    await arrive('/client/u_olivia');
    await tap('Back');
    await arrive('/horse/h_pip');
    await page.goBack();
    await arrive('/yard/horses');
    await page.goBack();
    await arrive('/yard');
  });
}
