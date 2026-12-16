import type { AppNotification, CareRequest, DB, Horse, Invoice, ServiceRequest, Vaccination, YardVisit } from './types';
import { addDays, careLabel, formatDate, parseDate, today, uid, withQty } from './util';

/**
 * Notification rules. Each one writes into db.notifications for the person it is for; the
 * NotificationHost then pushes it to their phone (or shows a banner on the web).
 *
 * In this demo everything lives on one device. With a backend, the same rules would run on the
 * server and send through Expo push notifications to each owner's phone.
 */

type New = Omit<AppNotification, 'id' | 'at' | 'read' | 'delivered'>;

function add(d: DB, n: New): boolean {
  if (d.notifications.some((x) => x.key === n.key)) return false;
  d.notifications.push({ ...n, id: uid('n'), at: new Date().toISOString(), read: false, delivered: false });
  return true;
}

/* ---------- New lesson times ---------- */

function lessonBody(dates: string[]): string {
  const sorted = [...new Set(dates)].sort();
  const names = sorted.map((x) => formatDate(x));
  const list = names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more days`;
  return `New lesson times are open on ${list}. Tap to book.`;
}

/**
 * The yard opened lesson times on these days: tell every horse owner. While a lesson alert is still
 * waiting to be sent, new days are added to it, so tapping in a week of times sends one notification.
 */
export function notifyLessonsAdded(d: DB, dates: string[]) {
  if (!dates.length) return;
  for (const owner of d.users.filter((u) => u.role === 'owner')) {
    const waiting = d.notifications.find((n) => n.userId === owner.id && n.kind === 'lessons' && !n.delivered);
    if (waiting) {
      waiting.dates = [...new Set([...(waiting.dates ?? []), ...dates])];
      waiting.body = lessonBody(waiting.dates);
      waiting.at = new Date().toISOString();
      continue;
    }
    add(d, {
      userId: owner.id,
      kind: 'lessons',
      key: `lessons:${uid('k')}`,
      title: 'New lessons to book',
      body: lessonBody(dates),
      href: `/lessons?date=${[...dates].sort()[0]}`,
      dates: [...dates],
    });
  }
}

/* ---------- Vaccinations ---------- */

/** Reminders before the due date, in days: 30 days, 14 days, 48 hours and 24 hours. */
export const VACCINE_STAGES = [30, 14, 2, 1];

export function daysUntil(iso: string, from = today()): number {
  return Math.round((parseDate(iso).getTime() - parseDate(from).getTime()) / 86_400_000);
}

export type VaccineState = { horse: Horse; v: Vaccination; days: number };

/** Boosters that are overdue, most overdue first. Used for the yard's "Needs attention" list. */
export function overdueVaccinations(db: DB, on = today()): VaccineState[] {
  return db.horses
    .flatMap((horse) =>
      horse.vaccinations.filter((v) => v.nextDue && v.nextDue < on).map((v) => ({ horse, v, days: daysUntil(v.nextDue!, on) })),
    )
    .sort((a, b) => a.days - b.days);
}

function vaccineText(horse: Horse, v: Vaccination, days: number): { title: string; body: string } {
  const what = `${horse.name}'s ${v.type.toLowerCase()} booster`;
  if (days < 0) {
    const n = -days;
    return {
      title: `${horse.name}: vaccination overdue`,
      body: `${what} is ${n} day${n === 1 ? '' : 's'} overdue (due ${formatDate(v.nextDue!)}). Please book the vet.`,
    };
  }
  const when = days === 1 ? 'tomorrow' : days === 2 ? 'in 48 hours' : `in ${days} days`;
  return {
    title: `${horse.name}: vaccination due ${when}`,
    body: `${what} is due ${when}, on ${formatDate(v.nextDue!, { year: true })}.`,
  };
}

/**
 * Works out which vaccination reminders are due today and adds any not yet sent: 30 days, 14 days,
 * 48 hours and 24 hours before, then one every day while overdue. If the app wasn't opened on the
 * day a reminder fell, the latest one that has passed is sent instead, so nobody gets a pile at once.
 * Returns true if anything was added.
 */
