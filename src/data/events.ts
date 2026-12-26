import { on } from './features';
import { postToAll } from './messages';
import type { DB, YardEvent } from './types';
import { eventTime, formatDate, today, uid } from './util';

/** "Thu 31 Dec, 10:00" */
const when = (e: YardEvent) => [formatDate(e.date), eventTime(e)].filter(Boolean).join(', ');

/** "in the indoor school", or "at Willowbrook Farm" */
const where = (e: YardEvent) => (e.arena ? `in the ${e.arena.toLowerCase()}` : e.location ? `at ${e.location.trim()}` : '');

/** What the noticeboard says about an event. */
function notice(e: YardEvent) {
  const time = eventTime(e);
  return {
    title: e.title,
    body: `${e.kind} on ${formatDate(e.date, { year: true })}${time ? `, ${time}` : ''}${e.arena ? ` in the ${e.arena.toLowerCase()}` : ''}. ${e.description ?? ''}`.trim(),
  };
}

/** The notice that went up for an event, if it's still there and nobody has reworded it. */
export function noticeFor(d: DB, e: YardEvent) {
  const was = notice(e);
  return d.updates.find((u) => u.title === was.title && u.body === was.body);
}

/** Whether a change to an event is one people need to know about: the day, the time or the place. */
export const eventMoved = (was: YardEvent, e: YardEvent) => when(was) !== when(e) || where(was) !== where(e);

/**
 * Puts an event in the diary, or changes the one that's there. With `tellFrom`, everyone hears about it from that
 * person: a new event on the noticeboard and as a message, a change as a message. Any notice already up is put right
 * either way.
 */
export function saveEvent(d: DB, e: YardEvent, tellFrom?: string) {
  const i = d.events.findIndex((x) => x.id === e.id);
  const was = d.events[i];
  const up = was && noticeFor(d, was);
  if (up) Object.assign(up, notice(e));
  if (was) d.events[i] = e;
  else d.events.push(e);
  if (!tellFrom) return;
  if (!was && on(d, 'noticeboard')) d.updates.push({ id: uid('up'), ...notice(e), date: today(), pinned: false });
  if (on(d, 'messages'))
    postToAll(
      d,
      tellFrom,
      was
        ? `Changed in the yard diary: ${e.title} is now ${[when(e), where(was) !== where(e) && where(e)].filter(Boolean).join(', ')}.`
        : `New in the yard diary: ${e.title}, ${when(e)}`,
    );
}

/** Takes an event out of the diary, with its notice. With `tellFrom`, everyone's told it's off. */
export function deleteEvent(d: DB, id: string, tellFrom?: string) {
  const e = d.events.find((x) => x.id === id);
  if (!e) return;
  const up = noticeFor(d, e);
  if (up) d.updates = d.updates.filter((u) => u.id !== up.id);
  d.events = d.events.filter((x) => x.id !== id);
  if (tellFrom && on(d, 'messages')) postToAll(d, tellFrom, `${e.title} on ${when(e)} isn’t going ahead.`);
}
