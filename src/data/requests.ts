import { on } from './features';
import { notifyExtrasLogged, notifyRequestOutcome } from './notify';
import type { AppNotification, DB, Invoice, ServiceRequest } from './types';
import { addDays, careLabel, formatDate, horseWhere, invoiceOutstanding, money, today, uid, withQty } from './util';

/** Takes back what an owner was told, when the thing it was about is undone. */
function untell(d: DB, key: string) {
  d.notifications = d.notifications.filter((n) => !n.key.startsWith(key));
}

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
      // Unticked: back to accepted, still to do.
      untell(d, `req:Done:${id}:`);
      care.status = 'Accepted';
      care.acceptedBy ??= by;
      care.handledBy = undefined;
      care.handledAt = undefined;
    }
    return;
  }
  const service = d.serviceRequests.find((r) => r.id === id);
  if (service) service.status = done ? 'Done' : 'Confirmed';
}

/** The yard couldn't do an owner request (care or extra service): the owner is told, and a service is never billed. */
export function setRequestNotDone(d: DB, id: string, by: string) {
  const care = d.careRequests.find((r) => r.id === id);
  if (!care) return answerService(d, id, false);
  care.status = 'Not done';
  care.handledBy = by;
  care.handledAt = new Date().toISOString();
  notifyRequestOutcome(d, care);
}

/** Owner requests stay pending until the yard owner or staff accept them. Pending, in the owner's words. */
export function requestStatusForOwner(status: string): string {
  return status === 'Sent' || status === 'Requested' ? 'Pending' : status === 'Confirmed' ? 'Accepted' : status;
}

/** The yard owner or staff accept an owner request (care or extra service): the owner sees it's accepted. */
export function acceptRequest(d: DB, id: string, by: string) {
  const care = d.careRequests.find((r) => r.id === id);
  const service = d.serviceRequests.find((r) => r.id === id);
  if (care && care.status === 'Sent') {
    care.status = 'Accepted';
    care.acceptedBy = by;
  } else if (service && service.status === 'Requested') {
    service.status = 'Confirmed';
  } else return;
  const r = (care ?? service)!;
  const horse = d.horses.find((h) => h.id === r.horseId)?.name ?? 'Your horse';
  const what = care ? careLabel(care) : (d.services.find((s) => s.id === service!.serviceId)?.name ?? 'Extra service');
  const who = d.users.find((u) => u.id === by)?.name.split(' ')[0] ?? 'The yard';
  tell(
    d,
    r.ownerId,
    `req-ok:${id}`,
    `${horse}: request accepted`,
    `${who} has accepted your request for ${formatDate(r.date)}: ${what}.`,
    `/request?id=${id}`,
  );
}

/** Undo an accept made by mistake: the request goes back to new (pending for the owner). */
export function unacceptRequest(d: DB, id: string) {
  untell(d, `req-ok:${id}`);
  const care = d.careRequests.find((r) => r.id === id);
  if (care && care.status === 'Accepted') {
    care.status = 'Sent';
    care.acceptedBy = undefined;
    return;
  }
  const service = d.serviceRequests.find((r) => r.id === id);
  if (service && service.status === 'Confirmed') service.status = 'Requested';
}

/** Whether a done request can be undone: an extra service already on an invoice can't. */
export function canUndoDone(d: DB, id: string) {
  const care = d.careRequests.find((r) => r.id === id);
  if (care) return care.status === 'Done';
  const service = d.serviceRequests.find((r) => r.id === id);
  return !!service && service.status === 'Done' && !service.invoiced;
}

/** Save the yard's private note on a request. */
export function setYardNote(d: DB, id: string, note: string) {
  const r = d.careRequests.find((x) => x.id === id) ?? d.serviceRequests.find((x) => x.id === id);
  if (r) r.yardNote = note.trim() || undefined;
}

export type RequestItem = {
  where?: string;
  id: string;
  date: string;
  horseId: string;
  horse: string;
  owner: string;
  what: string;
  /** What an extra service costs. */
  price?: number;
  done: boolean;
  notDone: boolean;
  /** Not yet accepted by the yard owner or staff. */
  pending: boolean;
  /** An extra service rather than a care request. */
  service?: boolean;
  /** The first name of who at the yard put it down, if the owner didn't ask for it in the app. */
  loggedBy?: string;
  /** Why it was cancelled. */
  reason?: string;
  status: string;
  note?: string;
  ownerNotes?: string;
  /** An extra service already on an invoice (can't be undone). */
  invoiced?: boolean;
  /** Who ticked it done, and when (care requests). */
  doneBy?: string;
  doneAt?: string;
};

