import type { DB } from './types';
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
