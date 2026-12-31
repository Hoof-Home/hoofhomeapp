// The short messages at the bottom ("£100 from Olivia recorded") never cover a page's own fixed button or typing box.
const { test, ok, wait } = require('../support/helpers');

const over = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const bottom = (box) => Math.round(box.y + box.height);

/** Where the message with these words in it is: all of the dark panel, not only the words. */
const panel = async (page, text) => {
  const words = page.getByText(text).filter({ visible: true }).last();
  await words.waitFor();
  await wait(350); // it slides in
  return words.evaluate((el) => {
    while (getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)') el = el.parentElement;
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  });
};

for (const size of ['phone', 'computer']) {
  const tag = size === 'computer' ? '@computer' : [];

  test(`a part payment leaves Record a payment free, ${size}`, { tag }, async ({ go, tap, fill, see, db, page }) => {
    await go('/invoice/i2');
    await tap('Record a payment');
    await fill('How much?', '100');
    await tap(/Record £100/);
    const message = await panel(page, /£100.* recorded/);
    const button = await page.getByRole('button', { name: 'Record a payment' }).last().boundingBox();
    ok(!over(message, button), `it covers the button: it ends at ${bottom(message)}, and the button starts at ${button.y}`);
    ok(button.y - bottom(message) < 60, 'and sits just above it');
    await tap(/^Undo/);
    await see('£872.00');
    ok(!(await db()).payments.some((p) => p.invoiceId === 'i2'), 'undone');
  });

  test(`after leaving a page with a button, it’s back at the bottom, ${size}`, { tag }, async ({ go, tap, fill, page }) => {
    await go('/noticeboard');
    await tap('Post');
    await fill('Headline', 'Gate code');
    await fill('Details', 'It has changed');
    await tap('Post it');
    const message = await panel(page, 'On the noticeboard');
    // The bottom of the page, or of what's above the bars fixed there: the tabs, and on the sample yard the one that says so.
    const floor = await page.evaluate(() => {
      const about = [...document.querySelectorAll('[role=button]')].filter((b) => /^Sample yard/.test(b.ariaLabel));
      const bars = [...document.querySelectorAll('[role=tablist]'), ...about.map((b) => b.parentElement)];
      const tops = bars.map((bar) => bar.getBoundingClientRect()).filter((r) => r.top > innerHeight / 2 && r.width > 300);
      return Math.min(innerHeight, ...tops.map((r) => r.top));
    });
    const gap = floor - bottom(message);
    ok(gap >= 0 && gap < 40, `at the bottom: it ends at ${bottom(message)}, and the bottom is ${floor}`);
  });

  test(
    `in a chat it leaves the typing box free, ${size}`,
    { tag: ['@server'].concat(tag) },
    async ({ go, fill, tap, see, signal, page }) => {
      await go('/thread/u_olivia');
      await signal.off();
      await fill('Write a message', 'Hello');
      await tap('Send', { exact: true });
      await see(/will be saved when/, { timeout: 20000 });
      await signal.on();
      await tap('Try again');
      const message = await panel(page, /Back online/);
      const box = await page.getByLabel('Write a message').boundingBox();
      ok(!over(message, box), `it covers the box: it ends at ${bottom(message)}, and the box starts at ${box.y}`);
    },
  );
}
