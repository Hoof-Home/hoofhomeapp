import { Platform } from 'react-native';

import {
  PRICE,
  PRICE_FROM_WORDS,
  REFERRAL_FREE_MONTHS,
  SHOWS_PRICE,
  SIZE_WORDS,
  type YardPrice,
  dayWords,
  perMonth,
  priceOf,
  standing,
} from './plan';
import type { DB, Role } from './types';

/**
 * Help content for everyone: the support address, the kinds of problem people can pick, the FAQs and the
 * how-to tips that pop up for new users. Edit this file to change any of them; the app picks up the change
 * on its next build.
 */

/** Where "Contact Hoof & Home" messages go. Change this to the support inbox you want to use. */
export const SUPPORT_EMAIL = 'hello@hoofandhome.co.uk';

/** The choices in the "Type of issue" drop-down on the support form. */
export const ISSUE_TYPES = [
  'Something isn’t working',
  'Invoices and payments',
  'Signing in or my account',
  'Joining or leaving a yard',
  'Notifications',
  'An idea or suggestion',
  'Something else',
];

type Faq = {
  q: string;
  /** Or how to write it, for an answer that depends on what the yard pays. */
  a: string | ((price: YardPrice) => string);
  for?: Role[];
  /** Only makes sense in a browser. */
  web?: boolean;
  /**
   * About what a yard pays us, which apps from the App Store and Google Play leave out (see plan.ts). `pays` is for yards that
   * do, and `always` for those that are free for good.
   */
  price?: 'pays' | 'always';
};

const HOME_SCREEN: Faq = {
  q: 'Can I have it on my phone like an app?',
  a: 'Yes. Tap the settings button, then “Keep it on your home screen”. It gets its own icon and opens full screen, with nothing to download from an app store.',
  web: true,
};

/**
 * FAQs for yard owners and staff. Leave out `for` to show a question to both; `for: ['yard']` shows it to yard
 * owners only.
 */