/** Every owner request for one day, care requests and extra services. */
export function requestsOn(db: DB, date: string): RequestItem[] {
  return requestItems(db, (r) => r.date === date).sort((a, b) => (a.horse < b.horse ? -1 : 1));
}

/** Every request still waiting on the yard, whenever it's for. */
export function openRequests(db: DB): RequestItem[] {
  return requestItems(db, (r) => !['Done', 'Not done', 'Cancelled'].includes(r.status));
}

/** Every request marked done, newest day first: the yard's list of what's been done. */
export function doneRequests(db: DB): RequestItem[] {
  return requestItems(db, (r) => r.status === 'Done').sort((a, b) =>
    a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.horse < b.horse ? -1 : 1,
  );
}

/** Requests on these ids, whichever kind they are, in the order asked for. */
export function requestsById(db: DB, ids: string[]): RequestItem[] {
  const items = requestItems(db, (r) => ids.includes(r.id));
  return ids.flatMap((id) => items.find((i) => i.id === id) ?? []);
}

function requestItems(db: DB, keep: (r: { id: string; date: string; status: string }) => boolean): RequestItem[] {
  const horse = (id: string) => db.horses.find((h) => h.id === id)?.name ?? 'Horse';
  const owner = (id: string) => db.users.find((u) => u.id === id)?.name ?? 'Owner';
  const care: RequestItem[] = (on(db, 'requests') ? db.careRequests : []).filter(keep).map((r) => ({
    id: r.id,
    date: r.date,
    horseId: r.horseId,
    horse: horse(r.horseId),
    where: horseWhere(db, r.horseId),
    owner: owner(r.ownerId),
    what: careLabel(r),
    doneBy: r.status === 'Done' && r.handledBy ? db.users.find((u) => u.id === r.handledBy)?.name : undefined,
    doneAt: r.status === 'Done' ? r.handledAt : undefined,
    done: r.status === 'Done',
    notDone: r.status === 'Not done' || r.status === 'Cancelled',
    pending: r.status === 'Sent',
    reason: r.reason,
    status: r.status === 'Sent' ? 'New' : r.status === 'Accepted' ? 'To do' : r.status,
    note: r.yardNote,
  }));
  const services: RequestItem[] = (on(db, 'services') ? db.serviceRequests : []).filter(keep).map((r) => ({
    id: r.id,
    date: r.date,
    invoiced: r.invoiced,
    price: (db.services.find((s) => s.id === r.serviceId)?.price ?? 0) * (r.quantity ?? 1),
    horseId: r.horseId,
    horse: horse(r.horseId),
    where: horseWhere(db, r.horseId),
    owner: owner(r.ownerId),
    what: withQty(db.services.find((s) => s.id === r.serviceId)?.name ?? 'Extra service', r.quantity),
    done: r.status === 'Done',
    notDone: r.status === 'Not done' || r.status === 'Cancelled',
    pending: r.status === 'Requested',
    service: true,
    loggedBy: r.loggedBy && (db.users.find((u) => u.id === r.loggedBy)?.name.split(' ')[0] ?? 'the yard'),
    reason: r.reason,
    status:
      r.status === 'Done' || r.status === 'Not done' || r.status === 'Cancelled'
        ? r.status
        : r.status === 'Requested'
          ? 'New'
          : 'To do',
    note: r.yardNote,
    ownerNotes: r.notes,
  }));
  return [...care, ...services];
}

/** Tells an owner something about one of their requests or invoices, in their inbox and as a push. */
export function tell(
  d: DB,
  userId: string,
  key: string,
  title: string,
  body: string,
  href?: string,
  kind: AppNotification['kind'] = 'request',
) {
  // Someone who has left the yard has no inbox here any more.
  if (!d.users.some((u) => u.id === userId)) return;
  d.notifications.push({
    id: uid('n'),
    userId,
    kind,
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
      `${h}: ${s.toLowerCase()} wasn’t done`,
      `${d.yard.name} couldn’t do this on ${formatDate(r.date)}, so you won’t be charged. Message the yard to rebook.`,
      `/request?id=${r.id}`,
    );
  }
}

/** Extras the yard has already done, or has just been asked for: the same ones for each of these horses, on one day. */
export function extrasFor(
  db: DB,
  horseIds: string[],
  services: { id: string; quantity?: number }[],
  how: Pick<ServiceRequest, 'date' | 'status' | 'notes' | 'loggedBy'>,
): ServiceRequest[] {
  return db.horses
    .filter((h) => horseIds.includes(h.id))
    .flatMap((h) =>
      services.map((s) => ({
        id: uid('sr'),
        ownerId: h.ownerId,
        horseId: h.id,
        serviceId: s.id,
        quantity: s.quantity,
        ...how,
        invoiced: false,
      })),
    );
}

