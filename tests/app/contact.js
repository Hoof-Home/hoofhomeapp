// Help & support's form, as it is on the live site. Nothing goes out: what it sends is caught on the way.
const { test, ok, same } = require('../support/helpers');

const FORM = 'https://formspree.io/f/testform';
const HEAD = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const WORDS = 'The gate code page is blank';

/** Answers the form with this, or not at all, and keeps what it sent. */
const answer = async (page, status, body) => {
  const sent = [];
  await page.route('https://formspree.io/**', async (r) => {
    const asked = r.request();
    if (asked.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: HEAD });
    sent.push([asked.url(), JSON.parse(asked.postData())]);
    if (!status) return r.abort('internetdisconnected');
    return r.fulfill({ status, headers: HEAD, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return sent;
};
const write = async ({ go, tap, fill, home }) => {
  await go('/help');
  await tap('Contact us', { role: 'tab' });
  await tap(/What’s it about/);
  await tap('Something isn’t working', { role: 'radio' });
  if (!home) await fill('Your email', 'olivia@example.com'); // the sample's people have none that would work
  await fill('Message', WORDS);
  await tap('Send to Hoof & Home');
};

test('a message goes to Hoof & Home with who and which yard', { tag: '@olivia' }, async ({ api, page, see, home }) => {
  const sent = await answer(page, 200, { ok: true });
  await write(api);
  await see('Thanks, that’s on its way');
  same(sent.length, 1, 'sent once');
  const [address, message] = sent[0];
  same([address, message.message, message.role], [FORM, WORDS, 'Horse owner'], 'what was sent');
  const [yard, name] = home ? ['Willowbrook Farm', 'Olivia Bennett'] : ['Looking round the sample yard', 'olivia@example.com'];
  same([message._subject, message.name], [`[Something isn’t working] ${yard}`, name], 'which yard and who');
  ok(/@/.test(message.email), message.email);
});

test('refused: says so and keeps the words', { tag: ['@olivia', '@errors-expected'] }, async ({ api, page, see, value }) => {
  await answer(page, 422, { errors: [{ message: 'should be an email' }] });
  await write(api);
  await see('That didn’t send');
  same(await value('Message'), WORDS, 'words kept');
});

test('no signal: says so and keeps the words', { tag: '@olivia' }, async ({ api, page, see, value }) => {
  await answer(page);
  await write(api);
  await see(/Check you’re online/);
  same(await value('Message'), WORDS, 'words kept');
});