export const YARD_FAQS: Faq[] = [
  {
    q: 'How do I invite horse owners?',
    a: 'Settings → People → “Invite horse owners” sends them your yard code and a link. They sign up with it, and only ever see your yard and their own horses.',
    for: ['yard'],
  },
  {
    q: 'How do I add staff? Do they cost anything?',
    a: 'Settings → People → “Invite your staff” sends them a staff code. They sign up with it and join as staff. Staff accounts are always free.',
  },
  {
    q: 'Can I put my invoices into Xero or QuickBooks?',
    a: 'Yes. Billing → “Export for accounts”. Pick the period (a month or a tax year: 6 April to 5 April unless you change the start date there) and your package, then download the invoices file and import it into Xero or QuickBooks. There is also a plain spreadsheet for Sage, FreeAgent or your accountant, and a payments file. Draft invoices are left out until they are sent.',
    for: ['yard'],
  },
  {
    q: 'What can staff see?',
    a: 'Every horse’s care, turnout, livery contacts, owner requests, the barn group chats and everything waiting to be done. Not passports, vaccinations, billing or your private chats.',
  },
  {
    q: 'How do I accept, finish or turn down a request?',
    a: 'From Today, under “Waiting for you”. Tap Accept, then Done when it’s finished. If you can’t do it, tap “Can’t do it” and give a one-line reason: the owner is told.',
  },
  {
    q: 'Somebody asked me for an extra in person. How does it get on their bill?',
    a: 'Today → “Log an extra”. Pick the horse, or several, tick what they had and tap “Log it”. It goes on the owner’s next invoice and they’re told. If it still needs doing, untick “It’s already done” or pick a later day, and it goes on your list instead.',
  },
  {
    q: 'Can I invoice everyone at once?',
    a: 'Yes. Billing → “Invoice everyone” makes one invoice per owner for the month, with livery, extras and lessons on it. Tap a horse’s “Here for part of the month?” if they came or left part way through. To have it done for you, turn on Billing → “Automatic monthly invoices”.',
    for: ['yard'],
  },
  {
    q: 'Can I charge one horse owner a different price for livery?',
    a: 'Yes. Open their page, or go to Settings → Prices → “Who pays what”, and tap their horse. Pick a livery type, or switch on “A different price” and type what you’ve agreed. Their invoices use it from then on, and other owners don’t see it.',
    for: ['yard'],
  },
  {
    q: 'I made a mistake on an invoice. Can I fix it?',
    a: 'Yes. Open the invoice, tap the “…” button at the top, then “Edit invoice”. If it was already sent, the owner is told it changed and sees the new total. A payment recorded by mistake can be taken off there too, from the “…” beside the payment.',
    for: ['yard'],
  },
  {
    q: 'What does Hoof & Home cost?',
    a: `Nothing, for your yard. It was here before ${PRICE_FROM_WORDS} 2027, so it’s free for good, for you, your staff and your horse owners. Yards that sign up from then pay from ${PRICE}.`,
    for: ['yard'],
    price: 'always',
  },
  {
    q: 'What does Hoof & Home cost?',
    a: ({ price, bySize, kept, keepBy }) =>
      [
        bySize
          ? `It goes by how many horses you have in the app. Each month it’s ${SIZE_WORDS}. If your number changes, so does your next payment, and you’ll hear at least a week before it goes up.`
          : `${perMonth(price)} for your whole yard, however many horses and people${kept ? ', for as long as you’re with us' : ''}.`,
        'Staff and horse owners don’t pay us anything.',
        `Set it up in Settings → Subscription, with a card${keepBy ? `. Do that by ${dayWords(keepBy)}, and it’s your price for good` : ''}.`,
        'The same place is where you change your card, see your receipts or stop.',
      ].join(' '),
    for: ['yard'],
    price: 'pays',
  },
  {
    q: 'Can I pass the cost on to my horse owners?',
    a: `Yes. Settings → Subscription → “Share it between your horse owners”. Everyone with a horse at your yard gets an equal share on their invoice, with that month’s livery. Together they never pay more than you do, and you can take it off any invoice.`,
    for: ['yard'],
    price: 'pays',
  },
  {
    q: 'How do I stop paying?',
    a: 'Settings → Subscription → “Manage payment”, then cancel. You won’t be charged again. If you’re leaving for good, removing your yard (Settings → Your data) stops your payments too.',
    for: ['yard'],
    price: 'pays',
  },
  {
    q: 'Where do I enter a promo code?',
    a: 'On the payment page, when you set up your payment: tap “Add promotion code”. A code from another yard goes in Settings → Subscription → “Enter a code” instead.',
    for: ['yard'],
    price: 'pays',
  },
  {
    q: 'How do I get free months?',
    a: `Settings → Subscription → “Share your code”. When a yard that enters it makes its first payment, your next ${REFERRAL_FREE_MONTHS} months are free.`,
    for: ['yard'],
    price: 'pays',
  },
  {
    q: 'How do I download my yard’s data?',
    a: 'Settings → Your data → Download yard data (CSV). One file with everything: people, horses, health records, requests, invoices, payments, lessons, events and messages.',
    for: ['yard'],
  },
  {
    q: 'How do I remove my yard from Hoof & Home?',
    a: 'Settings → Your data → Remove yard from app, then confirm. Everyone at the yard is told and horse owners are offered their data as a CSV file. The data stays for 7 days only, then it is deleted permanently. Until then you can keep the yard from the same page.',
    for: ['yard'],
  },
  {
    q: 'Can I download my data?',
    a: 'Yes. Tap the settings button, then “Download your data”: your details, your horses, their health and care records, requests, invoices and payments. Messages aren’t in it.',
    for: ['owner'],
  },
  {
    q: 'What happens if the yard removes me?',
    a: 'You’re told straight away and have 7 days to download your data. After that you won’t see the yard, and your horses come off its list. The yard decides whether you can still ask for extras in those 7 days.',
    for: ['owner'],
  },
  {
    q: 'How do I remove a horse owner?',
    a: 'Open their page (or Settings → People), tap the three dots, then Remove. They get 7 days’ notice to download their data, and you choose whether they can still ask for extras. Until the 7 days are up you can change that, or keep them, on their page.',
    for: ['yard'],
  },
  {
    q: 'How do I delete my account?',
    a: 'Tap the settings button, then “Delete my account” at the bottom. Type DELETE to confirm. You leave every yard, your horses and requests are deleted, and you can’t log in again. Invoices and payments stay with the yard. If you run a yard, remove the yard first (Settings → Your data).',
  },
  {
    q: 'Can I add my logo and colours?',
    a: 'Yes. Settings → “Logo and colour”. Upload your logo and pick a colour: everyone at your yard sees them in the app.',
    for: ['yard'],
  },
  HOME_SCREEN,
  {
    q: 'Can I stop notifications at night?',
    a: 'Yes. Tap the settings button, then turn on Quiet hours. Pick the times and nothing pops up or buzzes in between. It all still waits in your notifications.',
  },
  {
    q: 'How do I change my password or log out?',
    a: 'Tap the settings button. Both are under “Your account”, near the bottom.',
  },
  {
    q: 'I forgot my password.',
    a: 'On the log in page, tap “Forgotten it?” above the password box and set a new one.',
  },
  {
    q: 'How do I turn the tips back on?',
    a: 'Settings → Help and support → “Show these as I go”.',
  },
];

