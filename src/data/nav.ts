import { type Href, router } from 'expo-router';

import type { Result } from './storeTypes';
import type { Role } from './types';
import { homeFor } from './util';

/**
 * Close the current screen. If there's nothing behind it (it was opened from a link, or the phone reloaded the page
 * while they were in another app), go to the page it belongs to instead.
 */
export function goBack(otherwise: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(otherwise);
}

/** Where someone goes once they're signed in: their own pages, or the page for joining a yard if they aren't in one. */
export function afterSignIn(r: Result): Href {
  if (r.role) return homeFor(r.role);
  return r.wrongCode ? { pathname: '/join', params: { code: r.wrongCode, wrong: 1 } } : '/join';
}

/** Which tab each page belongs under, so the menu shows where you are and Back always has somewhere sensible to go. */
const SECTION: Record<string, string> = {
  horse: 'horses',
  client: 'horses',
  thread: 'messages',
  group: 'messages',
  broadcast: 'messages',
  event: 'diary',
  lessons: 'diary',
  booking: 'diary',
  'yard-visit': 'diary',
  invoice: 'billing',
  accounts: 'billing',
  noticeboard: 'index',
  notice: 'index',
  attention: 'index',
  requests: 'index',
  request: 'index',
  notifications: 'index',
  reports: 'index',
  visit: 'diary',
  ask: 'index',
  'care-request': 'index',
  'service-request': 'index',
  'log-extra': 'index',
};

/** The tab a page sits under for this person ('index' is their home tab), or undefined for pages of their own. */
export function sectionOf(route: string, role: Role): string | undefined {
  const s = SECTION[route.split('/')[0]];
  // Horse owners have an account where the yard has billing.
  return role === 'owner' && s === 'billing' ? 'account' : s;
}

/** Opened from the Settings page, so that's where Back goes. */
const SETTINGS = new Set(['yard-settings', 'pricing', 'features']);

/** The page above this one, for Back on a page opened straight from a link or a notification. */
export function upFrom(route: string, role: Role): Href {
  if (SETTINGS.has(route)) return '/profile';
  if (route.startsWith('client')) return { pathname: '/yard/horses', params: { view: 'owners', at: 'client' } };
  const section = sectionOf(route, role);
  const home = homeFor(role);
  return (section && section !== 'index' ? `${home}/${section}` : home) as Href;
}
