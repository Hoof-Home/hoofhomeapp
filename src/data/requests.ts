import { on } from './features';
import { notifyRequestOutcome } from './notify';
import type { DB } from './types';
import { addDays, careLabel, formatDate, horseWhere, invoiceOutstanding, money, today, uid } from './util';

/** Tick or untick an owner request (care or extra service). Ticking a care request tells the owner it's done. */
export function setRequestDone(d: DB, id: string, done: boolean, by: string) {
  const care = d.careRequests.find((r) => r.id === id);
  if (care) {
    if (done) {
      care.status = 'Done';
      care.handledBy = by;
      care.handledAt = new Date().toISOString();
      notifyRequestOutcome(d, care);
    } else {
      care.status = 'Sent';
      care.handledBy = undefined;
      care.handledAt = undefined;
    }
    return;
  }
  const service = d.serviceRequests.find((r) => r.id === id);
  if (service) service.status = done ? 'Done' : 'Confirmed';
}

/** Save the yard's private note on a request. */
export function setYardNote(d: DB, id: string, note: string) {
  const r = d.careRequests.find((x) => x.id === id) ?? d.serviceRequests.find((x) => x.id === id);
  if (r) r.yardNote = note.trim() || undefined;
}

export type RequestItem = {
  where?: string;
  id: string;
  horse: string;
  owner: string;
  what: string;
  done: boolean;
  notDone: boolean;
  status: string;
  note?: string;
  ownerNotes?: string;
};

/** Every owner request for one day, care requests and extra services. */
export function requestsOn(db: DB, date: string): RequestItem[] {
  const horse = (id: string) => db.horses.find((h) => h.id === id)?.name ?? 'Horse';
  const owner = (id: string) => db.users.find((u) => u.id === id)?.name ?? 'Owner';
  const care: RequestItem[] = (on(db, 'requests') ? db.careRequests : [])
    .filter((r) => r.date === date)
    .map((r) => ({
      id: r.id,
      horse: horse(r.horseId),
      where: horseWhere(db, r.horseId),
      owner: owner(r.ownerId),
      what: careLabel(r),
      done: r.status === 'Done',
      notDone: r.status === 'Not done',
      status: r.status === 'Sent' ? 'To do' : r.status,
      note: r.yardNote,
    }));
  const services: RequestItem[] = (on(db, 'services') ? db.serviceRequests : [])
    .filter((r) => r.date === date)
    .map((r) => ({
      id: r.id,
      horse: horse(r.horseId),
      where: horseWhere(db, r.horseId),
      owner: owner(r.ownerId),
      what: db.services.find((s) => s.id === r.serviceId)?.name ?? 'Extra service',
      done: r.status === 'Done',
      notDone: false,
      status: r.status === 'Done' ? 'Done' : 'To do',
      note: r.yardNote,
      ownerNotes: r.notes,
    }));
  return [...care, ...services].sort((a, b) => (a.horse < b.horse ? -1 : 1));
}

/** Tells an owner something about one of their requests or invoices, in their inbox and as a push. */
function tell(d: DB, userId: string, key: string, title: string, body: string, href?: string) {
  d.notifications.push({
    id: uid('n'),
    userId,
    kind: 'request',
    key,
    title,
    body,
    href,
    at: new Date().toISOString(),
    read: false,
    delivered: false,
  });
}

/** A requested extra service: done (ready to invoice), or not done (the owner is told and it's never billed). */
export function answerService(d: DB, id: string, done: boolean) {
  const r = d.serviceRequests.find((x) => x.id === id);
  if (!r) return;
  r.status = done ? 'Done' : 'Not done';
  if (!done) {
    const s = d.services.find((x) => x.id === r.serviceId)?.name ?? 'Your request';
    const h = d.horses.find((x) => x.id === r.horseId)?.name ?? 'your horse';
    tell(
      d,
      r.ownerId,
      `svc-not:${r.id}`,
      `${h}: ${s.toLowerCase()} wasn't done`,
      `${d.yard.name} couldn't do this on ${formatDate(r.date)}, so you won't be charged. Message the yard to rebook.`,
      `/request?id=${r.id}`,
    );
  }
}

/** An owner says they've paid: the yard confirms it arrived (recorded as a payment) or says it hasn't yet (the owner is told). */
export function answerPaymentClaim(d: DB, invoiceId: string, received: boolean) {
  const inv = d.invoices.find((x) => x.id === invoiceId);
  if (!inv?.paidClaim) return;
  const left = invoiceOutstanding(d, inv);
  if (received) {
    if (left > 0.005)
      d.payments.push({
        id: uid('pay'),
        ownerId: inv.ownerId,
        amount: Math.round(left * 100) / 100,
        date: today(),
        method: inv.paidClaim.method,
        invoiceId: inv.id,
      });
  } else {
    tell(
      d,
      inv.ownerId,
      `claim-not:${inv.id}:${inv.paidClaim.at}`,
      `Payment for ${inv.number} not received yet`,
      `${d.yard.name} hasn't received the ${money(left)} yet. It can take a day or two to arrive; if it's been longer, please check the details and message the yard.`,
      `/invoice/${inv.id}`,
    );
  }
  inv.paidClaim = undefined;
}

/** An overdue booster: given today (recorded, with the next one due on the same cycle), or not done (off the list for a week). */
export function answerBooster(d: DB, horseId: string, vaccinationId: string, done: boolean) {
  const h = d.horses.find((x) => x.id === horseId);
  const v = h?.vaccinations.find((x) => x.id === vaccinationId);
  if (!h || !v) return;
  const t = today();
  if (done) {
    const cycle = v.nextDue ? Math.max(30, Math.round((Date.parse(v.nextDue) - Date.parse(v.date)) / 86400000)) : 365;
    v.nextDue = undefined;
    v.snoozedUntil = undefined;
    h.vaccinations.push({ id: uid('v'), type: v.type, date: t, nextDue: addDays(t, cycle), vet: v.vet });
  } else {
    v.snoozedUntil = addDays(t, 7);
  }
}
