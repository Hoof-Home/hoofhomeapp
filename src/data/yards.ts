import { FOR_GOOD, PRICE_FROM, newPlan } from './plan';
import { DB_VERSION, DEFAULT_PRICE_ITEMS, SEED_ARENAS, seed } from './seed';
import type { Account, DB, User } from './types';
import { setStableCount, today, uid } from './util';

/**
 * Many yards, each with its own data (horses, stables, diary, invoices…), and the people who sign in to them.
 * In this demo they all live on the device; with a server, each yard would be its own set of records and
 * joining by code would be a server call. Nothing here touches storage: store.tsx does that.
 */
export type World = { yards: DB[]; accounts: Account[] };

/** How a code is written and compared: capitals, digits and hyphens, no spaces. */
export function normalizeCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9-]/g, '');
}

/** Why a code can't be used, or undefined when it's fine. `yardId` is the yard it's for (its own code doesn't clash). */
export function codeProblem(world: World, code: string, yardId?: string): string | undefined {
  const c = normalizeCode(code);
  if (c.length < 4) return 'Use at least 4 letters or numbers.';
  if (c.length > 16) return 'Keep it to 16 characters or fewer.';
  if (world.yards.some((y) => (y.yard.id !== yardId && y.yard.code === c) || y.yard.staffCode === c))
    return 'Another yard already uses that code. Try another.';
  return undefined;
}

/** A fresh code from the yard's name, e.g. "Oakfield Livery" → "OAKFIELD-4821", that no other yard uses. */
export function makeCode(world: World, yardName: string, yardId?: string): string {
  const word =
    normalizeCode(yardName.replace(/^(the|a|an)\s+/i, '').split(/\s+/)[0] ?? '')
      .replace(/-/g, '')
      .slice(0, 8) || 'YARD';
  for (;;) {
    const c = `${word}-${Math.floor(1000 + Math.random() * 9000)}`;
    if (!codeProblem(world, c, yardId)) return c;
  }
}

/** The yard a code opens, if any: the yard code joins as a horse owner, the staff invite code as staff. */
export function yardByCode(world: World, code: string): DB | undefined {
  return joinTarget(world, code)?.yard;
}

export function joinTarget(world: World, code: string): { yard: DB; role: 'owner' | 'staff' } | undefined {
  const c = normalizeCode(code);
  if (!c) return undefined;
  const owner = world.yards.find((y) => y.yard.code === c);
  if (owner) return { yard: owner, role: 'owner' };
  const staff = world.yards.find((y) => y.yard.staffCode === c);
  return staff ? { yard: staff, role: 'staff' } : undefined;
}

/** A staff invite code, e.g. "STAFF-482915", that no other yard uses. */
export function makeStaffCode(world: World): string {
  for (;;) {
    const c = `STAFF-${Math.floor(100000 + Math.random() * 900000)}`;
    if (!world.yards.some((y) => y.yard.staffCode === c || y.yard.code === c)) return c;
  }
}

/** A referral code for a yard to share with other yards, e.g. "HH-482915", that no other yard uses. */
export function makeReferralCode(world: World): string {
  for (;;) {
    const c = `HH-${Math.floor(100000 + Math.random() * 900000)}`;
    if (!world.yards.some((y) => y.yard.referralCode === c || y.yard.code === c)) return c;
  }
}

/** The yards a person belongs to, with their role in each. */
export function yardsOf(world: World, accountId: string): { id: string; name: string; role: User['role'] }[] {
  return world.yards.flatMap((y) => {
    const u = y.users.find((x) => x.id === accountId);
    return u ? [{ id: y.yard.id, name: y.yard.name, role: u.role }] : [];
  });
}

/** A new, empty yard with sensible starting settings and one barn of ten stables. */
export function blankYard(world: World, name: string, owner: Account): DB {
  const sample = seed();
  const id = uid('y');
  const d: DB = {
    version: DB_VERSION,
    yard: {
      ...sample.yard,
      id,
      code: makeCode(world, name, id),
      name: name.trim(),
      address: '',
      about: '',
      arenas: SEED_ARENAS,
      instructor: owner.name,
      barns: ['Main Barn'],
      features: undefined,
      payment: {},
      staffCode: makeStaffCode(world),
      referralCode: makeReferralCode(world),
      // A yard made on the server has this put right there, by the day it signed up.
      subscription: today() < PRICE_FROM ? { freeUntil: FOR_GOOD } : undefined,
      plan: newPlan(),
      shareFee: undefined,
      brand: undefined,
      setupDone: false,
    },
    users: [{ ...owner, role: 'yard', tips: { on: true, seen: [] } }],
    horses: [],
    stables: [],
    paddocks: [],
    visits: [],
    bookings: [],
    lessons: [],
    notifications: [],
    careRequests: [],
    events: [],
    updates: [],
    threads: [],
    services: DEFAULT_PRICE_ITEMS.map((s) => ({ ...s })),
    serviceRequests: [],
    invoices: [],
    payments: [],
  };
  setStableCount(d, 'Main Barn', 10);
  return d;
}

