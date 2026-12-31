# Tests

These use the app the way people do, and check that it still works. There are tests of the web app, of the iPhone and Android apps, and of who the database lets see and change what. Run them before a change goes live.

They only ever touch this computer. The app they test is built to talk to a stand-in for the server, which is started for them and thrown away afterwards, so they can't reach the live app or anyone's yard.

## Running them

You need [Node.js](https://nodejs.org) 20 or newer, and Postgres, which only has to be installed, not set up or running. They were written with version 16. On a Mac that's `brew install postgresql@16`, and on Ubuntu or Debian `sudo apt-get install postgresql`. On Windows, do all of this inside [WSL](https://learn.microsoft.com/windows/wsl/), as on Ubuntu.

The first time, in the app's folder:

```bash
npm ci
```

```bash
npm ci --prefix tests
```

```bash
npm exec --prefix tests -- playwright install chromium
```

Then, whenever you like:

```bash
npm test
```

It takes about six minutes, says at the end whether everything passed, and for anything that didn't, which test and which line of it. If it was a page of the web app, there's a picture of it in `tests/.out/failures`.

To run only some of them:

|                                    |                                                      |
| ---------------------------------- | ---------------------------------------------------- |
| `npm test -- money`                | the web app's tests in `app/money.js`                |
| `npm test -- -g "part of a month"` | the web app's tests with these words in their name   |
| `npm test -- --project sample`     | the web app's tests on the sample yard (or `server`) |
| `npm test -- money --headed`       | the same tests in a browser you can watch            |
| `npm test -- phone`                | the iPhone and Android apps' tests                   |
| `npm test -- phone -t "a photo"`   | those of them with these words in their name         |
| `npm test -- rules`                | the database's own rules                             |

## What's tested

**The web app** (`app/`), in a real browser ([Playwright](https://playwright.dev)). Most tests run twice: on the sample yard, which is kept in the browser, and on a server, as the live app is.

|                     |                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------- |
| `every-page.js`     | every page, as a yard owner, staff, a horse owner and nobody, on a phone and a computer |
| `getting-around.js` | the menu, and going back                                                                |
| `front-door.js`     | looking round, signing up, logging in, joining a yard, and having more than one         |
| `money.js`          | invoices, payments, automatic invoices, and what's owed                                 |
| `horses.js`         | a horse's page, records, photos, vet care, and moving stable                            |
| `diary.js`          | requests, extras, visits, events, the arenas, notices and what needs attention          |
| `lessons.js`        | the yard offering lessons, and owners booking them                                      |
| `people.js`         | each person's own settings, notifications and data, and messages to several people      |
| `settings.js`       | the yard's settings, one section at a time                                              |
| `cards.js`          | paying invoices by card: setting it up, paying, refunds, disputes, and nobody cheating  |
| `plan.js`           | what a yard pays Hoof & Home: how much, starting, failing, stopping, and sharing it     |
| `notice.js`         | removing a horse owner: their 7 days’ notice, and what happens when it’s up             |
| `signal.js`         | a weak signal, no signal, and two people busy at once                                   |
| `opening.js`        | the app opening with no signal at all, and picking up new versions                      |
| `short-messages.js` | the messages that pop up at the bottom don't cover a button                             |
| `contact.js`        | the Help & support form                                                                 |
| `unsent.js`         | the Unsent Invoice, the page for sharing at /unsent/, which isn't part of the app       |

**The iPhone and Android apps** (`phone/`), drawn as each would draw them, but in memory rather than on a phone ([Jest](https://jestjs.io)). Every test runs twice, as iPhone and as Android.

|                  |                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| `every-page.js`  | every page, as each kind of person                                                                     |
| `differences.js` | what's different on a phone: pop-ups, sharing, photos, the phone's own questions                       |
| `server.js`      | talking to a server: sending changes and photos, no signal, notifications, and recovering from a fault |

**The database's own rules** are in `supabase/tests`, written in SQL.

**What isn't tested**, so is worth trying by hand: how it looks and feels on a real phone, notifications arriving on one, browsers other than Chrome, emails, and the parts of Supabase the stand-in imitates (signing in, storing photos and sending out changes; the database and its rules are the real ones). Nor is Stripe: the tests have stand-ins, with pages of their own, that only know the answers the app needs. Nor is Loops, which sends the welcome emails: its stand-in only keeps a list of what it's told.

## Writing one

```js
const { test, ok } = require('../support/helpers');

test('an owner asks for hay, and the yard is told', { tag: '@olivia' }, async ({ go, tap, see, db }) => {
  await go('/service-request?horse=h_pip');
  await tap(/^Bale of hay/, { role: 'checkbox' });
  await tap(/^Send/);
  await see(/You’ll hear when the yard accepts/);
  const { notifications } = await db();
  ok(
    notifications.some((n) => n.userId === 'u_yard' && /Bale of hay/.test(n.body)),
    'the yard was told',
  );
});
```

Every test gets a copy of the sample yard (`src/data/seed.ts`) to itself, and a browser with somebody signed in. It fails if anything it says isn't so, but also if there's any error on the page, or the server refuses anything.

Ask for the words it needs in the curly brackets:

|                                 |                                                                                                       |
| ------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `go('/yard')`                   | opens a page                                                                                          |
| `tap('Save')`                   | presses the button with this name; `{ role: 'link' }` for something else, `{ nth: 1 }` for the second |
| `answer('Delete')`              | presses a button in a pop-up                                                                          |
| `fill('Phone', '01234 567890')` | types into the box with this label                                                                    |
| `value('Phone')`                | what's in it                                                                                          |
| `photo('Add a photo')`          | presses a button that wants a photo, and gives it one                                                 |
| `download('Download')`          | presses a button that gives a file: its `name` and `text`                                             |
| `see('Saved')`                  | waits for some words to be on the page                                                                |
| `gone('Saved')`                 | checks they aren't                                                                                    |
| `text()`                        | everything the page says                                                                              |
| `path()`                        | which page it is                                                                                      |
| `arrive('/yard')`               | waits to be taken to a page                                                                           |
| `db()`                          | the yard as it's saved, once whatever was just done has been                                          |
| `prep((yard) => { … })`         | changes the yard first, or behind the app's back                                                      |
| `as('u_james', '/owner')`       | somebody else takes over this phone                                                                   |
| `other('u_james', '/owner')`    | somebody else, on a phone of their own: gives back all these words, for theirs                        |
| `oakfield()`                    | another yard, and its codes                                                                           |
| `signal.off()`                  | no signal; `signal.on()` brings it back, `signal.weak(2000)` makes everything two seconds slower      |
| `date('2027-02-10')`            | makes it another day, from the next page that's opened                                                |
| `stripe.on()`                   | connects the stand-in for Stripe, so yards can pay. `stripe.does('payment_fails')` makes a card fail  |
| `codes`                         | the codes for joining this yard                                                                       |
| `home`                          | the yard on the server, or nothing on the sample yard                                                 |
| `page`                          | the browser's own page, for [anything else](https://playwright.dev/docs/api/class-page)               |

A test needs at least one of these besides `page` for somebody to be signed in. `api` is all of them in one, for passing to a function.

`ok(something, 'what it means')` and `same(got, wanted, 'what it is')` do the checking. `day(1)` is tomorrow as `2026-12-30`, `label(1)` is it as `Wed 30 Dec`, and `weekday(1)` as `Wednesday`: use these rather than a date, so a test works on any day.

Tags say how a test is to be run:

|                                         |                                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| `@staff` `@olivia` `@james` `@nobody`   | who's signed in: without one, the yard owner. Olivia and James are horse owners     |
| `@computer`                             | on a computer's screen rather than a phone's                                        |
| `@sample` `@server`                     | only on the sample yard, or only on a server                                        |
| `@errors-expected` `@refusals-expected` | when an error on the page, or the server refusing something, is what's being tested |

Tests in `phone/` are written the same way, with words from `support/phone.js`. `go`, `tap`, `fill`, `text` and `db` do the same there, `signIn('u_olivia')` says who's using the phone, and the comments explain the rest.

**On other days.** Some things only go wrong at the end of a month, or on a Sunday. This runs the sample yard's tests as if it were nine days from now:

```bash
DAYS=9 npm test
```

**Known faults.** A test that starts with `test.fail(…)` is of something that's known to be wrong. It counts as passed until that's put right, and then fails, to say that the line can go. There are none at the moment.

## How it works

`run.js` is what `npm test` runs. It builds the web app twice (again only when something in it has changed), starts a Postgres of its own with everything in `supabase/migrations` in it, starts the stand-in for Supabase in front of that, runs the tests, and stops it all again. The tools are listed in this folder's own `package.json`, so none of them are among the app's packages. What's in `support/`:

|                                          |                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------- |
| `helpers.js` `phone.js`                  | the words tests are written with, for the web and the phone apps    |
| `pages.js`                               | the list of every page: add new ones here                           |
| `server.js` `database.js` `supabase.sql` | the stand-in for Supabase, and the database behind it               |
| `stripe.sql` `loops.sql`                 | the stand-ins for Stripe and for Loops                              |
| `clock.sql`                              | the day the database thinks it is                                   |
| `connect.js` `functions.ts`              | the real `supabase/functions`, and the stand-in for Stripe they use |
| `build.js` `site.js`                     | building the web app, and a small website to open it from           |
| `phone-setup.js` `phone-environment.js`  | what stands in for the parts of a phone                             |
| `photo.js` `places.js`                   | a photo as a phone takes them, and where everything's kept          |
