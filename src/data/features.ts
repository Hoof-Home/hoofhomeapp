import type { DB } from './types';

/** Parts of the app a yard owner can switch on or off for their yard. Everything is on unless switched off. */
export const FEATURES = [
  { key: 'lessons', title: 'Lessons', about: 'Offer 30, 45 or 60-minute lessons that horse owners book in the app.' },
  { key: 'arenas', title: 'Arena diary', about: 'Block out arena time for hire, maintenance or yard use.' },
  {
    key: 'requests',
    title: 'Owner requests',
    about:
      'Owners ask for full livery, keep in, farrier, haynets or a short note, and are told when it’s accepted and when it’s done.',
  },
  {
    key: 'services',
    title: 'Extra services',
    about: 'A price list of extras (clipping, rug changes, feed, bedding…) owners can request, or you can log for them.',
  },
  { key: 'billing', title: 'Invoices & accounts', about: 'Raise invoices, record payments and show each owner a running tally.' },
  {
    key: 'messages',
    title: 'Messaging',
    about: 'Private chats between the yard and each owner, a group chat for each barn, and messages to everyone.',
  },
  { key: 'noticeboard', title: 'Noticeboard', about: 'Post yard updates for everyone to read.' },
  { key: 'events', title: 'Yard events', about: 'Competitions, clinics, socials and closures in the diary.' },
  {
    key: 'vaccineReminders',
    title: 'Vaccination reminders',
    about: 'Remind owners before boosters are due and daily when overdue, and flag overdue horses to you.',
  },
] as const;

export type FeatureKey = (typeof FEATURES)[number]['key'];

/** Whether a feature is switched on for this yard. */
export function on(db: DB, key: FeatureKey): boolean {
  return db.yard.features?.[key] !== false;
}
