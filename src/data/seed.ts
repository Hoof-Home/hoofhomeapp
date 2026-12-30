import type { Booking, DB, Horse, Invoice, InvoiceLine, Lesson, LessonStyle, Payment, Service } from './types';
import { MONTHLY_PRICE, PRICE_FROM, SIZES_FROM, addMonths } from './plan';
import { addDays, formatDate, parseDate, today } from './util';

export const DB_VERSION = 5;

export const STAFF_USER = {
  id: 'u_staff',
  role: 'staff' as const,
  name: 'Tom Reed',
  email: 'tom@willowbrook.example',
  phone: '07700 900150',
};

/** Basic price list items every yard starts with (livery prices live with the livery types). */
export const DEFAULT_PRICE_ITEMS: Service[] = [
  { id: 'sv5', name: 'Full Clip', price: 65, unit: 'each', category: 'Clipping' },
  { id: 'sv_hunter', name: 'Hunter Clip', price: 55, unit: 'each', category: 'Clipping' },
  { id: 'sv_trace', name: 'Trace Clip', price: 40, unit: 'each', category: 'Clipping' },
  { id: 'sv_tidy', name: 'Tidy up & Trim', price: 15, unit: 'each', category: 'Grooming' },
];

/** The checklist every yard starts with for new horse owners. The yard owner can change it in settings. */
export const DEFAULT_CHECKLIST = [
  { id: 'ck_induction', label: 'Yard induction' },
  { id: 'ck_contract', label: 'Livery contract signed' },
  { id: 'ck_rules', label: 'Yard rules read' },
  { id: 'ck_insurance', label: 'Insurance details seen' },
  { id: 'ck_passport', label: 'Passport seen' },
];

export const SEED_ARENAS = ['Indoor arena', 'Outdoor arena', 'Isolation arena'];

/** Arena times the yard has blocked out: the outdoor arena hired out, and indoor maintenance. */
export function seedBookings(t: string): Booking[] {
  const d = (n: number) => addDays(t, n);
  return [
    ...[9, 10, 11, 12].map((hour) => ({
      id: `b_hire_${hour}`,
      arena: 'Outdoor arena',
      date: d(4),
      hour,
      ownerId: 'u_yard',
      note: 'Hired out · Pony Club rally',
    })),
    { id: 'b_harrow', arena: 'Indoor arena', date: d(1), hour: 8, ownerId: 'u_yard', note: 'Maintenance · harrowing' },
  ];
}

function horse(h: Partial<Horse> & Pick<Horse, 'id' | 'ownerId' | 'name'>): Horse {
  return {
    breed: '',
    sex: 'Gelding',
    colour: 'Bay',
    yearOfBirth: 2015,
    heightHands: '16.0',
    livery: 'Full',
    turnout: '',
    underVetCare: false,
    feeding: { am: '', pm: '', hay: '', supplements: '', notes: '' },
    tack: { saddle: '', bridle: '', bit: '', rugs: '', boots: '', notes: '' },
    quirks: '',
    documents: [],
    vaccinations: [],
    training: [],
    ...h,
  };
}

/** Lesson slots for the next three weeks: weekday evenings and Saturday mornings, a few already booked. */
export function seedLessons(t: string): Lesson[] {
  const out: Lesson[] = [];
  for (let i = 0; i < 21; i++) {
    const date = addDays(t, i);
    const dow = parseDate(date).getDay();
    const times =
      dow === 6 ? ['09:00', '09:30', '10:00', '10:30', '11:00'] : dow === 2 || dow === 4 ? ['17:00', '17:30', '18:00'] : [];
    for (const time of times) out.push({ id: `ls_${date}_${time.replace(':', '')}`, date, time });
  }
  const book = (n: number, ownerId: string, horseId: string, style: LessonStyle, notes?: string) => {
    const l = out[n];
    if (l) l.booking = { ownerId, horseId, style, notes, bookedAt: new Date().toISOString(), invoiced: false };
  };
  book(0, 'u_olivia', 'h_bramble', 'Flat', 'Working on canter transitions');
  book(4, 'u_sophie', 'h_duchess', 'Jumping');
  return out;
}

