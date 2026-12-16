import type { BarnGroup, DB, User } from './types';
import { barnsOf, horseBarn, uid } from './util';

/**
 * Barn group chats. The yard owner and staff can post in any barn's group; a horse owner is in the group of each barn
 * one of their horses lives in, and can read and reply there.
 */

/** The horse owners with a horse in this barn. */
export function barnOwners(db: DB, barn: string): User[] {
  const ids = new Set(db.horses.filter((h) => horseBarn(db, h) === barn).map((h) => h.ownerId));
  return db.users.filter((u) => u.role === 'owner' && ids.has(u.id));
}

/** The yard owner and staff: they are in every barn's group. */
export function yardTeam(db: DB): User[] {
  return db.users.filter((u) => u.role === 'yard' || u.role === 'staff');
}

/** Everyone in a barn's group: the yard team first, then the barn's horse owners. */
export function groupMembers(db: DB, barn: string): { team: User[]; owners: User[] } {
  return { team: yardTeam(db), owners: barnOwners(db, barn) };
}

/** The barns whose group this person is in. */
export function groupsFor(db: DB, me: User): string[] {
  if (me.role === 'yard' || me.role === 'staff') return barnsOf(db);
  const mine = new Set(db.horses.filter((h) => h.ownerId === me.id).map((h) => horseBarn(db, h)));
  return barnsOf(db).filter((b) => mine.has(b));
}

export function inGroup(db: DB, me: User, barn: string): boolean {
  return groupsFor(db, me).includes(barn);
}

export function groupOf(db: DB, barn: string): BarnGroup | undefined {
  return db.barnGroups?.find((g) => g.barn === barn);
}

/** Messages in the group that this person hasn't read yet (not counting their own). */
export function groupUnread(db: DB, barn: string, meId: string): number {
  const g = groupOf(db, barn);
  if (!g) return 0;
  const since = g.lastRead[meId] ?? '';
  return g.messages.filter((m) => m.at > since && m.fromId !== meId).length;
}

/** Unread across every group this person is in. */
export function allGroupsUnread(db: DB, me: User): number {
  return groupsFor(db, me).reduce((n, b) => n + groupUnread(db, b, me.id), 0);
}

export function markGroupRead(d: DB, barn: string, meId: string) {
  const g = d.barnGroups?.find((x) => x.barn === barn);
  if (g) g.lastRead = { ...g.lastRead, [meId]: new Date().toISOString() };
}

/** Posts in a barn's group, and tells everyone else in it. */
export function postToGroup(d: DB, barn: string, fromId: string, body: string) {
  const now = new Date().toISOString();
  d.barnGroups ??= [];
  let g = d.barnGroups.find((x) => x.barn === barn);
  if (!g) {
    g = { barn, messages: [], lastRead: {} };
    d.barnGroups.push(g);
  }
  g.messages.push({ id: uid('m'), fromId, body, at: now });
  g.lastRead = { ...g.lastRead, [fromId]: now };
  const from = d.users.find((u) => u.id === fromId);
  for (const u of [...yardTeam(d), ...barnOwners(d, barn)]) {
    if (u.id === fromId) continue;
    d.notifications.push({
      id: uid('n'),
      userId: u.id,
      kind: 'message',
      key: `grp:${barn}:${now}:${u.id}`,
      title: `${barn} group`,
      body: `${from?.name.split(' ')[0] ?? 'Someone'}: ${body.length > 90 ? `${body.slice(0, 88)}…` : body}`,
      href: `/group/${encodeURIComponent(barn)}`,
      at: now,
      read: false,
      delivered: false,
    });
  }
}
