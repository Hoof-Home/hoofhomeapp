import type { DB, User } from './types';
import { addDays, formatDate, today, uid } from './util';
import { removeFromYard } from './yards';

/**
 * Removing a yard from Hoof & Home. The yard owner confirms twice; everyone at the yard is told and offered their
 * data as a CSV file. The yard's data is kept for CLOSE_DAYS days, then deleted for good the next time the app opens.
 * Until then the yard owner can change their mind.
 */

export const CLOSE_DAYS = 7;

/** The date the yard's data is deleted, if it's being removed. */
export function deleteOn(db: DB): string | undefined {
  return db.yard.closing?.deleteOn;
}

/** True once the yard's 7 days are up: its data should be deleted. */
export function dueForDeletion(db: DB, now = today()): boolean {
  const d = deleteOn(db);
  return !!d && d <= now;
}

/** Days left before deletion (0 on the last day). */
export function daysLeft(db: DB, now = today()): number {
  const d = deleteOn(db);
  if (!d) return 0;
  return Math.max(0, Math.round((Date.parse(d) - Date.parse(now)) / 86400000));
}

/** The wording everyone sees: when the data goes. */
export function deletionNotice(db: DB): string {
  const d = deleteOn(db);
  return d
    ? `All of ${db.yard.name}’s data stays in Hoof & Home for ${CLOSE_DAYS} days only, until ${formatDate(d, { year: true })}. After that it is deleted permanently and can’t be got back.`
    : '';
}

export function closeYard(d: DB, byId: string) {
  const now = today();
  d.yard.closing = { requestedAt: now, deleteOn: addDays(now, CLOSE_DAYS), byId };
  const when = formatDate(d.yard.closing.deleteOn, { year: true });
  for (const u of d.users) {
    if (u.id === byId) continue;
    d.notifications.push({
      id: uid('n'),
      userId: u.id,
      kind: 'closing',
      key: `closing:${now}:${u.id}`,
      title: `${d.yard.name} is leaving Hoof & Home`,
      body:
        u.role === 'owner'
          ? `Download your data as a CSV file before ${when}. After that it is deleted permanently.`
          : `The yard’s data will be deleted permanently on ${when}.`,
      href: u.role === 'owner' ? '/owner/account' : undefined,
      at: new Date().toISOString(),
      read: false,
      delivered: false,
    });
  }
}

/** The yard owner changed their mind within the 7 days. */
export function keepYard(d: DB) {
  if (!d.yard.closing) return;
  const byId = d.yard.closing.byId;
  delete d.yard.closing;
  for (const u of d.users) {
    if (u.id === byId) continue;
    d.notifications.push({
      id: uid('n'),
      userId: u.id,
      kind: 'closing',
      key: `kept:${new Date().toISOString()}:${u.id}`,
      title: `${d.yard.name} is staying on Hoof & Home`,
      body: 'Nothing will be deleted. Everything carries on as before.',
      at: new Date().toISOString(),
      read: false,
      delivered: false,
    });
  }
}

/**
 * Removing one horse owner from a yard. The yard owner gives notice; the horse owner is told, and has NOTICE_DAYS days to
 * download their data. The yard owner chooses whether they can still ask for extras in that time, and can change their
 * mind. Then they're taken out of the yard: by the server (supabase/migrations/20261230000000_removal_notice.sql), or in
 * the demo the next time the app opens.
 */
export const NOTICE_DAYS = 7;

function tell(d: DB, userId: string, key: string, title: string, body: string) {
  d.notifications.push({
    id: uid('n'),
    userId,
    kind: 'closing',
    key: `${key}:${userId}:${Date.now()}`,
    title,
    body,
    href: '/owner',
    at: new Date().toISOString(),
    read: false,
    delivered: false,
  });
}

/** "3 days left." */
export function noticeLeft(until: string, now = today()): string {
  const n = Math.max(0, Math.round((Date.parse(until) - Date.parse(now)) / 86400000));
  return `${n} day${n === 1 ? '' : 's'} left.`;
}

/** What the horse owner is told. */
export function noticeText(db: DB, until: string): string {
  return `Download your data before ${formatDate(until, { year: true })}. From then you won’t see ${db.yard.name} in Hoof & Home any more.`;
}
export const servicesOffText = 'The yard has turned off extras until then.';

export function giveNotice(d: DB, userId: string, byId: string, canRequest: boolean) {
  const u = d.users.find((x) => x.id === userId);
  if (!u || u.notice) return;
  const now = today();
  u.notice = { from: now, until: addDays(now, NOTICE_DAYS), byId, canRequest };
  const text = noticeText(d, u.notice.until);
  tell(d, userId, 'notice', `You’re being removed from ${d.yard.name}`, canRequest ? text : `${text} ${servicesOffText}`);
}

/** The yard owner turns extras on or off for someone on notice. */
export function setNoticeRequests(d: DB, userId: string, canRequest: boolean) {
  const u = d.users.find((x) => x.id === userId);
  if (!u?.notice || u.notice.canRequest === canRequest) return;
  u.notice = { ...u.notice, canRequest };
  const until = formatDate(u.notice.until, { year: true });
  tell(
    d,
    userId,
    'notice-extras',
    canRequest ? 'You can ask for extras again' : 'Extras are turned off',
    canRequest
      ? `${d.yard.name} has turned them back on until you leave on ${until}.`
      : `${d.yard.name} has turned them off until you leave on ${until}.`,
  );
}

/** The yard owner changed their mind: the horse owner stays. */
export function cancelNotice(d: DB, userId: string) {
  const u = d.users.find((x) => x.id === userId);
  if (!u?.notice) return;
  delete u.notice;
  tell(
    d,
    userId,
    'notice-off',
    `You’re staying at ${d.yard.name}`,
    'You’re no longer being removed. Everything carries on as before.',
  );
}

/** Whether this person may ask for extras: everyone, unless they're on notice and the yard has turned them off. */
export const canAskForExtras = (u: User): boolean => u.role !== 'owner' || !u.notice || u.notice.canRequest;

const isUp = (u: User, now: string) => u.role === 'owner' && !!u.notice && u.notice.until <= now;

/** Whether anyone's notice has run out. */
export const noticesUp = (d: DB, now = today()): boolean => d.users.some((u) => isUp(u, now));

/** Takes out everyone whose notice has run out (the demo's version of the server's hh_end_notices). */
export function endNotices(d: DB, now = today()) {
  for (const u of d.users.filter((x) => isUp(x, now))) removeFromYard(d, u.id, 'removed');
}