/** The yard puts extras down itself. They're ticked off and billed like any an owner asked for, and each owner is told. */
export function logExtras(d: DB, extras: ServiceRequest[]) {
  d.serviceRequests.push(...extras);
  notifyExtrasLogged(d, extras);
}

/** Undoes that straight away, so there's nothing to tell anyone. */
export function unlogExtras(d: DB, extras: ServiceRequest[]) {
  const ids = extras.map((r) => r.id);
  d.serviceRequests = d.serviceRequests.filter((r) => !ids.includes(r.id));
  for (const id of ids) untell(d, `svc-log:${id}`);
}

/** Takes off an extra the yard put down by mistake. Its owner was told it was going on their invoice, so they're told it isn't. */
export function removeLogged(d: DB, id: string) {
  const r = d.serviceRequests.find((x) => x.id === id);
  if (!r?.loggedBy || r.invoiced) return;
  d.serviceRequests = d.serviceRequests.filter((x) => x.id !== id);
  const horse = d.horses.find((h) => h.id === r.horseId)?.name ?? 'Your horse';
  const what = withQty(d.services.find((s) => s.id === r.serviceId)?.name ?? 'Extra service', r.quantity);
  tell(
    d,
    r.ownerId,
    `svc-off:${id}`,
    `${horse}: extra taken off`,
    `${what} on ${formatDate(r.date)} was added by mistake, so you won’t be charged for it.`,
    '/owner/account',
  );
}

/** The yard says no to an owner request (care or extra service), with a short reason: the owner is told why, and it's never billed. */
export function cancelRequest(d: DB, id: string, reason: string, by: string) {
  const care = d.careRequests.find((x) => x.id === id);
  const service = d.serviceRequests.find((x) => x.id === id);
  const r = care ?? service;
  if (!r || r.status === 'Done') return;
  r.status = 'Cancelled';
  r.reason = reason.trim();
  r.cancelledBy = by;
  const what = care
    ? careLabel(care)
    : withQty(d.services.find((x) => x.id === service!.serviceId)?.name ?? 'Your request', service!.quantity);
  const h = d.horses.find((x) => x.id === r.horseId)?.name ?? 'your horse';
  tell(
    d,
    r.ownerId,
    `req-cancel:${r.id}`,
    `${h}: request cancelled`,
    `${d.yard.name} can’t do this on ${formatDate(r.date)} (${what}): ${r.reason}.${service ? ' You won’t be charged.' : ''}`,
    `/request?id=${r.id}`,
  );
}

/** An owner says they've paid: the yard confirms it arrived (recorded as a payment) or says it hasn't yet (the owner is told). */
export function answerPaymentClaim(d: DB, invoiceId: string, received: boolean) {
  const inv = d.invoices.find((x) => x.id === invoiceId);
  if (!inv?.paidClaim) return;
  const left = invoiceOutstanding(d, inv);
  if (received) {
    if (left > 0.005) {
      const id = uid('pay');
      const amount = Math.round(left * 100) / 100;
      d.payments.push({
        id,
        ownerId: inv.ownerId,
        amount,
        date: today(),
        method: inv.paidClaim.method,
        invoiceId: inv.id,
      });
      thankForPayment(d, inv, id, amount);
    }
  } else {
    tell(
      d,
      inv.ownerId,
      `claim-not:${inv.id}:${inv.paidClaim.at}`,
      `Payment for ${inv.number} not received yet`,
      `${d.yard.name} hasn’t received the ${money(left)} yet. It can take a day or two to arrive; if it’s been longer, please check the details and message the yard.`,
      `/invoice/${inv.id}`,
      'payment',
    );
  }
  inv.paidClaim = undefined;
}

/** The yard has an owner's money: tell them, so they aren't left wondering. */
export function thankForPayment(d: DB, inv: Invoice, paymentId: string, amount: number) {
  const left = invoiceOutstanding(d, inv);
  tell(
    d,
    inv.ownerId,
    `paid:${paymentId}`,
    'Payment received, thank you',
    `${d.yard.name} has your ${money(amount)} for ${inv.number}. ${left > 0.005 ? `There’s ${money(left)} left to pay.` : 'It’s all paid.'}`,
    `/invoice/${inv.id}`,
    'payment',
  );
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