/**
 * Puts a person into a yard as a horse owner (or staff, from a staff invite), and lets the yard owner know.
 * New owners go through setting up their horse; both get the how-to tips. Does nothing if they're already there.
 */
export function addOwner(yard: DB, person: Account, role: 'owner' | 'staff' = 'owner'): void {
  if (yard.users.some((u) => u.id === person.id)) return;
  yard.users.push({
    ...person,
    role,
    setupDue: role === 'owner' ? true : undefined,
    tips: { on: true, seen: [] },
  });
  for (const u of yard.users.filter((x) => x.role === 'yard')) {
    yard.notifications.unshift({
      id: uid('n'),
      userId: u.id,
      kind: 'join',
      key: `join:${person.id}`,
      title: `${person.name} joined ${yard.yard.name}${role === 'staff' ? ' as staff' : ''}`,
      body:
        role === 'staff'
          ? 'They joined with your staff invite. They see horse care and requests, but not passports, vaccinations or billing.'
          : 'They signed up with your yard code. They can add their horses now; you set the livery, stable and field.',
      at: new Date().toISOString(),
      href: '/yard-settings?tab=Users',
      read: false,
      delivered: false,
    });
  }
}

/** The people who can sign in, built from the yards' user lists (used when there's no saved list). */
export function accountsFrom(yards: DB[]): Account[] {
  const seen = new Map<string, Account>();
  for (const y of yards)
    for (const u of y.users) if (!seen.has(u.id)) seen.set(u.id, { id: u.id, name: u.name, email: u.email, phone: u.phone });
  return [...seen.values()];
}

/** The sample world: Willowbrook Farm, full of sample data, and a second, newer yard to show owners only see their own. */
export function seedWorld(): World {
  const willowbrook = seed();
  const sam: Account = { id: 'u_sam', name: 'Sam Turner', email: 'sam@oakfield.example', phone: '07700 900400' };
  const base: World = { yards: [willowbrook], accounts: [] };
  const oakfield = blankYard(base, 'Oakfield Livery', sam);
  oakfield.yard.id = 'y_oakfield';
  oakfield.yard.code = 'OAKFIELD';
  oakfield.yard.address = 'Mill Road, Oakfield, Berkshire';
  oakfield.yard.about = 'A quiet DIY and part livery yard with hacking straight off the yard.';
  oakfield.users.push({ id: 'u_ella', role: 'owner', name: 'Ella Price', email: 'ella@example.com', phone: '07700 900401' });
  oakfield.notifications = [];
  // The sample yards are already set up, and their people have seen the tips.
  oakfield.yard.setupDone = undefined;
  oakfield.users[0].tips = undefined;
  willowbrook.yard.staffCode = 'STAFF-204816';
  oakfield.yard.staffCode = 'STAFF-731052';
  willowbrook.yard.referralCode = 'HH-482100';
  oakfield.yard.referralCode = 'HH-731900';
  const yards = [willowbrook, oakfield];
  return { yards, accounts: accountsFrom(yards) };
}

/**
 * Takes a person out of a yard, because they left or the yard owner removed them. Their horses go with them, with
 * those horses' visits and requests; their future lessons are freed up and their messages and notifications go.
 * Invoices and payments stay, as the yard's records, under their name.
 */
export function removeFromYard(d: DB, userId: string, reason: 'left' | 'removed'): void {
  const person = d.users.find((u) => u.id === userId);
  if (!person) return;
  const horses = new Set(d.horses.filter((h) => h.ownerId === userId).map((h) => h.id));
  d.former = { ...d.former, [userId]: person.name };
  d.users = d.users.filter((u) => u.id !== userId);
  d.horses = d.horses.filter((h) => !horses.has(h.id));
  d.visits = d.visits.filter((v) => !horses.has(v.horseId));
  d.careRequests = d.careRequests.filter((r) => r.ownerId !== userId && !horses.has(r.horseId));
  d.serviceRequests = d.serviceRequests.filter((r) => r.ownerId !== userId || r.invoiced);
  d.threads = d.threads.filter((t) => t.ownerId !== userId);
  d.notifications = d.notifications.filter((n) => n.userId !== userId);
  const t = new Date().toISOString().slice(0, 10);
  for (const l of d.lessons) if (l.booking?.ownerId === userId && l.date >= t && !l.booking.invoiced) l.booking = undefined;
  if (reason === 'left') {
    for (const u of d.users.filter((x) => x.role === 'yard')) {
      d.notifications.unshift({
        id: uid('n'),
        userId: u.id,
        kind: 'left',
        key: `left:${userId}:${Date.now()}`,
        title: `${person.name} left ${d.yard.name}`,
        body: horses.size
          ? 'Their horses have been taken off the yard list. Their invoices stay in Billing.'
          : 'Their invoices stay in Billing.',
        at: new Date().toISOString(),
        href: '/yard/billing',
        read: false,
        delivered: false,
      });
    }
  }
}