/**
 * Invoices for the five months before the latest ones, all paid, so Billing and Reports look like a yard that's been
 * running a while. The latest three are WB-1052 to WB-1054.
 */
function earlierInvoices(sent: (monthsAgo: number) => string, month: (monthsAgo: number) => string) {
  const line = (id: string, description: string, unitPrice: number, qty = 1): InvoiceLine => ({
    id,
    description,
    qty,
    unitPrice,
  });
  // What each owner had besides livery, by how many months ago.
  const extras: Record<string, Record<number, [string, number, number?]>> = {
    u_olivia: { 2: ['Full Clip — Bramble', 65], 3: ['Hold for farrier or vet — Pip', 10], 4: ['Bag of shavings', 9, 6] },
    u_james: { 1: ['Exercise / lunge — Monty', 18, 4], 3: ['Bale of hay', 8, 5], 5: ['Exercise / lunge — Monty', 18, 2] },
    u_sophie: { 1: ['Lesson — Duchess', 35, 2], 2: ['Lesson — Duchess', 35], 4: ['Lesson — Duchess', 35, 3] },
  };
  const livery: Record<string, [string, number][]> = {
    u_olivia: [
      ['Full livery — Bramble', 520],
      ['Part livery — Pip', 340],
    ],
    u_james: [['Full livery — Monty', 520]],
    u_sophie: [['DIY livery — Duchess', 180]],
  };
  return [5, 4, 3, 2, 1].flatMap((ago, m) =>
    Object.keys(livery).map((ownerId, i): { invoice: Invoice; payment: Payment } => {
      const n = 1037 + m * 3 + i;
      const extra = extras[ownerId][ago];
      const lines = [
        ...livery[ownerId].map(([what, price], k) => line(`l_${n}_${k}`, `${what} (${month(ago)})`, price)),
        ...(extra ? [line(`l_${n}_x`, ...extra)] : []),
      ];
      return {
        invoice: {
          id: `i_${n}`,
          number: `WB-${n}`,
          ownerId,
          issued: sent(ago),
          due: addDays(sent(ago), 14),
          status: 'Sent',
          lines,
        },
        payment: {
          id: `pay_${n}`,
          ownerId,
          amount: lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0),
          date: addDays(sent(ago), 4 + ((n * 7) % 10)),
          method: ownerId === 'u_sophie' ? 'Standing order' : 'Bank transfer',
          invoiceId: `i_${n}`,
        },
      };
    }),
  );
}

/** What's going on at the sample yard at this time of year, so nobody looking round in July finds mince pies. */
function inSeason(t: string) {
  const month = Number(t.slice(5, 7));
  const showDay = addDays(t, 5);
  const showMonth = Number(showDay.slice(5, 7));
  const season = ['Winter', 'Spring', 'Summer', 'Autumn'][Math.floor((showMonth % 12) / 3)];
  const social = Number(addDays(t, 8).slice(5, 7));
  const cold = month >= 10 || month <= 3;
  return {
    show: showMonth === 12 && Number(showDay.slice(8)) < 27 ? 'Christmas' : season,
    social: social === 12 ? 'mince pie evening' : social >= 6 && social <= 8 ? 'barbecue' : 'quiz night',
    turnout: cold ? 'Winter turnout' : 'Summer turnout',
    turnoutNote: cold ? 'Please bring rugs in to dry by 4pm.' : 'Please leave fly rugs and masks on your stable door.',
    resting: cold ? 'Resting until spring' : 'Resting until autumn',
    rug: cold
      ? 'Could Bramble wear her 100g today please? It’s meant to be mild.'
      : 'Could Bramble have her fly mask on today please? It’s meant to be hot.',
  };
}

