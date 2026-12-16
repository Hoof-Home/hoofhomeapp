import type { DB } from './types';
import { removeFromYard } from './yards';
import { addDays, formatDate, today, uid } from './util';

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
    ? `All of ${db.yard.name}'s data stays in Hoof & Home for ${CLOSE_DAYS} days only, until ${formatDate(d, { year: true })}. After that it is deleted permanently and can't be got back.`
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
          : `The yard's data will be deleted permanently on ${when}.`,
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
 * Removing one horse owner from a yard. The yard owner gives notice; the owner is told and has NOTICE_DAYS days to
 * download their data. The yard owner chooses whether they can still request services and extras in that time.
 * When the days are up they're taken out of the yard the next time the app opens.
 */
export const NOTICE_DAYS = 7;

function tell(d: DB, userId: string, key: string, title: string, body: string, href?: string) {
  d.notifications.push({
    id: uid('n'),
    userId,
    kind: 'closing',
    key: `${key}:${userId}:${Date.now()}`,
    title,
    body,
    href,
    at: new Date().toISOString(),
    read: false,
    delivered: false,
  });
}

export function noticeDaysLeft(until: string, now = today()): number {
  return Math.max(0, Math.round((Date.parse(until) - Date.parse(now)) / 86400000));
}

/** What the horse owner is told about their notice period. */
export function noticeText(db: DB, until: string): string {
  return `You have ${NOTICE_DAYS} days, until ${formatDate(until, { year: true })}, to download your data as a CSV file. After that you won't see ${db.yard.name} in Hoof & Home any more.`;
}

export function giveNotice(d: DB, userId: string, byId: string, canRequest: boolean) {
  const u = d.users.find((x) => x.id === userId);
  if (!u) return;
  const now = today();
  u.notice = { from: now, until: addDays(now, NOTICE_DAYS), byId, canRequest };
  tell(
    d,
    userId,
    'notice',
    `You've been removed from ${d.yard.name}`,
    `${noticeText(d, u.notice.until)}${canRequest ? '' : ' Service and extra requests are turned off during your notice period.'}`,
    '/owner/account',
  );
}

/** The yard owner turns service and extra requests on or off for an owner who is on notice. */
export function setNoticeRequests(d: DB, userId: string, canRequest: boolean) {
  const u = d.users.find((x) => x.id === userId);
  if (!u?.notice || u.notice.canRequest === canRequest) return;
  u.notice = { ...u.notice, canRequest };
  tell(
    d,
    userId,
    'notice-req',
    canRequest ? 'You can request services again' : 'Service requests are turned off',
    canRequest
      ? `${d.yard.name} has turned service and extra requests back on for your notice period.`
      : `${d.yard.name} has turned off service and extra requests for the rest of your notice period.`,
    '/owner/account',
  );
}

/** The yard owner changed their mind: the owner stays. */
export function cancelNotice(d: DB, userId: string) {
  const u = d.users.find((x) => x.id === userId);
  if (!u?.notice) return;
  delete u.notice;
  tell(
    d,
    userId,
    'notice-off',
    `You're staying at ${d.yard.name}`,
    'Your removal has been cancelled. Everything carries on as before.',
  );
}

/** True if this person may ask for services and extras (always, unless they're on notice with requests turned off). */
export function canRequestServices(u: { notice?: { canRequest: boolean } } | undefined): boolean {
  return !u?.notice || u.notice.canRequest;
}

/** Takes out every owner whose notice period has ended. Returns true if anyone was. */
export function endNotices(d: DB, now = today()): boolean {
  const due = d.users.filter((u) => u.notice && u.notice.until <= now);
  for (const u of due) removeFromYard(d, u.id, 'removed');
  return due.length > 0;
}