/** FAQs for horse owners. */
export const OWNER_FAQS: Faq[] = [
  {
    q: 'How do I join my yard?',
    a: 'Ask your yard owner for the yard code or an invite link. Use it when you create your account, or later from Settings with “Join another yard”.',
  },
  {
    q: 'Can I be at more than one yard?',
    a: 'Yes. Join each one with its code, then switch between them in Settings, under “Your yards”.',
  },
  {
    q: 'Who can see my horse’s details?',
    a: 'You, your yard owner and the yard’s staff. Staff see care details but not passports, vaccinations or billing. Other liveries never see your horses.',
  },
  {
    q: 'Why does my request say Pending?',
    a: 'Requests stay pending until the yard owner or staff accept them. You get a notification when it’s accepted, and again when it’s done. If they can’t do it, they’ll tell you why.',
  },
  {
    q: 'How do I pay my invoice?',
    a: 'Tap “Pay” at the top of Account. You’ll see your yard’s bank details, ready to copy into your banking app, and a card button if your yard takes cards. After a transfer, tap “I’ve sent the transfer” so the yard knows to look out for it.',
  },
  {
    q: 'What is “Hoof & Home app” on my invoice?',
    a: 'Your yard pays a monthly price for this app, and some yards share it between their horse owners. That line is your share for the month. It’s your yard’s choice and goes to your yard, not to us, so ask them if you have a question about it.',
  },
  {
    q: 'How do I book a lesson?',
    a: 'Tap “Book a lesson” on Home or in your Diary. Pick a day, tap Book beside a free time, choose flat or jumping, and that’s it. It’s added to your next invoice.',
  },
  HOME_SCREEN,
  {
    q: 'Who is my horse’s emergency contact?',
    a: 'You are. If the yard can’t reach you, they’ll call your next of kin: add them in Settings.',
  },
  {
    q: 'How do I change my password or log out?',
    a: 'Tap the settings button. Both are under “Your account”, near the bottom.',
  },
  {
    q: 'I forgot my password.',
    a: 'On the log in page, tap “Forgotten it?” above the password box and set a new one.',
  },
  {
    q: 'How do I turn the tips back on?',
    a: 'Settings → Help and support → “Show these as I go”.',
  },
];

/** The FAQs for one kind of user, at this yard. */
export function faqsFor(role: Role, db: DB): { q: string; a: string }[] {
  const price = standing(db.yard) === 'always' ? 'always' : 'pays';
  return (role === 'owner' ? OWNER_FAQS : YARD_FAQS)
    .filter(
      (f) =>
        (!f.for || f.for.includes(role)) && (!f.web || Platform.OS === 'web') && (!f.price || (SHOWS_PRICE && f.price === price)),
    )
    .map(({ q, a }) => ({ q, a: typeof a === 'string' ? a : a(priceOf(db)) }));
}

export type Tip = { title: string; body: string };

