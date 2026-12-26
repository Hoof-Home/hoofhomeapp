import { notifyLessonsAdded } from './notify';
import { tell } from './requests';
import type { DB, Lesson, LessonStyle } from './types';
import { addDays, formatDate, lessonLabel, lessonSlots, today, uid } from './util';

const minutesIn = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Still ahead: a later day, or later today. */
export function stillToCome(l: { date: string; time: string }): boolean {
  if (l.date !== today()) return l.date > today();
  const now = new Date();
  return minutesIn(l.time) > now.getHours() * 60 + now.getMinutes();
}

export const byTime = (a: Lesson, b: Lesson) => (a.date + a.time).localeCompare(b.date + b.time);
/** "Sat 26 Dec, 09:00–09:30". */
export const lessonWhen = (l: Lesson) => `${formatDate(l.date)}, ${lessonLabel(l.time, l.minutes)}`;
/** What a lesson's offered for: "Flat", "Jumping" or "Flat or jumping". */
export const lessonStyles = (l: Lesson) => (l.styles?.length === 1 ? l.styles[0] : 'Flat or jumping');

/** A lesson already on that day that one at this time would run into. */
export function lessonClash(db: DB, date: string, time: string, minutes: number): Lesson | undefined {
  const start = minutesIn(time);
  return db.lessons.find(
    (l) => l.date === date && start < minutesIn(l.time) + (l.minutes ?? 30) && minutesIn(l.time) < start + minutes,
  );
}

/** What the lesson arena is taken by at that time, if anything. */
export const arenaTaken = (db: DB, date: string, time: string) =>
  db.bookings.find((b) => b.arena === db.yard.lessonArena && b.date === date && b.hour === Number(time.slice(0, 2)));

/** The times on a day that a lesson of this length could still be offered. */
export const freeTimes = (db: DB, date: string, minutes: number): string[] =>
  lessonSlots(db.yard.arenaOpenHour, db.yard.arenaCloseHour, minutes).filter(
    (time) => stillToCome({ date, time }) && !lessonClash(db, date, time, minutes),
  );

/**
 * Puts lessons up for booking at these times, on this day and the same day of the weeks after it. Skips any that would
 * run into one that's already there. Horse owners are told once.
 */
export function offerLessons(
  d: DB,
  v: { date: string; times: string[]; minutes: number; styles: LessonStyle[]; weeks?: number },
): number {
  const days = new Set<string>();
  let n = 0;
  for (let w = 0; w < (v.weeks ?? 1); w++) {
    const date = addDays(v.date, 7 * w);
    for (const time of v.times) {
      if (lessonClash(d, date, time, v.minutes)) continue;
      d.lessons.push({ id: uid('ls'), date, time, minutes: v.minutes, styles: [...v.styles] });
      days.add(date);
      n++;
    }
  }
  notifyLessonsAdded(d, [...days]);
  return n;
}

/** Copies a day's lesson times to the same day of the next few weeks. */
export function repeatLessons(d: DB, date: string, weeks: number) {
  const pattern = d.lessons.filter((l) => l.date === date);
  const days = new Set<string>();
  for (let w = 1; w <= weeks; w++) {
    const on = addDays(date, 7 * w);
    for (const p of pattern) {
      if (lessonClash(d, on, p.time, p.minutes ?? 30)) continue;
      d.lessons.push({ id: uid('ls'), date: on, time: p.time, minutes: p.minutes, styles: p.styles });
      days.add(on);
    }
  }
  notifyLessonsAdded(d, [...days]);
}

/** Posts a note into an owner's conversation with the yard. */
function post(d: DB, ownerId: string, fromId: string, body: string) {
  const now = new Date().toISOString();
  let t = d.threads.find((x) => x.ownerId === ownerId);
  if (!t) {
    t = { id: uid('th'), ownerId, messages: [], lastReadByOwner: '', lastReadByYard: '' };
    d.threads.push(t);
  }
  t.messages.push({ id: uid('m'), fromId, body, at: now });
  if (fromId === ownerId) t.lastReadByOwner = now;
  else t.lastReadByYard = now;
}

/** Books a lesson for a horse owner, either by them or by the yard for them. The other side gets a message. */
export function bookLesson(
  d: DB,
  id: string,
  v: { ownerId: string; horseId?: string; style: LessonStyle; notes?: string },
  byId: string,
) {
  const l = d.lessons.find((x) => x.id === id);
  if (!l || l.booking) return; // someone else got there first
  const notes = v.notes?.trim() || undefined;
  l.booking = { ...v, notes, bookedAt: new Date().toISOString(), invoiced: false };
  const horse = d.horses.find((h) => h.id === v.horseId)?.name;
  const what = `${v.style.toLowerCase()} lesson${horse ? ` with ${horse}` : ''}`;
  if (byId === v.ownerId) post(d, v.ownerId, byId, `I’ve booked a ${what}: ${lessonWhen(l)}.${notes ? ` ${notes}` : ''}`);
  else {
    post(d, v.ownerId, byId, `You’re booked in for a ${what}: ${lessonWhen(l)}.${notes ? ` ${notes}` : ''}`);
    tell(d, v.ownerId, `lesson-in:${id}`, 'You’re booked in for a lesson', `${lessonWhen(l)}, ${what}.`, '/lessons', 'lessons');
  }
}

/** Frees a booked lesson for someone else. If the yard cancels, the owner is told straight away, not just by message. */
export function cancelLesson(d: DB, id: string, byId: string) {
  const l = d.lessons.find((x) => x.id === id);
  if (!l?.booking) return;
  const { ownerId } = l.booking;
  l.booking = undefined;
  if (byId === ownerId) post(d, ownerId, byId, `I’ve cancelled my lesson on ${lessonWhen(l)}.`);
  else {
    post(d, ownerId, byId, `Sorry, your lesson on ${lessonWhen(l)} has been cancelled. Please pick another time.`);
    tell(
      d,
      ownerId,
      `lesson-off:${id}:${Date.now()}`,
      'Your lesson has been cancelled',
      `${d.yard.name} has had to cancel ${lessonWhen(l)}. Tap to pick another time.`,
      '/lessons',
      'lessons',
    );
  }
}
