// The Unsent Invoice (public/unsent/): a page for sharing, which isn't part of the app, so it's opened without its helpers.
const { test, ok, same } = require('../support/helpers');
const phonePhoto = require('../support/photo');

const DOWNLOAD = 'Save the picture';

/** What a picture on the page is: its size, once it's been drawn. */
const picture = async (page, name) => {
  await page.waitForFunction((id) => document.getElementById(id).src.startsWith('blob:'), name);
  return page.evaluate(async (id) => {
    const img = document.getElementById(id);
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  }, name);
};
/** A picture as it is now, to see whether it changes. */
const drawn = (page, name) => page.evaluate((id) => document.getElementById(id).src, name);

test('adds up what a yard gave away, and gives it an invoice to share', { tag: '@nobody' }, async ({ page }) => {
  await page.goto('/unsent');
  const year = () => page.locator('#year').innerText();
  same(await year(), '£696', 'to start with');
  same(await picture(page, 'invoice'), [1080, 1350], 'the invoice');

  await page.getByLabel('Rug changes a month').fill('0');
  same(await year(), '£504', 'without the rugs');
  await page.getByRole('button', { name: 'More: Extra haynets' }).click();
  await page.getByLabel('Price for Holding for the farrier or vet').fill('12.50');
  same(await year(), '£582', 'one more haynet, and a dearer hold');

  const before = await drawn(page, 'invoice');
  await page.getByLabel('Your yard', { exact: true }).fill('Willowbrook Farm');
  await page.waitForFunction((src) => document.getElementById('invoice').src !== src, before);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: DOWNLOAD }).click()]);
  same(file.suggestedFilename(), 'unsent-invoice.png', 'the picture’s name');
  ok(!/582/.test(await page.locator('#invoice').getAttribute('alt')), 'what they gave away isn’t on the picture');

  for (const box of await page.locator('#extras input[id^=many]').all()) await box.fill('0');
  same(await year(), '£0', 'nothing forgotten');
  ok(await page.getByText('You gave away nothing').isVisible(), 'and it says so');
});

test('writes a horse owner’s IOU to their yard', { tag: '@nobody' }, async ({ page }) => {
  await page.goto('/unsent/#livery');
  ok(await page.getByRole('heading', { name: 'The IOU', exact: true }).isVisible(), 'opens on their side');
  ok(!(await page.locator('#for-yard').isVisible()), 'and not the yard’s');
  same(await picture(page, 'iou'), [1080, 1350], 'the IOU');

  const before = await drawn(page, 'iou');
  await page.getByLabel('Who runs your yard?').fill('Harriet');
  await page.waitForFunction((src) => document.getElementById('iou').src !== src, before);
  await page.locator('#for-livery').getByRole('button', { name: 'Copy some words' }).click();
  await page.getByText('Copied. Paste it with the picture.').waitFor();
  ok(/^Harriet: I owe you/.test(await page.evaluate(() => navigator.clipboard.readText())), 'the words are to them');

  await page.getByRole('link', { name: 'Yard owner' }).click();
  await page.getByRole('heading', { name: 'What did you do for free?' }).waitFor(); // the other side is a tap away
});

test('makes a wanted poster of a horse, from a photo', { tag: '@nobody' }, async ({ page, context }) => {
  await page.goto('/unsent/#horse');
  same(await picture(page, 'wanted'), [1080, 1350], 'the poster');
  const changes = async (what, change) => {
    const before = await drawn(page, 'wanted');
    await change();
    await page.waitForFunction((src) => document.getElementById('wanted').src !== src, before).catch(() => ok(false, what));
  };
  await changes('a name goes on it', () => page.getByLabel('The accused').fill('Biscuit'));
  const photo = await phonePhoto(context.browser());
  await changes('a photo goes on it', () => page.locator('#photo').setInputFiles(photo));
  ok(await page.getByText('Change the photo').isVisible(), 'and can be changed');
  await changes('and moved', () => page.getByLabel('Move the photo up or down').fill('80'));

  const rolling = page.getByLabel('Rolling. Straight away. Every time');
  ok(await rolling.isDisabled(), 'three things at most');
  await page.getByLabel('Undoing bolts').uncheck();
  await changes('something else instead', () => rolling.check());
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#for-horse').getByRole('button', { name: DOWNLOAD }).click(),
  ]);
  same(file.suggestedFilename(), 'wanted.png', 'the poster’s name');
});

test('says what the app costs, which changes on 1 February', { tag: '@nobody' }, async ({ date, page }) => {
  const says = async (day, words) => {
    await date(day);
    await page.goto('/unsent');
    const text = (await page.evaluate(() => document.body.textContent)).replace(/\s+/g, ' ');
    for (const w of words) ok(text.includes(w), `on ${day} it doesn’t say “${w}”`);
  };
  await says('2027-01-31', [
    'Hoof & Home for a year£120',
    'on their next invoice by itself. £10 a month for the whole yard, however many horses. Liveries and staff join free.',
    'It’s free for you, and £10 a month for the whole yard.',
    'away from the feed room. £10 a month for the whole yard, and horse owners join free.',
    '£10 a month for the whole yard, and yours for good if your card’s in by 31 January. Between 20 liveries that’s 50p each. Liveries and staff don’t pay us anything.',
  ]);
  await says('2027-02-01', [
    'Hoof & Home for a yearfrom £120',
    'on their next invoice by itself. From £10 a month for the whole yard. Liveries and staff join free.',
    'It’s free for you, and from £10 a month for the whole yard.',
    'away from the feed room. From £10 a month for the whole yard, and horse owners join free.',
    '£10 a month for up to 20 horses, £25 for 21 to 40, £45 for more than 40. Between 20 liveries, £10 is 50p each. Liveries and staff don’t pay us anything.',
  ]);
});

test('gives away the signs to print', { tag: '@nobody' }, async ({ page }) => {
  await page.goto('/unsent');
  const signs = page.getByRole('link', { name: 'Get the signs' });
  const file = await page.request.get(new URL(await signs.getAttribute('href'), page.url()).href);
  same([file.status(), (await file.body()).subarray(0, 5).toString()], [200, '%PDF-'], 'the signs');
  await page.goto('/unsent/#horse');
  ok(await signs.isVisible(), 'they’re under every side');
});

test('fits a small phone, and asks nobody else for anything', { tag: '@nobody' }, async ({ page }) => {
  const asked = [];
  page.on('request', (r) => asked.push(new URL(r.url())));
  await page.setViewportSize({ width: 320, height: 640 });
  for (const side of ['#yard', '#livery', '#horse']) {
    await page.goto(`/unsent/${side}`);
    await page.waitForTimeout(400);
    same(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `sideways scroll on ${side}`);
  }
  same([...new Set(asked.filter((u) => u.protocol !== 'blob:').map((u) => u.hostname))], ['127.0.0.1'], 'places asked');
});