/** Sample yard used in demo mode. Dates are relative to today so the demo always looks current. */
export function seed(): DB {
  const t = today();
  const d = (n: number) => addDays(t, n);
  const dayName = (n: number) => parseDate(d(n)).toLocaleDateString('en-GB', { weekday: 'long' });
  const now = inSeason(t);
  const showReminder = `Reminder: ${now.show} show entries close on ${dayName(3)}!`;
  // Somebody looking round before 9 is ahead of this morning's messages, so then they came yesterday morning instead.
  const early = new Date().getHours() < 9 ? 1 : 0;
  const ts = (n: number, h: number, m = 0) => {
    const x = new Date();
    x.setDate(x.getDate() + n - early);
    x.setHours(h, m, 0, 0);
    return x.toISOString();
  };
  // Invoices went out two weeks ago, and on the same day of each month before that.
  const sent = (monthsAgo: number) => {
    const [y, m, day] = d(-14).split('-').map(Number);
    if (!monthsAgo) return d(-14);
    const x = new Date(y, m - 1 - monthsAgo, 1);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(Math.min(day, 28)).padStart(2, '0')}`;
  };
  // The month an invoice is for, as it's written on one: "Dec".
  const month = (monthsAgo: number) => formatDate(sent(monthsAgo), { weekday: false }).split(' ')[1];

  const earlier = earlierInvoices(sent, month);
  // It has paid Hoof & Home each month since anyone did. What for is as it would be for a yard that started today.
  let nextPayment = PRICE_FROM;
  while (nextPayment <= t) nextPayment = addMonths(nextPayment, 1);

  return {
    version: DB_VERSION,
    yard: {
      id: 'y_willowbrook',
      code: 'WILLOWBROOK',
      name: 'Willowbrook Farm',
      address: 'Long Lane, Little Ashby, Oxfordshire',
      about:
        'A small, friendly livery yard with seven stables, all-weather turnout, an indoor school and two outdoor arenas. Yard hours 7am–8pm.',
      arenas: SEED_ARENAS,
      arenaOpenHour: 7,
      arenaCloseHour: 20,
      barns: ['Top Barn', 'Middle Barn', 'Bottom Barn', 'Mews Stables'],
      liveryPrices: { Full: 520, Part: 340, DIY: 180, Grass: 120, Retirement: 260 },
      lessonPrice: 35,
      instructor: 'Harriet Ashby',
      lessonArena: 'Indoor arena',
      payment: { accountName: 'Willowbrook Livery', sortCode: '40-12-34', accountNumber: '12345678' },
      checklist: DEFAULT_CHECKLIST,
      plan: {
        on: true,
        state: 'paying',
        since: PRICE_FROM,
        next: nextPayment,
        price: MONTHLY_PRICE,
        kept: t < SIZES_FROM || undefined,
      },
    },
    users: [
      { id: 'u_yard', role: 'yard', name: 'Harriet Ashby', email: 'harriet@willowbrook.example', phone: '07700 900100' },
      STAFF_USER,
      {
        id: 'u_olivia',
        role: 'owner',
        name: 'Olivia Bennett',
        email: 'olivia@example.com',
        phone: '07700 900201',
        emergencyContact: 'Tom Bennett · 07700 900202',
        emergency: { name: 'Tom Bennett', phone: '07700 900202', relation: 'Husband' },
      },
      {
        id: 'u_james',
        role: 'owner',
        name: 'James Carter',
        email: 'james@example.com',
        phone: '07700 900301',
        emergencyContact: 'Anna Carter · 07700 900302',
        emergency: { name: 'Anna Carter', phone: '07700 900302', relation: 'Sister' },
      },
      {
        id: 'u_sophie',
        role: 'owner',
        name: 'Sophie Lane',
        email: 'sophie@example.com',
        phone: '07700 900401',
        emergencyContact: 'Mark Lane · 07700 900402',
        emergency: { name: 'Mark Lane', phone: '07700 900402', relation: 'Dad' },
      },
    ],
    horses: [
      horse({
        id: 'h_bramble',
        ownerId: 'u_olivia',
        name: 'Bramble',
        stableName: 'Willow Bramble Rose',
        breed: 'Irish Draught × TB',
        sex: 'Mare',
        colour: 'Bay',
        markings: 'Small star, near hind sock',
        yearOfBirth: 2014,
        heightHands: '16.2',
        microchip: '826 0981 0000 4412',
        passportNumber: 'GBR 826 002 1458',
        livery: 'Full',
        stableId: 's1',
        paddockId: 'p1',
        turnoutWinter: 'Day',
        turnoutSummer: 'Day & night',
        turnout: 'With the mares',
        feeding: {
          am: '1 scoop Alfa-A Oil, ½ scoop Fibre Nuts',
          pm: '1 scoop Alfa-A Oil, ½ scoop Fibre Nuts',
          forage: ['Hay'],
          hay: 'Soaked, small-hole net, 2 nets overnight',
          supplements: 'Joint supplement AM',
          notes: 'Feed AM first — she bangs the door.',
        },
        bedding: ['Shavings'],
        emergency: { name: 'Kate Hughes', phone: '07700 900611', relation: 'Sharer', canAuthoriseVet: true },
        worming: { wec: true, lastWec: d(-40), wecResult: '50 epg', lastWormed: d(-180), wormer: 'Equest Pramox' },
        contacts: {
          vet: { name: 'Ashby Equine Vets', phone: '01530 412 800', practice: 'Dr Clare Holt' },
          farrier: { name: 'Will Barker', phone: '07700 900 214' },
          physio: { name: 'Jess Morgan', phone: '07700 900 388' },
        },
        tack: {
          saddle: 'Brown Albion GP, 17.5"',
          bridle: 'Brown cavesson, full',
          bit: 'Loose-ring lozenge snaffle 5.5"',
          rugs: 'Stable 200g, turnout 100g, fleece cooler',
          boots: 'Brushing boots all round',
          peg: '3',
          notes: 'Tack in locker 3',
        },
        quirks: 'Hates the clippers near her ears. Good to catch with a treat. Loads first time.',
        vaccinations: [{ id: 'v1', type: 'Equine flu & tetanus', date: d(-351), nextDue: d(14), vet: 'Ashby Equine Vets' }],
        training: [
          { id: 't1', date: d(-1), type: 'Flatwork', minutes: 45, notes: 'Lovely contact in canter' },
          { id: 't2', date: d(-3), type: 'Hack', minutes: 60, notes: 'Bridleway loop' },
          { id: 't3', date: d(-5), type: 'Jumping', minutes: 40, notes: 'Grid work, up to 90cm' },
        ],
        documents: [
          { id: 'doc1', kind: 'insurance', title: 'Insurance certificate', date: d(-120), notes: 'Policy renews in spring' },
        ],
      }),
      horse({
        id: 'h_pip',
        ownerId: 'u_olivia',
        name: 'Pip',
        breed: 'Connemara',
        sex: 'Gelding',
        colour: 'Grey',
        markings: 'Flea-bitten',
        yearOfBirth: 2009,
        heightHands: '14.1',
        passportNumber: 'GBR 372 004 0911',
        livery: 'Part',
        stableId: 's2',
        paddockId: 'p2',
        turnoutWinter: 'Day',
        turnoutSummer: 'Day & night',
        turnout: 'With the geldings',
        feeding: {
          am: 'Handful of chaff',
          pm: 'Handful of chaff, balancer',
          forage: ['Hay'],
          hay: 'Ad lib',
          supplements: 'Balancer PM',
          notes: '',
        },
        bedding: ['Straw'],
        emergency: { name: 'Tom Bennett', phone: '07700 900202', relation: 'Husband', canAuthoriseVet: true },
        worming: { wec: true, lastWec: d(-25), wecResult: '350 epg', lastWormed: d(-21), wormer: 'Panacur' },
        contacts: {
          vet: { name: 'Ashby Equine Vets', phone: '01530 412 800' },
          farrier: { name: 'Will Barker', phone: '07700 900 214' },
        },
        tack: {
          saddle: 'Black Thorowgood 16.5"',
          bridle: 'Black, pony size',
          bit: 'Eggbutt snaffle 5"',
          rugs: 'Turnout 50g',
          boots: '',
          peg: '7',
          notes: '',
        },
        quirks: 'Escape artist — double-clip the gate. Needs a grazing muzzle in spring.',
        vaccinations: [{ id: 'v2', type: 'Equine flu & tetanus', date: d(-370), nextDue: d(-5), vet: 'Ashby Equine Vets' }],
      }),
      horse({
        id: 'h_monty',
        ownerId: 'u_james',
        name: 'Monty',
        stableName: 'Montgomery Blue',
        breed: 'Thoroughbred',
        sex: 'Gelding',
        colour: 'Chestnut',
        markings: 'Blaze, two white socks',
        yearOfBirth: 2016,
        heightHands: '16.1',
        microchip: '826 0981 0000 7720',
        livery: 'Full',
        stableId: 's3',
        turnoutWinter: 'Kept in',
        turnoutSummer: 'Kept in',
        turnout: 'Box rest — in-hand walking only',
        underVetCare: true,
        vetCareNote: `Box rest for a stone bruise, near fore. Poultice daily, recheck ${dayName(3)}.`,
        feeding: {
          am: '1 scoop Conditioning Mix',
          pm: '1 scoop Conditioning Mix, linseed',
          forage: ['Haylage'],
          hay: '1 net morning, 1 net night',
          supplements: 'Hoof supplement',
          notes: 'Reduce hard feed while on box rest.',
        },
        bedding: ['Other'],
        beddingOther: 'Rubber matting, banked shavings',
        emergency: { name: 'Anna Carter', phone: '07700 900302', relation: 'Sister' },
        worming: { wec: false, lastWormed: d(-60), wormer: 'Eqvalan Duo' },
        contacts: {
          vet: { name: 'Rossdales Equine', phone: '01638 577 754', practice: 'Mr Patel' },
          farrier: { name: 'Sam Cole', phone: '07700 900 561' },
          physio: { name: 'Jess Morgan', phone: '07700 900 388' },
        },
        tack: {
          saddle: 'Black Bates 17"',
          bridle: 'Black, flash',
          bit: 'Hanging cheek 5.5"',
          rugs: 'Stable 300g, fleece',
          boots: 'Over-reach boots',
          peg: '12',
          notes: '',
        },
        quirks: 'Wind-sucker — collar on in the stable. Nervous of plastic bags.',
        vaccinations: [{ id: 'v3', type: 'Equine flu & tetanus', date: d(-200), nextDue: d(165), vet: 'Ashby Equine Vets' }],
      }),
      horse({
        id: 'h_duchess',
        ownerId: 'u_sophie',
        name: 'Duchess',
        breed: 'Traditional cob',
        sex: 'Mare',
        colour: 'Dun',
        yearOfBirth: 2012,
        heightHands: '15.0',
        livery: 'DIY',
        stableId: 's4',
        paddockId: 'p1',
        turnoutWinter: 'Day',
        turnoutSummer: 'Night',
        turnout: 'Out 7am–4pm in winter',
        quirks: 'Will try to eat your coat pockets.',
        feeding: { am: 'Chaff and balancer', pm: 'Chaff', forage: ['Hay'], hay: '1 net', supplements: '', notes: '' },
        bedding: ['Straw'],
        worming: { wec: true, lastWec: d(-90), wecResult: 'Under 50 epg' },
      }),
    ],
    stables: [
      { id: 's1', name: 'Top 1', block: 'Top Barn' },
      { id: 's2', name: 'Top 2', block: 'Top Barn' },
      { id: 's3', name: 'Middle 1', block: 'Middle Barn' },
      { id: 's4', name: 'Middle 2', block: 'Middle Barn' },
      { id: 's5', name: 'Bottom 1', block: 'Bottom Barn' },
      { id: 's6', name: 'Mews 1', block: 'Mews Stables' },
      { id: 's7', name: 'Mews 2', block: 'Mews Stables' },
    ],
    paddocks: [
      { id: 'p1', name: 'Long Meadow', notes: 'Mares', resting: false },
      { id: 'p2', name: 'Orchard', notes: 'Geldings', resting: false },
      { id: 'p3', name: 'Top Field', notes: now.resting, resting: true },
    ],
    visits: [
      {
        id: 'vis1',
        horseId: 'h_bramble',
        kind: 'Farrier',
        date: d(2),
        time: '09:30',
        practitioner: 'Dan Hughes',
        notes: 'Full set front, trim behind',
        done: false,
      },
      {
        id: 'vis2',
        horseId: 'h_monty',
        kind: 'Vet',
        date: d(3),
        time: '11:00',
        practitioner: 'Ashby Equine Vets',
        notes: 'Recheck near fore',
        done: false,
      },
      { id: 'vis3', horseId: 'h_pip', kind: 'Dentist', date: d(9), time: '14:00', practitioner: 'Claire Moss EDT', done: false },
      {
        id: 'vis4',
        horseId: 'h_bramble',
        kind: 'Physio',
        date: d(-14),
        practitioner: 'Rebecca Day',
        notes: 'Tight through left shoulder, stretches given',
        done: true,
      },
    ],
    bookings: seedBookings(t),
    events: [
      {
        id: 'e1',
        title: `${now.show} show jumping`,
        kind: 'Competition',
        date: d(5),
        time: '10:00',
        location: 'Willowbrook arena',
        description: 'Clear round from 9am, classes 40cm–90cm. Fancy dress encouraged!',
      },
      {
        id: 'e2',
        title: 'Flatwork clinic with Emma Price',
        kind: 'Clinic',
        date: d(12),
        time: '09:00',
        location: 'Willowbrook arena',
        description: '45 min private sessions, £45. Book via Harriet.',
      },
      { id: 'e3', title: `Liveries’ ${now.social}`, kind: 'Social', date: d(8), time: '18:30', location: 'Tack room' },
      { id: 'e4', title: 'Yard closed for muck heap collection', kind: 'Yard', date: d(15), time: '08:00' },
    ],
    updates: [
      {
        id: 'up1',
        title: now.turnout,
        body: `From Monday the Top Field is resting. Mares in Long Meadow, geldings in the Orchard. ${now.turnoutNote}`,
        date: d(-2),
        pinned: true,
      },
      {
        id: 'up2',
        title: 'New hay delivery',
        body: 'Fresh hay arrived today — it’s in the barn, please use the new bales first.',
        date: d(-6),
        pinned: false,
      },
    ],
    barnGroups: [
      {
        barn: 'Top Barn',
        messages: [
          {
            id: 'gm1',
            fromId: 'u_yard',
            body: 'Top Barn: the water troughs are being cleaned in the morning, so buckets will be topped up by hand.',
            at: ts(-1, 16, 15),
          },
        ],
        lastRead: { u_yard: ts(-1, 16, 15) },
      },
    ],
    threads: [
      {
        id: 'th_olivia',
        ownerId: 'u_olivia',
        lastReadByOwner: ts(-1, 9),
        lastReadByYard: ts(0, 8),
        messages: [
          {
            id: 'm1',
            fromId: 'u_olivia',
            body: `Morning! ${now.rug}`,
            at: ts(-1, 7, 40),
          },
          {
            id: 'm2',
            fromId: 'u_yard',
            body: `Of course — done. And the farrier’s all set for ${dayName(2)}.`,
            at: ts(-1, 8, 5),
          },
          {
            id: 'm3',
            fromId: 'u_yard',
            body: showReminder,
            at: ts(0, 7, 30),
            broadcast: true,
          },
        ],
      },
      {
        id: 'th_james',
        ownerId: 'u_james',
        lastReadByOwner: ts(0, 9),
        lastReadByYard: ts(0, 6),
        messages: [
          { id: 'm4', fromId: 'u_james', body: 'How is Monty’s foot looking this morning?', at: ts(0, 6, 50) },
          {
            id: 'm3b',
            fromId: 'u_yard',
            body: showReminder,
            at: ts(0, 7, 30),
            broadcast: true,
          },
        ],
      },
      {
        id: 'th_sophie',
        ownerId: 'u_sophie',
        lastReadByOwner: ts(0, 9),
        lastReadByYard: ts(0, 9),
        messages: [
          {
            id: 'm3c',
            fromId: 'u_yard',
            body: showReminder,
            at: ts(0, 7, 30),
            broadcast: true,
          },
        ],
      },
    ],
    services: [
      ...DEFAULT_PRICE_ITEMS,
      { id: 'sv1', name: 'Bring in / turn out', price: 5, unit: 'per day', category: 'Extras' },
      { id: 'sv2', name: 'Rug change', price: 2, unit: 'each', category: 'Extras' },
      { id: 'sv3', name: 'Exercise / lunge', price: 18, unit: 'per session', category: 'Extras' },
      { id: 'sv4', name: 'Hold for farrier or vet', price: 10, unit: 'per visit', category: 'Extras' },
      { id: 'sv6', name: 'Extra hay net', price: 4, unit: 'each', category: 'Extras' },
      { id: 'sv7', name: 'Bag of shavings', price: 9, unit: 'per bag', category: 'Feed & bedding' },
      { id: 'sv8', name: 'Bale of hay', price: 8, unit: 'per bale', category: 'Feed & bedding' },
      { id: 'sv9', name: 'Bag of hard feed', price: 16, unit: 'per bag', category: 'Feed & bedding' },
    ],
    lessons: seedLessons(t),
    notifications: [],
    careRequests: [
      {
        id: 'cr1',
        ownerId: 'u_olivia',
        horseId: 'h_pip',
        date: t,
        keepIn: true,
        haynetAM: false,
        haynetPM: true,
        other: 'Rain sheet on if he does go out',
        at: ts(0, 7, 40),
        status: 'Sent',
      },
    ],
    serviceRequests: [
      {
        id: 'sr1',
        ownerId: 'u_olivia',
        horseId: 'h_bramble',
        serviceId: 'sv4',
        date: d(2),
        notes: 'Farrier at 9:30',
        status: 'Confirmed',
        invoiced: false,
      },
      {
        id: 'sr2',
        ownerId: 'u_james',
        horseId: 'h_monty',
        serviceId: 'sv3',
        date: d(-2),
        notes: 'In-hand walking 20 min',
        status: 'Done',
        invoiced: false,
      },
      {
        id: 'sr3',
        ownerId: 'u_olivia',
        horseId: 'h_pip',
        serviceId: 'sv7',
        date: d(-3),
        quantity: 4,
        status: 'Done',
        invoiced: false,
      },
      {
        id: 'sr4',
        ownerId: 'u_james',
        horseId: 'h_monty',
        serviceId: 'sv8',
        date: d(-1),
        quantity: 2,
        status: 'Done',
        invoiced: false,
      },
      {
        id: 'sr5',
        ownerId: 'u_olivia',
        horseId: 'h_bramble',
        serviceId: 'sv9',
        date: d(1),
        quantity: 2,
        notes: 'Same as last time please',
        status: 'Requested',
        invoiced: false,
      },
    ],
    invoices: [
      ...earlier.map((e) => e.invoice),
      {
        id: 'i2',
        number: 'WB-1052',
        ownerId: 'u_olivia',
        issued: sent(0),
        due: d(0),
        status: 'Sent',
        lines: [
          { id: 'l3', description: `Full livery — Bramble (${month(0)})`, qty: 1, unitPrice: 520 },
          { id: 'l4', description: `Part livery — Pip (${month(0)})`, qty: 1, unitPrice: 340 },
          { id: 'l5', description: 'Rug change', qty: 6, unitPrice: 2 },
        ],
      },
      {
        id: 'i3',
        number: 'WB-1053',
        ownerId: 'u_james',
        issued: sent(0),
        due: d(0),
        status: 'Sent',
        lines: [{ id: 'l6', description: `Full livery — Monty (${month(0)})`, qty: 1, unitPrice: 520 }],
      },
      {
        id: 'i4',
        number: 'WB-1054',
        ownerId: 'u_sophie',
        issued: sent(0),
        due: d(0),
        status: 'Sent',
        lines: [{ id: 'l7', description: `DIY livery — Duchess (${month(0)})`, qty: 1, unitPrice: 180 }],
      },
    ],
    payments: [
      ...earlier.map((e) => e.payment),
      { id: 'pay2', ownerId: 'u_sophie', amount: 180, date: d(-10), method: 'Bank transfer', invoiceId: 'i4' },
      { id: 'pay3', ownerId: 'u_james', amount: 200, date: d(-6), method: 'Cash', invoiceId: 'i3' },
    ],
  };
}
