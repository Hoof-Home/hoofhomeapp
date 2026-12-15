import type { Role } from './types';

/**
 * Help content for everyone: the support address, the kinds of problem people can pick, the FAQs and the
 * how-to tips that pop up for new users. Edit this file to change any of them; the app picks up the change
 * on its next build.
 */

/** Where "Contact Hoof & Home" messages go. Change this to the support inbox you want to use. */
export const SUPPORT_EMAIL = 'support@hoofandhome.app';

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

export type Faq = { q: string; a: string; for?: Role[] };

/** Frequently asked questions. Leave out `for` to show a question to everyone. */
export const FAQS: Faq[] = [
  {
    q: 'How do I join my yard?',
    a: 'Ask your yard owner for the yard code. Enter it when you create your account, or later from your profile with “Join another yard”.',
  },
  {
    q: 'Can I be at more than one yard?',
    a: 'Yes. Join each one with its code, then switch between them from your profile under “Your yards”.',
  },
  {
    q: 'Who can see my horse’s details?',
    a: 'You, your yard owner and the yard’s staff. Staff see care details but not passports, vaccinations or billing. Other liveries never see your horses.',
  },
  {
    q: 'Why does my request say Pending?',
    a: 'Requests stay pending until the yard owner or staff accept them. You get a notification when it’s accepted, and again when it’s done.',
    for: ['owner'],
  },
  {
    q: 'How do I pay my invoice?',
    a: 'Open the invoice from Account. It shows your yard’s bank details, and a card payment button if your yard has set one up. Tap “I’ve paid” after a bank transfer so the yard knows to check.',
    for: ['owner'],
  },
  {
    q: 'How do I book a lesson?',
    a: 'Go to Diary, then “Book a lesson”. Pick a day and a free time, tick flat or jumping, and book. It’s added to your next invoice.',
    for: ['owner'],
  },
  {
    q: 'How do I invite horse owners?',
    a: 'Share your yard code from Settings → Users. Owners enter it when they sign up and only ever see your yard and their own horses.',
    for: ['yard'],
  },
  {
    q: 'How do I add staff?',
    a: 'Settings → Users → “Invite staff” shares a staff invite code. Staff enter it when they sign up and join as staff.',
    for: ['yard'],
  },
  {
    q: 'Can I invoice everyone at once?',
    a: 'Yes. Billing → “Invoice everyone” makes one invoice per owner for the month. You can also have it run automatically on a day you choose, and change days or a daily charge for horses that arrived or left part way through.',
    for: ['yard'],
  },
  {
    q: 'I made a mistake on an invoice. Can I fix it?',
    a: 'Yes. Open the invoice and tap “Edit invoice”. If it was already sent, the owner is told it changed and sees the new total.',
    for: ['yard'],
  },
  {
    q: 'What can staff see?',
    a: 'Every horse’s care, turnout, livery contacts, owner requests and Needs attention. Not passports, vaccinations, billing or messages.',
    for: ['yard', 'staff'],
  },
  {
    q: 'How do I turn the tips back on?',
    a: 'Profile → Help & support → “Show the tips again”.',
  },
];

export type Tip = { title: string; body: string };

/** The pop-up tips, by screen, for each kind of user. Shown once each, to people new to the app. */
export const TIPS: Record<string, Partial<Record<Role, Tip>>> = {
  home: {
    yard: {
      title: 'Welcome to Hoof & Home',
      body: 'Today shows what needs doing: the numbers at the top open your horses, vet care and to-dos. Use the tabs at the bottom to get around, and tap your picture for settings and help.',
    },
    staff: {
      title: 'Welcome to the team',
      body: 'Today shows the yard’s requests and anything that needs attention. Tick requests off as you go. The Yard tab has stables, turnout and livery contacts.',
    },
    owner: {
      title: 'Welcome to Hoof & Home',
      body: 'Home shows your horses, what’s coming up and anything from the yard. Send the yard a request, like keeping your horse in, from your horse’s page.',
    },
  },
  horses: {
    yard: {
      title: 'All your horses',
      body: 'Search by horse or owner, or filter by barn or vet care. Tap a horse for its full profile.',
    },
    staff: {
      title: 'Every horse on the yard',
      body: 'Search by name or owner. Each horse’s page has its feeding, rugs, turnout and quirks.',
    },
    owner: {
      title: 'Your horses',
      body: 'Each horse has a profile: feeding, tack, turnout, vaccinations and documents. Keep it up to date so the yard knows what to do.',
    },
  },
  horse: {
    yard: {
      title: 'A horse’s profile',
      body: 'Everything about this horse. Tap Arrange sections at the bottom to put them in the order you like.',
    },
    staff: { title: 'A horse’s profile', body: 'Care details, last visits and contacts. Tap a phone number to call.' },
    owner: {
      title: 'Your horse’s profile',
      body: 'Tap the pencil to edit. Add vaccinations and visits so reminders reach you in time.',
    },
  },
  diary: {
    yard: {
      title: 'The yard diary',
      body: 'Tap the month name to see the whole month. Add events, plan lessons and block arena time from the buttons.',
    },
    staff: {
      title: 'The yard diary',
      body: 'Visits, events, lessons and requests for each day. Tap the month name to see the whole month.',
    },
    owner: {
      title: 'Your diary',
      body: 'Your bookings and yard events. Everything coming up is listed below the calendar.',
    },
  },
  yard: {
    yard: {
      title: 'Your yard',
      body: 'Stables by barn, turnout fields and your liveries. Settings (from your profile) is where barns, prices and users live.',
    },
    staff: { title: 'The yard', body: 'Stables, the turnout plan and livery contacts.' },
  },
  messages: {
    yard: { title: 'Messages', body: 'One conversation per horse owner. “Message all” on Today sends to everyone at once.' },
    owner: { title: 'Messages', body: 'Your conversation with the yard. Invoices and bookings also show up here.' },
  },
  billing: {
    yard: {
      title: 'Billing',
      body: '“Invoice everyone” makes the month’s invoices in one go, or set it to run itself. Owners get a notification when an invoice is ready.',
    },
  },
  account: {
    owner: { title: 'Your account', body: 'Your invoices and payments. Open an invoice to see how to pay.' },
  },
  lessons: {
    yard: {
      title: 'Lessons',
      body: 'Choose the length and flat or jumping, then tap times to offer them. Owners are told when new times go up.',
    },
    owner: { title: 'Book a lesson', body: 'Pick a day, then a free time. Tick flat or jumping and book.' },
  },
};

/** Every tip for a role, in order, for the how-to guide. */
export function tipsFor(role: Role): (Tip & { screen: string })[] {
  return Object.entries(TIPS).flatMap(([screen, byRole]) => (byRole[role] ? [{ screen, ...byRole[role]! }] : []));
}