export function vaccineReminders(d: DB, on = today()): boolean {
  let added = false;
  for (const horse of d.horses) {
    for (const v of horse.vaccinations) {
      if (!v.nextDue) continue;
      const days = daysUntil(v.nextDue, on);
      let stage: string | undefined;
      if (days < 0) stage = `overdue:${on}`;
      else if (days > 0 && days <= VACCINE_STAGES[0]) stage = `before:${Math.min(...VACCINE_STAGES.filter((s) => s >= days))}`;
      if (!stage) continue;
      // The text uses the real number of days, so a catch-up reminder still reads correctly.
      const { title, body } = vaccineText(horse, v, days);
      added =
        add(d, {
          userId: horse.ownerId,
          kind: 'vaccination',
          key: `vac:${horse.id}:${v.id}:${v.nextDue}:${stage}`,
          title,
          body,
          href: `/horse/${horse.id}`,
        }) || added;
    }
  }
  return added;
}

/** Whether vaccineReminders would add anything: lets callers skip a needless save. */
export function hasVaccineRemindersDue(db: DB, on = today()): boolean {
  const copy = { ...db, notifications: [...db.notifications] };
  return vaccineReminders(copy, on);
}

/** Future reminders for a person's horses, for scheduling on their phone. Sent at 9am. */
export function upcomingVaccineReminders(db: DB, userId: string, from = today(), overdueDays = 14) {
  const out: { at: Date; title: string; body: string; href: string }[] = [];
  const at9 = (iso: string) => {
    const x = parseDate(iso);
    x.setHours(9, 0, 0, 0);
    return x;
  };
  for (const horse of db.horses.filter((h) => h.ownerId === userId)) {
    for (const v of horse.vaccinations) {
      if (!v.nextDue) continue;
      const days = [
        ...VACCINE_STAGES.map((s) => addDays(v.nextDue!, -s)),
        ...Array.from({ length: overdueDays }, (_, i) => addDays(v.nextDue!, i + 1)),
      ];
      for (const day of days) {
        if (day <= from) continue;
        const { title, body } = vaccineText(horse, v, daysUntil(v.nextDue, day));
        out.push({ at: at9(day), title, body, href: `/horse/${horse.id}` });
      }
    }
  }
  return out;
}

/* ---------- Owner requests (keep in, haynets, short notes) ---------- */

/** A horse owner asked the yard for something: tell the yard owner and the staff. */
export function notifyNewRequest(d: DB, r: CareRequest) {
  const horse = d.horses.find((h) => h.id === r.horseId);
  const owner = d.users.find((u) => u.id === r.ownerId);
  for (const u of d.users.filter((x) => x.role === 'yard' || x.role === 'staff')) {
    add(d, {
      userId: u.id,
      kind: 'request',
      key: `req:new:${r.id}:${u.id}`,
      title: `${horse?.name ?? 'Horse'}: request from ${owner?.name.split(' ')[0] ?? 'an owner'}`,
      body: `${formatDate(r.date)}: ${careLabel(r)}`,
      href: `/request?id=${r.id}`,
    });
  }
}

/** A horse owner asked for one or more extra services: tell the yard owner and the staff, once. Tapping it opens the request (or the day's requests). */
export function notifyNewService(d: DB, rs: ServiceRequest[]) {
  const r = rs[0];
  if (!r) return;
  const horse = d.horses.find((h) => h.id === r.horseId);
  const owner = d.users.find((u) => u.id === r.ownerId);
  const what = rs.map((x) => withQty(d.services.find((s) => s.id === x.serviceId)?.name ?? 'Extra service', x.quantity));
  for (const u of d.users.filter((x) => x.role === 'yard' || x.role === 'staff')) {
    add(d, {
      userId: u.id,
      kind: 'request',
      key: `svc:new:${r.id}:${u.id}`,
      title: `${horse?.name ?? 'Horse'}: ${rs.length > 1 ? `${rs.length} requests` : 'request'} from ${owner?.name.split(' ')[0] ?? 'an owner'}`,
      body: `${formatDate(r.date)}: ${what.join(', ')}`,
      href: rs.length > 1 ? `/requests?date=${r.date}` : `/request?id=${r.id}`,
    });
  }
}

