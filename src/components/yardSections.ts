import { on } from '@/data/features';
import type { DB } from '@/data/types';

import type { IconName } from './Icon';

export type YardSection = { key: string; title: string; icon: IconName; about: string };

/**
 * The yard owner's settings, in the order they're listed: on the Settings page, and in the menu beside them on a computer.
 * Links open one with /yard-settings?tab=, followed by its key.
 */
const GROUPS: { title: string; sections: YardSection[] }[] = [
  {
    title: 'Your yard',
    sections: [
      { key: 'About', title: 'About the yard', icon: 'home', about: 'Name, address, arenas and hours' },
      { key: 'Branding', title: 'Logo and colour', icon: 'palette', about: 'Make the app your own' },
      { key: 'Users', title: 'People', icon: 'users', about: 'Your yard code, horse owners and staff' },
      { key: 'Barns', title: 'Barns and stables', icon: 'barn', about: 'Add, rename and remove them' },
      { key: 'Turnout', title: 'Fields', icon: 'field', about: 'For your turnout plan' },
    ],
  },
  {
    title: 'Money',
    sections: [
      { key: 'Prices', title: 'Prices', icon: 'tag', about: 'Livery, lessons and extras' },
      { key: 'Payments', title: 'Getting paid', icon: 'credit-card', about: 'Your bank details and card payments' },
      { key: 'Subscription', title: 'Subscription', icon: 'star', about: 'Your plan with Hoof & Home' },
    ],
  },
  {
    title: 'The app',
    sections: [
      { key: 'Features', title: 'Features', icon: 'sliders', about: 'Switch off what you don’t use' },
      { key: 'Lessons', title: 'Lessons', icon: 'lesson', about: 'Who teaches, and where' },
      { key: 'Your data', title: 'Your data', icon: 'download', about: 'Download it, or remove the yard' },
    ],
  },
];

/** Without those for features the yard has switched off. */
export function yardSections(db: DB) {
  return GROUPS.map((g) => ({ ...g, sections: g.sections.filter((s) => s.key !== 'Lessons' || on(db, 'lessons')) }));
}

/** Sections that have been folded into another, so links to them still work. */
const NOW_IN: Record<string, string> = { 'Livery Types': 'Prices', Services: 'Prices' };

/** The section a link asks for. Two aren't in the list, as everyone has them on Settings and Help, but still open. */
export function yardSection(db: DB, tab?: string): YardSection {
  const all = [
    ...yardSections(db).flatMap((g) => g.sections),
    { key: 'Notifications', title: 'Quiet hours', icon: 'moon', about: '' } as const,
    { key: 'Support', title: 'Get in touch', icon: 'help-circle', about: '' } as const,
  ];
  const key = (tab && NOW_IN[tab]) ?? tab;
  return all.find((s) => s.key === key) ?? all[0];
}
