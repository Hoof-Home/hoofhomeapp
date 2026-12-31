# Hoof & Home

**Horse management · people · yards.** A yard management app for livery yard owners and the horse owners who keep their horses there.

Built with [Expo](https://expo.dev) (React Native), so one codebase becomes the iPhone app, the Android app and a website.

<p>
  <img src="docs/screenshots/welcome.png" width="210" alt="The welcome page" />
  <img src="docs/screenshots/yard-today.png" width="210" alt="Today, for a yard owner" />
  <img src="docs/screenshots/horse.png" width="210" alt="A horse's page" />
  <img src="docs/screenshots/owner-home.png" width="210" alt="Home, for a horse owner" />
</p>

<img src="docs/screenshots/computer.png" width="860" alt="Today on a computer" />

## What it does

**Many yards, one app**
- Each yard has its own horses, stables, diary, invoices and people. Nobody sees another yard's data.
- Each yard has a yard code (e.g. `WILLOWBROOK`). Horse owners open the yard's invite link, which fills the code in, or create an account and type it. The yard owner sends the invite from *Settings → People*, and can change the code or have one made up at any time. People already in the yard stay; the old code stops working for new sign-ups. Codes are unique and not case sensitive.
- The yard owner gets a notification when someone joins.
- **Staff invite:** staff join with a separate staff code, which starts with `STAFF-`. The yard owner sends it from *Settings → People*, or during yard set-up.
- **Set-up guides:** a new yard owner is taken through their yard, barns and stables, getting paid, lessons and extras, staff and the horse owners' invite. Today lists whatever is left to do until it's done. A new horse owner is taken through their horse: details, feeding, bedding and turnout, health (vaccination, farrier, vet), tack and quirks, and their own mobile and next of kin. Until it's complete they get a reminder once a day.
- **How-to tips:** people new to the app see a short pop-up the first time they open each main screen (they can turn them off). *Help and support* has the how-to guide, FAQs and a contact form.
- **Support:** *Help and support* sends a message to Hoof & Home with the type of issue, using the email from the person's profile.
- **Log in and out:** people create an account with a password (8 characters or more) and log in with their email. *Log in → Forgotten it?* sets a new one, and *Settings → Change your password* changes it. *Settings → Log out* signs out on that device and leaves any others signed in. In the demo, *Settings → Switch account* jumps straight to anyone else's account, the sample accounts use the password `hoofandhome`, and passwords are checked on the device. With the server connected (see *Connect the server*), accounts live on the server and a forgotten password is reset with a 6-digit code sent by email.
- **FAQs** are different for yard owners and staff (`YARD_FAQS`) and for horse owners (`OWNER_FAQS`), both in `src/data/help.ts`.
- Anyone can set up a new yard when they sign up. It starts with one barn of ten stables, the usual price list and its own code.
- One person can be in more than one yard (say, a horse at two yards). They switch between them under *Settings → Your yards*, or add another with *Join another yard*.
- Horse owners and staff can leave a yard from *Settings → Your yards*; the yard owner is told. The yard owner can remove anyone, from *Settings → People* or the owner's page. A horse owner gets 7 days' notice: they're told, and can download their data until then. The yard owner chooses whether they can still ask for extras meanwhile, and can change that or keep them until the time is up (on the server this needs `20261230000000_removal_notice.sql`). Staff, and anyone added by hand who has never logged in, go straight away. Either way, that person's horses come off the yard's list with their care records, and their invoices stay in Billing under their name.
- **Waiting for you:** everything the yard has to answer or do is in one list, on Today and by itself, by horse or by day. Every item has Done and Not done. Owner requests and extra services tell the owner when they weren't done (and services not done are never billed); a payment an owner says they've made is confirmed as received or not; an overdue booster is recorded as given today, or hidden for a week while the owner keeps getting reminders.
- Lists have a search and filters once they're long enough to need them.
- **New owner checklist:** the yard owner sets the items in *Settings → People* (it starts with induction, contract, yard rules, insurance and passport) and ticks them on each owner's page, which records who ticked each one and when. Owners don't see it.
- **Look round first:** the welcome page opens a sample yard, seen as a yard owner, staff or a horse owner, before anyone signs up. Nothing done there is kept.
- **Weak signal, or none:** the app opens on the yard as it was last seen, then catches up. Changes made with no signal are kept on the device and sent when it's back, without undoing what anyone else did meanwhile. A line near the bottom of the page says when that's happening.
- **On a phone's home screen:** *Settings → Keep it on your home screen* puts the web app there, opening full screen like any other app, even with no signal.

**Horse owners**
- Look after more than one horse. Each horse has a profile: name, passport name, breed, sex, colour, markings, age, height, microchip and passport number, plus a photo.
- Keep care details for each horse: feeding (AM/PM, hay, supplements), tack and rugs, and quirks and needs.
- Upload photos of the passport, vaccination cards and insurance.
- Record vaccinations, with reminders when boosters are due or overdue.
- The Diary shows a calendar, the chosen day, and a "Coming up" list of every future lesson, visit and yard event.
- Keep a training and exercise log with weekly totals.
- Book vet, farrier, physio, dentist and saddler visits. They're told if the yard moves or cancels one.
- Flag a horse as **under vet care**, with care instructions. The yard team sees this flag everywhere.
- See in the diary when an arena is unavailable (hired out, maintenance). Horse owners don't book arenas.
- Book lessons (30, 45 or 60 minutes, as the yard sets them) and tick flat or jumping. Times other people have booked show as taken. Pick a day and time, choose a horse and add a note. You can cancel later, and the yard is told either way.
- **Ask the yard:** one page for everything they might want. Care for the day (full livery, kept in, ready for the farrier, a haynet in the morning or evening, or a short note), and extras from the price list, such as rug changes, clipping or holding for the farrier. Feed and bedding (bags of shavings, bales of hay, bags of feed) ask how many, and show the total. The owner is told when the yard marks each one done or not done.
- Message the yard team. The latest notice is near the top of Home; tap it for the noticeboard page.
- Feeding: hay and haylage are tick boxes (a horse can have both), plus how much.
- Bedding: Straw, Shavings or Other (with a note), as tick boxes.
- Turnout: Winter and Summer drop-downs (Day, Night, Day & night, Kept in), plus optional notes.
- Worming: whether the horse is on a worm egg count (WEC) programme, last WEC date and result, last wormed date and the wormer used.
- Tack & rugs includes the horse's peg number, which owners can update.
- Contacts: each horse has its own vet, farrier and physio, with tap-to-call numbers. Staff can see them.
- Livery, barn, stable and turnout field are set by the yard owner only; owners see them read-only.
- Requests show as **Pending** until the yard owner or staff accept them, then Accepted, then Done or Not done.
- Notifications (bell on the home screen, and pushed to the phone): new lesson times to book, answers to requests, and vaccination reminders 30 and 14 days before a booster is due, 48 and 24 hours before, then every day while it's overdue.
- See their account: what they owe, with a Pay button, then a running statement of invoices and payments, with the balance after each.

**Yard owners**
- Date fields: step a day or a week with the arrows, or tap the date to pick from a month.
- Today: a greeting that says how many things need them, the jobs they do most often (log an extra, message all, post a notice, and the rest under More), then everything waiting for an answer, with its buttons. Below that: what's in the diary, horses under vet care, vaccinations due soon and the week ahead.
- Barns (e.g. Top Barn, Middle Barn, Mews Stables): add, rename and remove them in *Settings → Barns and stables*, set how many stables each has, and pick each horse's barn and stable from drop-downs. Move or swap horses between barns, stables and fields from the stables view or the horse's page.
- Horses has four views: every horse, the stables (barn by barn, each one a door: tap *Move a horse*, then where it's going), turnout (the fields, including resting ones, for winter or summer) and the horse owners.
- Message one owner, everyone in a barn, a few you pick, or all of them at once. Each person receives it in their own private conversation.
- Barn groups (Messages): a group chat for each barn, with the yard owner, staff and the owners of the horses in that barn. Everyone in the group can post and reply, and gets a notification. Owner requests (care and extra services) don't go into messages: they're under Waiting for you, and an extra service goes on the owner's next invoice once it's accepted or ticked done.
- Download everything as one CSV file (yard owners: the whole yard; horse owners: their own data). Remove the yard from the app with two clicks: everyone is told, owners are offered their data, and it is deleted permanently after 7 days unless the yard owner keeps it.
- Post updates to the noticeboard page. The yard owner and staff can edit any notice and pin or unpin it; pinned notices sit at the top. The latest is near the top of Today.
- Add yard events to the diary, with a start and end time, an optional arena (which then shows as booked in the arena diary) and an optional announcement to everyone. Add your own event types or rename them.
- Calendars: tap the month name (or "Month view") to open the whole month.
- Horse profile: a **Last seen** section with the last farrier, dentist, physio, saddle fitter and vaccination dates. Adding a newer vaccination clears the older one's overdue warning.
- **Paperwork** on each horse's page: tick "Yard induction done" and "Livery contract signed". It records who ticked it and when. Only the yard owner can tick it; the horse's owner sees the dates on their Account page.
- Owner requests (care for the day, and extras) show in the diary under "Requests" on the day they're for, listing every horse's requests with who sent them and whether they're waiting, done or not done. Tap one to open that request, with Done / Not done. Staff see the same list, and horse owners see their own requests in their diary.
- Owner requests list (yard owner and staff): open *Requests* from Today, or *Tick off & add notes* in the diary, to see every request for a day. Tick each one when it's done (the owner is told), untick it if it still needs doing, and add a yard note that only the yard owner and staff can see.
- Arenas (indoor, outdoor and isolation): block one hour or several at once as hired out, maintenance or yard use, with details. The lesson arena shows lesson times.
- Lesson prices: set a price for each length (30, 45 and 60 minutes) in *Settings → Prices*. Lessons lists every length with its price, for the yard and for horse owners. A length without its own price is worked out from the 30-minute price.
- Lesson diary: choose the lesson length (30, 45 or 60 minutes) and whether they're for flat, jumping or both, then tap times to offer them as lessons, repeat a day's times weekly for the next 4 weeks, and see who has booked. Book someone in yourself if they ask you in person. Cancelling a booked lesson messages the owner.
- Raise invoices. Livery charges come from your monthly livery prices, and requested services and booked lessons can be pulled straight in, each billed once. Take money off, then send the invoice and record payments; a payment recorded by mistake can be taken off again. On the web, invoices print or save as a PDF.
- Export for accounts (Billing): download sent invoices for a month, a tax year (6 April unless the yard sets its own start date) or any dates, as a Xero or QuickBooks import file, or a plain spreadsheet for Sage, FreeAgent or an accountant, plus a payments file. Set the Xero sales account code, the QuickBooks product/service and whether prices include VAT.
- **Invoice everyone** (Billing): one invoice per horse owner for the month, with each horse's livery and any extras and lessons not yet billed. Change a horse's days if it arrived or left part way through and the price is worked out from the monthly fee. Untick anyone to leave them out, set the invoice and due dates, then send them all or save them as drafts to check. Owners already invoiced for that month are skipped.
- **Automatic monthly invoices:** choose the day of the month, when payment is due (7, 14, 28 or 30 days), and whether they go straight to owners or wait as drafts for you. You get a notification either way. The run happens when the yard owner next opens the app on or after that day.
- **Who pays what** (*Settings → Prices*, and each owner's page): put a horse owner on one of your livery prices, or give them a price of their own for a horse. Every invoice uses it, and it's kept with the yard's private notes, so horse owners never receive it. It goes with the owner, the horse and that livery type: if any of them changes, it's the usual price again.
- **Part month** on a single invoice or in Invoice everyone: enter the days to charge for a horse and the app works out the livery, or enter your own daily charge.
- **Log an extra:** when somebody asks in person, the yard owner or staff put it down themselves, from Today, a day's requests or the horse's page: one horse or several, what they had and how many, and whether it's done or still to do. It goes on each owner's next invoice like any they'd asked for, and they're told. *Undo* takes it straight back; later, *Take off* on the request does, and tells the owner they won't be charged. Staff don't see prices.
- **Cancel a request:** owner requests (care requests like keep in or a haynet, and extra services like clipping) have a Cancel button alongside Accept, Done and Not done, under Waiting for you, in the day's requests and the request itself. Type a one-line reason (e.g. "Clippers away for repair"). The owner is told the reason and sees it on the request and in their diary. Cancelled extra services are never charged.
- **Edit invoices** after sending, to fix mistakes. The owner is told it was updated.
- Owners get a push notification as soon as an invoice is sent to them, as well as a note in their messages.
- See a running tally for each owner and the total owed to the yard, in Billing (the Today screen keeps money off it).
- Opening lesson times notifies every horse owner (times added in one go are sent as one notification).
- Settings lists everything about the yard, one tap from each: *Your yard* (about the yard, logo and colour, people, barns and stables, fields), *Money* (prices, getting paid, subscription) and *The app* (features, lessons, your data). Changes save by themselves. On a computer the list is down the side as well.
- **Quiet hours** (*Settings*, for everyone): choose times (e.g. 21:00 to 07:00) when nothing pops up on your phone. Notifications still go in your inbox.
- **Subscription** (*Settings → Subscription*): a yard that signs up on or after 2 January 2027 pays Hoof & Home each month. If its card is in by 31 January 2027 that's £10 for good, however many horses and people it comes to have. After that it goes by how many horses it has in the app: £10 for up to 20, £25 for 21 to 40, £45 for more than 40. When that number changes, so does the next payment, and nothing is charged or given back for part of a month. The yard owner is told at least a week before it goes up (if the next payment is sooner than that, it's from the one after), and a yard with fewer horses pays less from its very next one. Yards that signed up before 2 January are free for good: the server marks them (`freeUntil` is 9999-12-31), the app goes by the day they signed up as well, and the page says so instead of asking them to pay. The yard owner sets the payment up by card on Stripe's own page, and changes the card, sees receipts or stops there too. They're told when it's time to set it up, and if a payment fails: a notification, and a line under Waiting for you. Nothing is locked if a yard doesn't pay. The prices and the days they start are at the top of `src/data/plan.ts`, and in words in the terms of use (`src/data/policies.ts`). The iPhone and Android apps leave the price out and don't ask for money, as the App Store and Google Play don't allow that for something paid for elsewhere: they only say how the yard stands.
- **Pass it on:** one switch on that page shares what the yard pays between its horse owners. Everyone with a horse there gets an equal share, rounded down so that together they never pay more than the yard does that month, as "Hoof & Home app" on their invoice with that month's livery (made by hand, in *Invoice everyone* or automatically). It can be taken off any invoice. They pay the yard, as with everything else on its invoices: horse owners and staff never pay Hoof & Home.
- **Refer a yard:** every yard has a referral code (like `HH-482100`) and a Share button. When a yard that has entered it on its own Subscription page makes its first payment, the yard that shared it gets 3 months free, and more for each yard it refers. The yard owner is told. A yard that's free for good has no months to earn, so it's only thanked.
- **Logo and colour:** *Settings → Logo and colour*. The yard owner uploads their logo and picks the app colour from a set of colours. Everyone at the yard sees the logo at the top of their home page, and of the menu on a computer, and the app in that colour.
- Waiting for you takes in owner requests (care and extras), overdue vaccinations and payments to confirm. Today shows the first few, each with its buttons.
- Reports: total horses, with mares and geldings; how full the stables are; six months of invoices sent and payments received; the number of horses on hay, haylage, straw, shavings and other bedding, filtered by barn. Tap a count to list those horses; tap a horse to open it. CSV export for ordering. Requested items: the feed, bedding and other extras owners have asked for, or the yard has logged, this month, last month or this year, with the total quantity and value of each; tap one to see who asked and when.
- People: the yard owner invites people or adds them by hand, and sets each one's access (Horse owner or Staff), in *Settings → People*. They can add a horse for an owner too. Horse owners only ever see and edit their own horses and invoices.
- Pay now: owners pay an invoice by card (the yard's own payment link, or a demo card payment) or by bank transfer using the yard's details, then tap "I've sent the payment" so the yard is told and can confirm it. Bank details copy with a tap on the web, and owners are thanked when the payment arrives.
- Invoices: every invoice shows the yard's bank details (set in *Settings → Getting paid*) and a payment due date the yard owner can change. Paste a Stripe Payment Link in settings to offer card payments. When an invoice goes overdue the owner gets a polite push reminder, then one a week while anything is left to pay. Part-paid invoices show how much is left in the recent invoices list and the owner's account.
- Farrier: horse owners get a push notification when a farrier visit is booked and again the day before. Owners pay the farrier direct and upload a screenshot of the payment on the visit, which the yard owner and staff can see. Screenshots are deleted 4 days after the appointment.
- Arrange sections: the yard owner and staff can move the sections of a horse profile up or down ("Arrange sections" at the bottom), and everyone can do the same on their home page. Each person's order is saved for them.
- Getting around: the bar of tabs at the bottom stays on every page, with the tab you're working under highlighted. On a computer it's a menu down the side.
- Emergency contacts: a horse's emergency contact is its owner, and each owner adds a next of kin for when they can't be reached. Both show with tap-to-call on the horse's page.
- Prices: one page for livery prices (Full, Part, DIY and more), lesson prices for each length and a price list by category (Clipping: Full, Hunter and Trace Clip; Grooming: Tidy up & Trim; extras). Invoices add any item with one tap, and items marked "owners can request" show up for owners.
- Features: switch parts of the app on or off for the yard (lessons, arena diary, owner requests, extra services, invoices, messaging, noticeboard, events, vaccination reminders). Anything switched off disappears for everyone, and nothing is deleted.

**Yard staff**
- Open any livery's contact page (phone, email, next of kin, horses) and call or email them. Billing, the checklist and removing people stay with the yard owner.
- See the turnout plan: each field with the horses that go in it and when, for winter or summer, and the horses with no field yet.
- The same Today, Horses and Diary screens, and full horse care details. Staff can't see passports, vaccinations, billing or messages, and can't plan lessons, arenas or events.
- Answer owner requests with Done / Not done, and post noticeboard updates.

## Try it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run web        # opens in your browser
npm start          # then scan the QR code with the Expo Go app on your phone
```

The app runs in **demo mode** with two sample yards: Willowbrook Farm (code `WILLOWBROOK`, full of sample data) and Oakfield Livery (code `OAKFIELD`, a new yard). On the first screen, tap *Look round a sample yard*, or create an account and join a yard with its code. Your changes are saved on that device. To start over, use *Settings → Reset the sample yard*. The sample yard's dates, events and notices follow the time of year, so it always looks current.

## Share a preview

Every push to `main` (or the working branch) builds the web version and publishes it to GitHub Pages, so anyone can try the demo in a browser without an account. See `.github/workflows/preview.yml`.

One-time setup: in the repository on GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**. After the next push (or *Actions → Web preview → Run workflow*), the link appears on the workflow run and in Settings → Pages, e.g. `https://<owner>.github.io/<repository>/`. On a private repository, GitHub Pages needs a paid GitHub plan, and on GitHub Enterprise the organisation can choose whether the site is public or only for its members.

Each visitor gets their own copy of the sample data, saved in their browser.

## Connect the server

Without any settings the app runs as the demo above. Give it a [Supabase](https://supabase.com) project and it becomes the real thing: proper accounts, one shared copy of each yard for everyone in it, photos stored online, and live updates when someone else makes a change.

**1. Make the project.** Sign up at supabase.com and create a project (the free tier is enough to start). Pick a region near your yards, e.g. London.

**2. Set up the database.** In the project, open **SQL Editor**, paste in the whole of `supabase/migrations/20261216000000_hoof_and_home.sql` and run it. Then do the same, in a new query, with each later file in that folder, in date order (e.g. `20261217000000_save_records.sql`). This makes the tables, the privacy rules, the yard-joining functions and a private `yard-files` bucket for photos. If you use the [Supabase CLI](https://supabase.com/docs/guides/cli), `supabase link` then `supabase db push` does the same.

**3. Set up sign-in** (in **Authentication**):
- Keep **Confirm email** on, so people prove their email before they can be matched to a yard.
- Under **Emails** (called **Notifications → Email** in newer dashboards), replace two templates with the branded ones in `supabase/email-templates/`: **Confirm signup** gets `confirm-signup.html` (subject *Confirm your email for Hoof & Home*), and **Reset password** gets `reset-password.html` (subject *Your Hoof & Home password reset code*). The reset one shows the 6-digit code (`{{ .Token }}`) the app asks for.
- Under **URL Configuration**, set **Site URL** to the app's web address (e.g. `https://app.hoofandhome.co.uk`), and add these **Redirect URLs** so the confirm-your-email link opens the app's log-in page: `https://app.hoofandhome.co.uk/**` (the web app), `hoofandhome://**` (the phone app) and, for development, `http://localhost:8081/**`.
- Set up your own email sender under **Emails → SMTP Settings**: the built-in one only sends a couple of emails an hour, and only to your own team. With [Resend](https://resend.com) (free for up to 3,000 emails a month): add and verify the domain `hoofandhome.co.uk` there, make an API key, then in Supabase turn on custom SMTP with host `smtp.resend.com`, port `465`, username `resend`, the API key as the password, sender `hello@hoofandhome.co.uk` and sender name `Hoof & Home`. Then raise **Rate Limits → emails sent per hour** (e.g. to 100).

**4. Connect the app.** Under **Project Settings → API Keys**, copy the project URL and the **publishable** key. Copy `.env.example` to `.env.local` and fill them in, then restart `npm start`. For builds, add the same two values as [EAS environment variables](https://docs.expo.dev/eas/environment-variables/) (`npx eas-cli env:create`). Never put the database password or a secret key in the app.

**Contact form.** Help & support messages are sent from the app through [Formspree](https://formspree.io), which emails them to hello@hoofandhome.co.uk (reply to the email to answer the person). Make a free Formspree account with that address, create a form, and copy its ID (the letters after `/f/` in its address). Set it as `EXPO_PUBLIC_CONTACT_FORM` in `.env.local`, as an EAS environment variable for builds, and as a repository variable for the web preview. Until it's set, the form says messages can't be sent yet.

**5. Optional: tidy-up job.** Turn on the **pg_cron** extension (Database → Extensions), then run the migration's last block (*Daily clean-up*) again. Each night it then deletes yards that were closed and have reached their deletion date.

**6. Admin page.** *Profile → Admin* lists everyone who has signed up, every yard and every horse (names, contact details and counts only: never horse records, messages or invoices). Only logins listed in the `app_admins` table see it. To add one, after running `20261220000000_admin.sql`, run this in the SQL Editor with their login email (they must have signed up first):

```sql
insert into public.app_admins (user_id) select id from auth.users where email = 'their login email' on conflict do nothing;
```

**7. Yards' payments.** Each yard that signs up from 2 January 2027 pays Hoof & Home by card through [Stripe](https://stripe.com). Until this is done the app says payments aren't open yet, and nobody can be charged. You need a Stripe account in Hoof & Home's name that's ready to take real payments, and to have run `20270101000000_yard_plans.sql` (step 2). Run that one before 2 January 2027 if you can, as it also marks the yards that are free for good. Its first version didn't, so if in doubt run it again: running it twice does no harm. Then run `20270201000000_prices_by_size.sql`, before 1 February 2027. It changes nothing until that day, and without it every new yard goes on paying £10 a month, whatever its size.
- In Stripe, go to **Developers → API keys** with test mode off, press **Create secret key** and choose **Full access (except sensitive permissions)**: that covers all the app does, and can't send money anywhere. The key starts with `sk_live_` or `rk_live_`. Stripe only shows it once, so do the next step straight after.
- In Supabase, open the project's [Vault](https://supabase.com/dashboard/project/_/integrations/vault/secrets) and add a secret with the name `stripe_secret_key` and that key as its value. The key doesn't belong anywhere else: not in the app, this repository, an email or a chat.
- Open *Profile → Admin* in the app. It says how many yards are paying and what that comes to, or what's wrong with the key, or which file is still to be run.

There's nothing else to make in Stripe: the prices, and the page where yards change their card or stop, are made the first time they're needed. In Stripe's settings it's worth adding your logo under **Branding**, and turning on the emails it can send for receipts and failed payments.

Yards can type a promotion code in on Stripe's page. Make them in Stripe: 100% off for 12 months, say, for a yard you've promised a year free. It still puts a card in, which pays the usual price once the code runs out. Until then the app says each month is free, and the yard's horse owners aren't asked for a share.

To let a yard that came later stay at £10 a month for good as well, open its subscription in Stripe and add `keeps` to its **metadata**, with the value `yes`. If you give a yard a price of its own there, the app shows it and leaves it alone.

To try it all first, save a test key (`sk_test_…`) instead. Only yards that belong to a Hoof & Home admin can then set up a payment, with one of [Stripe's test cards](https://docs.stripe.com/testing); other yards see nothing different. That works on a yard that's free for good too, and before 2 January: it goes back to being free when the live key goes in.

The app asks Stripe how a yard's payments are going when its owner opens it, and for every yard when the admin page is opened and each night (if pg_cron is on, step 5), so there's no webhook to set up. Removing a yard stops its payments when the month it has paid for runs out. Taking the key out of the Vault stops new yards paying, but those already paying carry on until they're stopped in Stripe. Before moving to a different Stripe account, stop the payments in the old one: the app only knows about the account whose key it has.

New prices go in `src/data/plan.ts` and `public/unsent/index.html`, and in a new migration that changes `hh_sizes()`: `npm test` says if they don't match. Yards that pay by size move to them with their next payment, with the same week's notice of any rise. Those with £10 for good stay there.

**8. Welcome emails.** [Loops](https://loops.so) sends each new yard owner, horse owner and member of staff a welcome email once they've joined a yard. The emails are written there, in three workflows set off by the events `yardOwnerSignedUp`, `horseOwnerSignedUp` and `staffJoined`. Until this is done nobody is sent one, and Loops is told nothing.
- In Loops, with the Hoof & Home team showing at the top left, go to **Settings → API** and generate a key. Loops only shows it once, so do the next step straight after.
- In Supabase, open the project's [Vault](https://supabase.com/dashboard/project/_/integrations/vault/secrets) and add a secret with the name `loops_api_key` and that key as its value. Like Stripe's, it doesn't belong anywhere else.
- Run `20261231000000_welcome_emails.sql` (step 2). Under it, the SQL Editor says **Ready**, or what's not right yet, such as a key from another team. Running it again does no harm, and checks again.

Everyone who's in a yard when it's first run counts as welcomed already. After that, each person is sent each email once, and only to an address they've confirmed. Loops is given their email address, their first name, the yard's name, whether they're a yard owner, a horse owner or staff (as their user group) and an ID for their account. When somebody deletes their account, Loops is asked to delete them as well. If Loops can't be reached, joining a yard works just the same. This shows what it said about the last few hours' emails, where 200 means it took them:

```sql
select w.created_at, w.role, r.status_code, r.content
  from public.welcome_events w join net._http_response r on r.id = w.request_id order by w.created_at desc;
```

Loops has a ready-made connection to Supabase too. Leave that off: it would tell Loops about people before they've confirmed their address, and without saying who they are or which yard they've joined.

**9. Card payments, to try.** Horse owners can pay a yard's invoices by card, into the yard's own Stripe account, with 1% going to Hoof & Home (nothing from yards that are free for good). So far it's only for trying with pretend cards, at yards that belong to an admin. [docs/card-payments.md](docs/card-payments.md) says how to set it up, and what's needed before real money.

**Checks.** `supabase/tests/permissions_test.sql` signs in as a yard owner, staff, two horse owners and a stranger and checks each can only see and change what they should; `supabase/tests/admin_test.sql` checks only admins can use the admin page; `supabase/tests/plans_test.sql` goes through a yard's payments, from the first to the last; `supabase/tests/welcome_emails_test.sql` checks what Loops is told, and that it's only told it once. `npm test -- rules` runs them all on a database of their own (see [tests/README.md](tests/README.md)). To run the first two on a Supabase test project instead (they undo everything when they finish; the others need the tests' stand-ins for Stripe and Loops):

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/permissions_test.sql
```

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/admin_test.sql
```

**How the server keeps things private.** Each yard is a set of rows, one per horse, visit, invoice and so on, and the database decides who may read or change each one. Horse owners see the yard's shared things (stables, lessons, notices) and only their own horses, bills and messages. Staff see horse care but not invoices or payments. Notes only the yard team should read (a client's notes and checks, the yard's notes on requests) are kept in separate rows owners can't read. Joining by code, creating a yard and referral codes all run on the server.

**Not on the server yet:**
- Push notifications are still sent by the app on each person's phone, and the daily reminders run when the yard owner (or, for their own horses, the horse owner) opens the app.
- Paying an invoice by card inside the app is only being tried out (step 9). A yard can add its own payment link instead.
- Everyone in a yard can open its uploaded photos if they have the link (each link lasts a few hours).

**On a weak signal.** The app shows a change straight away and queues it for the server. With no signal the queue waits on the device (for up to 21 days) and is tried again until it goes; first the yard is loaded again and the waiting changes are made again on top, so two people's changes don't undo each other. `src/data/keeper.ts` does this and explains it; it knows nothing about Supabase or React, so it can be tested by itself.

**The web app with no signal.** `public/sw.js` keeps the app's own page, code, lettering and pictures in the browser, so it opens in a barn. New versions still show straight away when there's signal. To switch it off, publish the two-line file described at the top of `sw.js`; deleting the file isn't enough.

## How it's built

```
src/
  app/                  screens (Expo Router: each file is a screen)
    index.tsx           the welcome page
    signup.tsx login.tsx join.tsx   create an account; log in; join a yard by code or set one up
    paid.tsx            where Stripe sends a yard owner back to after paying
    setup/              the first-time guides for a yard and for a horse
    owner/              horse owner tabs: Home, My horses, Diary, Messages, Account
    yard/               yard owner and staff tabs: Today, Horses, Diary, Messages, Billing (yard.tsx only sends old links on)
    horse/              a horse's page, edit, and add-a-record (visit, vaccination, training, document)
    invoice/            one invoice, new, edit, invoice everyone, automatic
    profile.tsx         "Settings" for the person; yard-settings.tsx is the yard's
  components/           shared parts
    ui.tsx              buttons, fields, cards, lists, calendars, pop-up questions
    Hall.tsx            the dark green top of the home pages, and the arches
    Icon.tsx icons.ts   the icons, which are letters in a font of their own (assets/fonts says how to add one)
    Stables.tsx Turnout.tsx Owners.tsx   the other views on the Horses tab
    yardSections.ts     the yard's settings, in the order they're listed
    Sheet.tsx MoreMenu.tsx Toast.tsx   pop-ups, the "…" menus, and the messages with Undo
    AppHeader.tsx BottomBar.tsx SideBar.tsx   the frame round every page, on a phone and a computer
    SignalBar.tsx CantReach.tsx WentWrong.tsx   what people see with no signal, or if a page fails
    TourBar.tsx         looking round the sample yard
  data/
    types.ts            the data model
    seed.ts             the sample yard
    yards.ts            many yards: codes, joining, new yards
    store.tsx           useStore(): the demo store, or the server's when it's set up
    localStore.tsx      the demo: everything saved on this device
    remoteStore.tsx     the server: signing in, opening yards, live updates, photo uploads
    server.ts           each question the app asks the server
    keeper.ts           keeps the screen and the server in step, on a good signal or a bad one
    lastSeen.ts         what's kept on the device: the yard as last seen, and changes still to send
    sync.ts             turns a yard into the server's rows and back, and works out what changed
    rules.ts notify.ts  what happens by itself (reminders, automatic invoices), and telling people
    billing.ts accounts.ts printInvoice.ts   invoices, files for the accountant, and the printed invoice
    cards.ts            horse owners paying invoices by card
    plan.ts             what a yard pays Hoof & Home, and how it stands
    lessons.ts events.ts messages.ts requests.ts   changes made from more than one screen
    pictureLinks.ts     links to photos on the server, kept so they aren't downloaded again
    util.ts             dates, money, running-balance calculations
  lib/supabase.ts       the server connection (made only when .env.local has its settings)
  lib/keepApp.ts        turns on public/sw.js for the web app
  theme.ts              brand colours and fonts
public/                 the web page the app loads in, its icons, link preview and sw.js
assets/                 logo, app icon, splash, arch pattern, fonts and icons
supabase/
  functions/            card payments: what talks to Stripe Connect, and hears from it (Deno)
  migrations/           the database: tables, privacy rules, server functions, photo storage
  tests/                permission checks for each kind of person
tests/                  npm test: uses the app the way people do and checks it all still works (its README explains)
```

**Brand:** Hunter Green `#1B3526`, Warm Cream `#F5E7D6`, Stone Taupe `#B8A38C` and Saddle Brown `#7A4A34`, with Montserrat for text and Playfair Display for headings. Brass `#B0915F` is for fine lines and ornaments only, never for words on cream: it's too pale to read. The arch, a stable door, is the app's one motif: horses look out of it. The font files in `assets/fonts` are trimmed to the letters the app uses so it opens quickly; the README there says how to make them again. The app icon and logo files come from the Hoof & Home logo.

Checks: `npm test` (what it covers and what it needs is in [tests/README.md](tests/README.md)), `npm run typecheck` and `npx expo-doctor`.

## Next steps

1. **Go live on the server.** The backend is built (see *Connect the server*): make the Supabase project, connect the app, and try it with a friendly yard before launch.
2. **Push from the server.** Notifications are already worked out in `src/data/notify.ts` and shown on the device signed in. Next, the same rules run on the server each morning (a Supabase Edge Function on a schedule) and send through [Expo push notifications](https://docs.expo.dev/push-notifications/overview/), so the yard opening lessons reaches every owner's phone. Messages and invoices can be added to the same system.
3. **Paying invoices online.** It's built, for trying out (step 9 above). [docs/card-payments.md](docs/card-payments.md) lists what's left before yards can take real money.
4. **Your support inbox and FAQs.** The support email (`SUPPORT_EMAIL`, hello@hoofandhome.co.uk), the FAQs and the how-to tips are all in `src/data/help.ts`; edit them there.
5. **App stores.** Build and submit with [EAS](https://docs.expo.dev/eas/) (`npx eas-cli build`). This needs an Apple Developer account (£79/year) and a Google Play account ($25, paid once).