/** An owner paid an invoice, or says they have: tell the yard owner. */
export function notifyPayment(d: DB, inv: Invoice, how: 'card' | 'claim', amount: number, method: string) {
  const owner = d.users.find((u) => u.id === inv.ownerId)?.name ?? 'An owner';
  for (const u of d.users.filter((x) => x.role === 'yard')) {
    add(d, {
      userId: u.id,
      kind: 'payment',
      key: `pay:${how}:${inv.id}:${d.payments.length}:${u.id}`,
      title: how === 'card' ? `${owner} paid ${inv.number}` : `${owner} says they've paid ${inv.number}`,
      body:
        how === 'card'
          ? `£${amount.toFixed(2)} by card. It's been recorded against their account.`
          : `£${amount.toFixed(2)} by ${method.toLowerCase()}. Check it's arrived, then record the payment.`,
      href: `/invoice/${inv.id}`,
    });
  }
}

/** Someone at the yard marked a request done or not done: tell the horse owner. */
export function notifyRequestOutcome(d: DB, r: CareRequest) {
  const horse = d.horses.find((h) => h.id === r.horseId);
  const by = d.users.find((u) => u.id === r.handledBy)?.name.split(' ')[0] ?? 'The yard';
  const done = r.status === 'Done';
  add(d, {
    userId: r.ownerId,
    kind: 'request',
    key: `req:${r.status}:${r.id}:${r.handledAt}`,
    title: done ? `${horse?.name ?? 'Your horse'}: request done` : `${horse?.name ?? 'Your horse'}: request not done`,
    body: done
      ? `${by} has done this for ${formatDate(r.date)}: ${careLabel(r)}.`
      : `${by} couldn't do this for ${formatDate(r.date)}: ${careLabel(r)}. Message the yard if you need to sort something else.`,
    href: '/owner',
  });
}

/* ---------- Yard visits ---------- */

/** The yard has booked a vet, farrier or other visit: tell every horse owner so they can add their horse. */
export function notifyYardVisit(d: DB, yv: YardVisit) {
  const when = `${formatDate(yv.date)}${yv.time ? ` at ${yv.time}` : ''}`;
  for (const owner of d.users.filter((u) => u.role === 'owner'))
    add(d, {
      userId: owner.id,
      kind: 'farrier',
      key: `yv:${yv.id}:${owner.id}`,
      title: `${yv.kind} coming ${when}`,
      body: `${yv.practitioner && yv.practitioner !== yv.kind ? `${yv.practitioner} is` : 'They are'} at the yard on ${when}. Add your horse if it needs seeing.`,
      href: `/yard-visit?id=${yv.id}`,
    });
}

/** A horse owner changed or withdrew a request: tell the yard owner and the staff. */
export function notifyRequestChanged(d: DB, r: CareRequest | ServiceRequest, how: 'changed' | 'withdrawn') {
  const horse = d.horses.find((h) => h.id === r.horseId);
  const owner = d.users.find((u) => u.id === r.ownerId);
  const what =
    'serviceId' in r
      ? withQty(d.services.find((x) => x.id === r.serviceId)?.name ?? 'Extra service', r.quantity)
      : careLabel(r);
  const tag = uid('k');
  for (const u of d.users.filter((x) => x.role === 'yard' || x.role === 'staff'))
    add(d, {
      userId: u.id,
      kind: 'request',
      key: `req:${how}:${r.id}:${tag}:${u.id}`,
      title: `${horse?.name ?? 'Horse'}: ${owner?.name.split(' ')[0] ?? 'an owner'} ${how === 'changed' ? 'changed' : 'withdrew'} a request`,
      body: how === 'changed' ? `Now ${formatDate(r.date)}: ${what}` : `No longer needed: ${formatDate(r.date)}, ${what}`,
      href: how === 'changed' ? `/request?id=${r.id}` : undefined,
    });
}
