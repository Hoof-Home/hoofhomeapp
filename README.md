# Hoof & Home

**Horse management · people · yards.** A yard management app for livery yard owners and the horse owners who keep their horses there.

Built with [Expo](https://expo.dev) (React Native), so one codebase becomes the iPhone app, the Android app and a website.

<p>
  <img src="docs/screenshots/welcome.png" width="260" alt="Welcome screen" />
  <img src="docs/screenshots/owner-home.png" width="260" alt="Horse owner home" />
  <img src="docs/screenshots/horse.png" width="260" alt="Horse profile" />
</p>

## What it does

**Many yards, one app**
- Each yard has its own horses, stables, diary, invoices and people. Nobody sees another yard's data.
- Each yard has a yard code (e.g. `WILLOWBROOK`). Horse owners create an account and enter the code to join. The yard owner shares the code from *Settings → Users*, and can change it or have one made up at any time. People already in the yard stay; the old code stops working for new sign-ups. Codes are unique and not case sensitive.
- The yard owner gets a notification when someone joins.
- **Staff invite:** staff join with a separate staff code. The yard owner shares it from *Settings → Users* (or during yard set-up) with "Share staff invite".
- **Set-up guides:** a new yard owner is taken through their yard, barns and stables, staff, billing, services and the horse owners' code. A new horse owner is taken through their horse: details, feeding, bedding and turnout, health (vaccination, farrier, vet), tack and quirks, and their own mobile and next of kin. Until it's complete they get a reminder once a day.
- **How-to tips:** people new to the app see a short pop-up the first time they open each main screen (they can turn them off). *My profile → Help & support* has the how-to guide, FAQs and a contact form.
- **Support:** *Settings → Support* (and Help & support for everyone) sends a message to Hoof & Home with the type of issue, using the email from the person's profile.
- **Log in and out:** people create an account with a password (8 characters or more) and log in with their email. *Log in → Forgot password?* sets a new one, and *My profile → Password → Reset password* changes it. *My profile → Log out* signs out. For trying the demo, *My profile → Switch account* jumps straight to anyone else's account. The sample accounts use the password `hoofandhome`, or tap a name on the welcome screen to go straight in. In the demo, passwords are checked on the device. With the server connected (see *Connect the server*), accounts live on the server and a forgotten password is reset with a 6-digit code sent by email.
- **FAQs** are different for yard owners and staff (`YARD_FAQS`) and for horse owners (`OWNER_FAQS`), both in `src/data/help.ts`.
- Anyone can set up a new yard when they sign up. It starts with one barn of ten stables, the usual price list and its own code.
- One person can be in more than one yard (say, a horse at two yards). They switch between them under *My profile → Your yards*, or add another with *Join another yard*.
- Horse owners and staff can leave a yard from *My profile → Leave yard*; the yard owner is told. The yard owner can remove anyone, from *Settings → Users* or the owner's page. Either way, that person's horses come off the yard's list with their care records, and their invoices stay in Billing under their name.
- **Needs attention:** every item has Done and Not done. Owner requests and extra services tell the owner when they weren't done (and services not done are never billed); a payment an owner says they've made is confirmed as received or not; an overdue booster is recorded as given today, or hidden for a week while the owner keeps getting reminders.
- Search horses by name on the Horses tab, the Yard tab (stables, turnout and liveries) and an owner's My horses.
- **New owner checklist:** the yard owner sets the items in *Settings → Users* (it starts with induction, contract, yard rules, insurance and passport) and ticks them on each owner's page, which records who ticked each one and when. Owners don't see it.

**Horse owners**
- Look after more than one horse. Each horse has a profile: name, passport name, breed, sex, colour, markings, age, height, microchip and passport number, plus a photo.
- Keep care details for each horse: feeding (AM/PM, hay, supplements), tack and rugs, and quirks and needs.
- Upload photos of the passport, vaccination cards and insurance.
- Record vaccinations, with reminders when boosters are due or overdue.
- The Diary shows a calendar, the chosen day, and a "Coming up" list of every future lesson, visit and yard event.
- Keep a training and exercise log with weekly totals.
- Book vet, farrier, physio, dentist and saddler visits.
- Flag a horse as **under vet care**, with care instructions. The yard team sees this flag everywhere.
- See in the diary when an arena is unavailable (hired out, maintenance). Horse owners don't book arenas.
- Book lessons (30, 45 or 60 minutes, as the yard sets them) and tick flat or jumping. Times other people have booked show as taken. Pick a day and time, choose a horse and add a note. You can cancel later, and the yard is told either way.
- Request extra services, such as rug changes, clipping or holding for the farrier. Feed and bedding (bags of shavings, bales of hay, bags of feed) ask how many, and show the total.
- Message the yard team. A ticker at the top of Home shows the latest notices; tap it for the noticeboard page.
- Feeding: hay and haylage are tick boxes (a horse can have both), plus how much.
- Bedding: Straw, Shavings or Other (with a note), as tick boxes.
- Turnout: Winter and Summer drop-downs (Day, Night, Day & night, Kept in), plus optional notes.
- Worming: whether the horse is on a worm egg count (WEC) programme, last WEC date and result, last wormed date and the wormer used.
- Tack & rugs includes the horse's peg number, which owners can update.
- Contacts: each horse has its own vet, farrier and physio, with tap-to-call numbers. Staff can see them.
- Livery, barn, stable and turnout field are set by the yard owner only; owners see them read-only.
- Requests show as **Pending** until the yard owner or staff accept them, then Accepted, then Done or Not done.
- Tell the yard: ask for full livery for the day, the horse to be kept in, to be ready for the farrier, a haynet in the morning or evening, or something else (a short note). The owner is told when the yard marks it done or not done.
- Notifications (bell on the home screen, and pushed to the phone): new lesson times to book, answers to requests, and vaccination reminders 30 and 14 days before a booster is due, 48 and 24 hours before, then every day while it's overdue.
- See their account: a running statement of invoices and payments, with the balance after each.

**Yard owners**
- Date fields: step a day or a week with the arrows, or tap the date to pick from a month.
- Today dashboard. "Needs attention" lists owner requests (with Done / Not done, which notify the owner), overdue vaccinations and service requests. Below that: horses under vet care, vaccinations due soon, the week ahead and the noticeboard.
- Barns (e.g. Top Barn, Middle Barn, Mews Stables): add and remove them in Yard settings, add stables to each, and pick each horse's barn and stable from drop-downs. Move or swap horses between barns, stables and fields from the stables view or the horse's page.
- Yard view with a stable map grouped by barn, turnout fields (including resting fields), turnout routines and livery clients.
- Message one owner, or several or all of them at once. Each person receives it in their own private conversation.
- Barn groups (Messages): a group chat for each barn, with the yard owner, staff and the owners of the horses in that barn. Everyone in the group can post and reply, and gets a notification. Owner requests (care and extra services) don't go into messages: they wait in Needs attention, and an extra service goes on the owner's next invoice once it's accepted or ticked done.
- Download everything as one CSV file (yard owners: the whole yard; horse owners: their own data). Remove the yard from the app with two clicks: everyone is told, owners are offered their data, and it is deleted permanently after 7 days unless the yard owner keeps it.
- Post updates to the noticeboard page. The yard owner and staff can edit any notice and pin or unpin it; pinned notices sit at the top. A ticker at the top of Today cycles through the latest.
- Add yard events to the diary, with a start and end time, an optional arena (which then shows as booked in the arena diary) and an optional announcement to everyone. Add your own event types or rename them.
- Calendars: tap the month name (or "Month view") to open the whole month.
- Horse profile: a **Last seen** section with the last farrier, dentist, physio, saddle fitter and vaccination dates. Adding a newer vaccination clears the older one's overdue warning.
- **Paperwork** on each horse's page: tick "Yard induction done" and "Livery contract signed". It records who ticked it and when. Only the yard owner sees it.
- Owner requests (Tell the yard and extra services) show in the diary under "Requests" on the day they're for, listing every horse's requests with who sent them and whether they're waiting, done or not done. Tap one to open that request, with Done / Not done. Staff see the same list, and horse owners see their own requests in their diary.
- Owner requests list (yard owner and staff): open "Today's requests" on Today, or "Tick off & add notes" in the diary, to see every request for a day. Tick each one when it's done (the owner is told), untick it if it still needs doing, and add a yard note that only the yard owner and staff can see.
- Arenas (indoor, outdoor and isolation): block hours as hired out, maintenance or yard use, with details. The lesson arena shows lesson times.
- Lesson prices: set a price for each length (30, 45 and 60 minutes) in *Settings → Lessons* or Pricing. Lessons lists every length with its price, for the yard and for horse owners. A length without its own price is worked out from the 30-minute price.
- Lesson diary: choose the lesson length (30, 45 or 60 minutes) and whether they're for flat, jumping or both, then tap times to offer them as lessons, repeat a day's times weekly for the next 4 weeks, and see who has booked. Cancelling a booked lesson messages the owner.
- Raise invoices. Livery charges come from your monthly livery prices, and requested services and booked lessons can be pulled straight in. Then send the invoice and record payments.
- Export for accounts (Billing): download sent invoices for a month or tax year (6 April unless the yard sets its own start date) as a Xero or QuickBooks import file, or a plain spreadsheet for Sage, FreeAgent or an accountant, plus a payments file. Set the Xero sales account code, the QuickBooks product/service and whether prices include VAT.
- **Invoice everyone** (Billing): one invoice per horse owner for the month, with each horse's livery and any extras and lessons not yet billed. Change a horse's days if it arrived or left part way through and the price is worked out from the monthly fee. Untick anyone to leave them out, set the invoice and due dates, then send them all or save them as drafts to check. Owners already invoiced for that month are skipped.
- **Automatic monthly invoices:** choose the day of the month, when payment is due (7, 14, 28 or 30 days), and whether they go straight to owners or wait as drafts for you. You get a notification either way. In this demo the run happens when the app is next opened on or after that day; with a server it runs at the start of the day.
- **Part month** on a single invoice or in Invoice everyone: enter the days to charge for a horse and the app works out the livery, or enter your own daily charge.
- **Cancel a request:** owner requests (care requests like keep in or a haynet, and extra services like clipping) have a Cancel button alongside Accept, Done and Not done, in Needs attention, the day's requests and the request itself. Type a one-line reason (e.g. "Clippers away for repair"). The owner is told the reason and sees it on the request and in their diary. Cancelled extra services are never charged.
- **Edit invoices** after sending, to fix mistakes. The owner is told it was updated.
- Owners get a push notification as soon as an invoice is sent to them, as well as a note in their messages.
- See a running tally for each owner and the total owed to the yard, in Billing (the Today screen keeps money off it).
- Opening lesson times notifies every horse owner (times added in one go are sent as one notification).
- Yard settings has tabs: About, Users, Livery Types, Barns, Turnout (fields), Lessons, Services, Notifications, Subscription and Support.
- **Quiet hours** (*Settings → Notifications*): choose times (e.g. 21:00 to 07:00) when nothing pops up on your phone. Notifications still go in your inbox.
- **Subscription** (*Settings → Subscription*): a one-off fee for the yard (`YARD_FEE`, free for now: set to 0), then £2 (`LIVERY_FEE`) on every horse owner's first invoice, as "Hoof & Home setup", so the yard passes it on. It's 100% off for now (`LIVERY_FEE_PERCENT_OFF`; set to 0 to charge it): the invoice shows the fee and a matching minus line. Prices are set in `src/data/plan.ts`.
- **Promo codes:** the Subscription page has a promo code box. Promo codes (set in `PROMO_CODES` in `src/data/plan.ts`; `LAUNCH20` and `WELCOME10` are examples) take money off the yard fee once there is one. Staff accounts are always free.
- **Refer a yard:** every yard has a referral code (like `HH-482100`) and a Share button. When another yard enters it in its promo code box, the yard that shared it gets 3 months free, and more for each yard it refers. The yard owner is told.
- **Branding:** *Settings → About → Branding*. The yard owner uploads their logo and picks the app colour from a set of colours. Everyone at the yard sees the logo and yard name at the top of each page, and buttons and highlights in that colour.
- Horses tab (yard owner and staff): every horse on the yard, searchable by horse or owner, filtered by barn or vet care; tap to open the profile.
- Needs attention: Today shows just the count; tap it for the full list (owner requests with Done / Not done, overdue vaccinations, service requests and payments to confirm).
- Reports: total horses, with mares and geldings; the number of horses on hay, haylage, straw, shavings and other bedding, filtered by barn. Tap a count to list those horses; tap a horse to open it. CSV export for ordering. Requested items: the feed, bedding and other extras owners have asked for this month, last month or this year, with the total quantity and value of each; tap one to see who asked and when.
- Users: the yard owner adds people and sets each one's access (Horse owner or Staff) from the Users tab in settings. Horse owners only ever see and edit their own horses and invoices.
- Barns: type the number of stables in each barn and they're numbered for you; pick each horse's stable from a drop-down.
- Pay now: owners pay an invoice by card (the yard's own payment link, or a demo card payment) or by bank transfer using the yard's details, then tap "I've sent the payment" so the yard is told and can confirm it.
- Invoices: every invoice shows the yard's bank details (set in Settings → About → Payment details on invoices) and a payment due date the yard owner can change. Paste a Stripe Payment Link in settings to offer card payments. When an invoice goes overdue the owner gets a polite push reminder, then one a week while anything is left to pay. Part-paid invoices show how much is left in the recent invoices list and the owner's account.
- Farrier: horse owners get a push notification when a farrier visit is booked and again the day before. Owners pay the farrier direct and upload a screenshot of the payment on the visit, which the yard owner and staff can see. Screenshots are deleted 4 days after the appointment.
- Arrange sections: the yard owner and staff can move the sections of a horse profile up or down ("Arrange sections" at the bottom), and everyone can do the same on their home page. Each person's order is saved for them.
- Getting around: the bar of tabs at the bottom stays on every page, with the tab you're working under highlighted. On Today, the Vet care box opens the horse when only one is under vet care, or the Horses list filtered to vet care.
- Emergency contacts: a horse's emergency contact is its owner, and each owner adds a next of kin for when they can't be reached. Both show with tap-to-call on the horse's page.
- Pricing: one page for livery prices (Full, Part, DIY and more), lesson prices for each length and a price list by category (Clipping: Full, Hunter and Trace Clip; Grooming: Tidy up & Trim; extras). Invoices add any item with one tap, and items marked "owners can request" show up for owners.
- Features: switch parts of the app on or off for the yard (lessons, arena diary, owner requests, extra services, invoices, messaging, noticeboard, events, vaccination reminders). Anything switched off disappears for everyone, and nothing is deleted.
- Settings: yard details, barns, arenas and opening hours, instructor and lesson arena.

**Yard staff**
- Open any livery's contact page (phone, email, next of kin, horses) and call or email them. Billing, the checklist and removing people stay with the yard owner.
- See the turnout plan: each field with the horses that go in it and when, for winter or summer, and the horses with no field yet.
- The same Today, Yard and Diary screens, and full horse care details. Staff can't see passports, vaccinations, billing or messages, and can't plan lessons, arenas or events.
- Answer owner requests with Done / Not done, and post noticeboard updates.

## Try it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run web        # opens in your browser
npm start          # then scan the QR code with the Expo Go app on your phone
```

The app runs in **demo mode** with two sample yards: Willowbrook Farm (code `WILLOWBROOK`, full of sample data) and Oakfield Livery (code `OAKFIELD`, a new yard). On the first screen, pick anyone to try the app as them, or create an account and join a yard with its code. Your changes are saved on that device. To start over, use *Settings → Reset demo data*.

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

**7. Welcome emails.** When someone joins as a yard owner, horse owner or staff, the database tells [Loops](https://loops.so), which sends the matching welcome email (see `emails/README.md`). Each person gets each one once, and people already in a yard don't get one. Do these in order, because anyone who joins while the workflows are off is counted as welcomed:

1. In Loops, turn on the three *Welcome* workflows.
2. In the Supabase **SQL Editor**, run `supabase/migrations/20261222000000_welcome_emails.sql`.
3. In Loops, make an API key (**Settings → API**). In Supabase, open the **Vault** and add a secret named `loops_api_key` with the key as its value. Nothing is sent until this is there; delete it to stop. Never put the key in the app or in this repository.
4. Try it: sign up with a new email address and set up or join a yard. To see what Loops answered in the last few hours (200 means it was accepted):

```sql
select w.created_at, w.role, r.status_code, r.content, r.error_msg from public.welcome_events w left join net._http_response r on r.id = w.request_id order by w.created_at desc limit 20;
```

Someone who signs up without a yard gets their email when they join or set one up. If Loops can't be reached at that moment, the email isn't tried again. Deleting an account in the app doesn't delete the person from Loops: do that there, under **Audience**.

**Checks.** `supabase/tests/permissions_test.sql` signs in as a yard owner, staff, two horse owners and a stranger and checks each can only see and change what they should; `supabase/tests/admin_test.sql` checks only admins can use the admin page; `supabase/tests/welcome_emails_test.sql` checks who is sent to Loops. Run them against a test project (they undo everything when they finish):

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/permissions_test.sql
```

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/admin_test.sql
```

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/welcome_emails_test.sql
```

**How the server keeps things private.** Each yard is a set of rows, one per horse, visit, invoice and so on, and the database decides who may read or change each one. Horse owners see the yard's shared things (stables, lessons, notices) and only their own horses, bills and messages. Staff see horse care but not invoices or payments. Notes only the yard team should read (a client's notes and checks, the yard's notes on requests) are kept in separate rows owners can't read. Joining by code, creating a yard and referral codes all run on the server.

**Not on the server yet:**
- Push notifications are still sent by the app on each person's phone, and the daily reminders run when the yard owner (or, for their own horses, the horse owner) opens the app.
- Card payments: see *Next steps*.
- Changes need a connection: with no signal, the app says so and doesn't keep them for later.
- Everyone in a yard can open its uploaded photos if they have the link (each link lasts a few hours).

## How it's built

```
src/
  app/                  screens (Expo Router: each file is a screen)
    index.tsx           welcome / choose an account
    signup.tsx join.tsx create an account; join a yard by code or set one up
    owner/              horse owner tabs: Home, My horses, Diary, Messages, Account
    yard/               yard owner tabs: Today, Yard, Diary, Messages, Billing
    horse/              horse profile, edit, and add-a-record (visit, vaccination, training, document)
    invoice/ event/ client/ thread/   detail screens
    booking.tsx  broadcast.tsx  notice.tsx  service-request.tsx  profile.tsx  yard-settings.tsx
  components/           shared UI (ui.tsx), calendar, ledger, cards (shared.tsx), chat (ThreadView.tsx)
  data/
    types.ts            the data model
    seed.ts             the sample yard
    yards.ts            many yards: codes, joining, new yards
    store.tsx           useStore(): the demo store, or the server's when it's set up
    localStore.tsx      the demo: everything saved on this device
    remoteStore.tsx     the server: accounts, loading and saving yards, live updates, photo uploads
    sync.ts             turns a yard into the server's rows and back, and works out what changed
  lib/supabase.ts       the server connection (made only when .env.local has its settings)
    util.ts             dates, money, running-balance calculations
  theme.ts              brand colours and fonts
assets/                 logo, app icon, splash, arch pattern
supabase/
  migrations/           the database: tables, privacy rules, server functions, photo storage
  tests/                permission checks for each kind of person
```

**Brand:** Hunter Green `#1B3526`, Warm Cream `#F5E7D6`, Stone Taupe `#B8A38C` and Saddle Brown `#7A4A34`, with Montserrat for text and Playfair Display for headings. The app icon and logo files come from the Hoof & Home logo.

Checks: `npm run typecheck`.

## Next steps

1. **Go live on the server.** The backend is built (see *Connect the server*): make the Supabase project, connect the app, and try it with a friendly yard before launch.
2. **Invite links.** A link that fills in the yard code for the horse owner.
3. **Push from the server.** Notifications are already worked out in `src/data/notify.ts` and shown on the device signed in. Next, the same rules run on the server each morning (a Supabase Edge Function on a schedule) and send through [Expo push notifications](https://docs.expo.dev/push-notifications/overview/), so the yard opening lessons reaches every owner's phone. Messages and invoices can be added to the same system.
4. **Online payments.** For example Stripe or GoCardless, so invoices can be paid in the app, and so the Hoof & Home subscription takes a real card payment (it's a demo button for now).
5. **Your support inbox and FAQs.** The support email (`SUPPORT_EMAIL`, hello@hoofandhome.co.uk), the FAQs and the how-to tips are all in `src/data/help.ts`; edit them there.
6. **App stores.** Build and submit with [EAS](https://docs.expo.dev/eas/) (`npx eas-cli build`). This needs an Apple Developer account (£79/year) and a Google Play account ($25, paid once).
