import type { DB } from './types';
import { fixedId, uid } from './util';

/**
 * Posts into a horse owner's own chat with the yard, starting the chat if they've never used it. `broadcast` marks one
 * sent to several people at once.
 */
export function postTo(d: DB, ownerId: string, fromId: string, body: string, broadcast?: boolean) {
  // Someone who has left the yard has no chat here any more.
  if (!d.users.some((u) => u.id === ownerId)) return;
  const now = new Date().toISOString();
  let t = d.threads.find((x) => x.ownerId === ownerId);
  if (!t) {
    // If both sides start it at the same moment, it's still the same chat.
    t = { id: fixedId('th', ownerId), ownerId, messages: [], lastReadByOwner: '', lastReadByYard: '' };
    d.threads.push(t);
  }
  t.messages.push({ id: uid('m'), fromId, body, at: now, ...(broadcast ? { broadcast } : {}) });
  if (fromId === ownerId) t.lastReadByOwner = now;
  else t.lastReadByYard = now;
}

/** The same message to every horse owner, each in their own chat. */
export function postToAll(d: DB, fromId: string, body: string) {
  for (const u of d.users) if (u.role === 'owner') postTo(d, u.id, fromId, body, true);
}