/** The pop-up tips, by screen, for each kind of user. Shown once each, to people new to the app. */
export const TIPS: Record<string, Partial<Record<Role, Tip>>> = {
  home: {
    yard: {
      title: 'Welcome to Hoof & Home',
      body: 'Today shows what needs doing: anything waiting for you comes first, then what’s on this week. The settings button has your prices, people and help.',
    },
    staff: {
      title: 'Welcome to the team',
      body: 'Today shows what’s waiting to be done. Tick each one off as you go. Horses has every horse, the stables, turnout and livery contacts.',
    },
    owner: {
      title: 'Welcome to Hoof & Home',
      body: 'Home shows your horses, what’s coming up and anything from the yard. Want your horse kept in, or an extra haynet? Tap “Ask the yard”.',
    },
  },
  horses: {
    yard: {
      title: 'All your horses',
      body: 'Tap a horse for everything about it, or add one yourself. The tabs along the top show your stables, turnout and horse owners.',
    },
    staff: {
      title: 'Every horse on the yard',
      body: 'Each horse’s page has its feeding, rugs, turnout and quirks. The tabs along the top show the stables, turnout and livery contacts.',
    },
    owner: {
      title: 'Your horses',
      body: 'Each horse has a profile: feeding, tack, turnout, vaccinations and documents. Keep it up to date so the yard knows what to do.',
    },
  },
  horse: {
    yard: {
      title: 'A horse’s profile',
      body: 'Everything about this horse, with an Edit on each part. Tap Arrange sections at the bottom to put them in the order you like.',
    },
    staff: { title: 'A horse’s profile', body: 'Care details, last visits and contacts. Tap a phone number to call.' },
    owner: {
      title: 'Your horse’s profile',
      body: 'Tap Edit on any part to change just that. Add vaccinations and visits so reminders reach you in time.',
    },
  },
  diary: {
    yard: {
      title: 'The yard diary',
      body: 'Everything on at the yard, day by day. Tap Add for an event, a vet or farrier visit, lessons or arena time.',
    },
    staff: {
      title: 'The yard diary',
      body: 'Visits, events, lessons and requests for each day.',
    },
    owner: {
      title: 'Your diary',
      body: 'Your bookings and yard events. Everything coming up is listed below the calendar.',
    },
  },
  yard: {
    yard: {
      title: 'Your stables',
      body: 'Every barn, door by door. Tap a horse to open its page, or an empty stable to fill it. “Move a horse” swaps two in a couple of taps.',
    },
    staff: { title: 'The stables', body: 'Every barn, door by door. Tap a horse to open its page.' },
  },
  messages: {
    yard: {
      title: 'Messages',
      body: 'A group chat for each barn, and a private conversation with each horse owner. “Message everyone” sends to them all at once.',
    },
    owner: {
      title: 'Messages',
      body: 'Your private chat with the yard, and a group for your barn. Invoices and bookings also show up here; requests have a page of their own: “Ask the yard”, on Home.',
    },
    staff: {
      title: 'Messages',
      body: 'A group chat for each barn, with its horse owners. Post updates and answer questions there.',
    },
  },
  billing: {
    yard: {
      title: 'Billing',
      body: '“Invoice everyone” makes the month’s invoices in one go, or set it to run itself. Owners get a notification when an invoice is ready.',
    },
  },
  account: {
    owner: { title: 'Your account', body: 'What you owe, and everything you’ve paid. Tap “Pay” to see how to pay an invoice.' },
  },
  lessons: {
    yard: {
      title: 'Lessons',
      body: 'Pick a day and tap “Add times” to put lessons up. Owners are told and book themselves in, or tap “Book in” to do it for them.',
    },
    owner: {
      title: 'Book a lesson',
      body: 'Pick a day, then tap Book beside a free time. The number on a day is how many are free.',
    },
  },
};

/** Every tip for a role, in order, for the how-to guide. */
export function tipsFor(role: Role): (Tip & { screen: string })[] {
  return Object.entries(TIPS).flatMap(([screen, byRole]) => (byRole[role] ? [{ screen, ...byRole[role]! }] : []));
}
