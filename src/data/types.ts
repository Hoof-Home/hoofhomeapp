/** yard: the yard owner. staff: yard staff, who see horse care but not passports, vaccinations or money. */
export type Role = 'yard' | 'staff' | 'owner';

export type User = {
  id: string;
  role: Role;
  name: string;
  email: string;
  phone: string;
  emergencyContact?: string; // older free-text version, kept for old saves
  emergency?: EmergencyContact; // who the yard calls if they can't reach this owner
  notes?: string;
  /** The order this person likes the sections on a screen, by section key (e.g. horse profile, home). */
  layout?: Partial<Record<LayoutScreen, string[]>>;
  /** Checklist items the yard has ticked for this person, by item id: when and by whom. Only the yard side sees them. */
  checks?: Record<string, { at: string; by: string }>;
};

/** A person's sign-in, which can belong to more than one yard (they have a User record, with a role, in each). */
export type Account = { id: string; name: string; email: string; phone: string };

export type AutoInvoice = {
  on: boolean;
  day: number; // day of the month, 1–28
  dueDays: number; // payment due this many days after
  send: boolean; // false: saved as drafts for the yard owner to check and send
  extras: boolean; // include requested services and lessons not yet billed
  lastRun?: string; // YYYY-MM, the last month it made invoices
  startFrom?: string; // YYYY-MM, the first month it may run (set when it's switched on or the day changes)
};

export type ChecklistItem = { id: string; label: string };

export type LayoutScreen = 'horse' | 'home';

export type LiveryType = 'Full' | 'Part' | 'DIY' | 'Grass' | 'Retirement';

export type DocKind = 'passport' | 'vaccination' | 'insurance' | 'other';

export type HorseDoc = {
  id: string;
  kind: DocKind;
  title: string;
  date: string; // YYYY-MM-DD
  image?: string; // uri or data uri
  notes?: string;
};

export type Vaccination = {
  id: string;
  type: string; // e.g. Equine flu, Tetanus
  date: string;
  nextDue?: string;
  vet?: string;
  /** The yard marked an overdue booster as not done: kept off Needs attention until this date. */
  snoozedUntil?: string;
};

export type TrainingEntry = {
  id: string;
  date: string;
  type: string; // Flatwork, Jumping, Hack, Lunge, Lesson...
  minutes: number;
  notes?: string;
};

export type VisitKind = 'Vet' | 'Farrier' | 'Physio' | 'Dentist' | 'Saddler' | 'Other';

export type Visit = {
  id: string;
  horseId: string;
  kind: VisitKind;
  date: string;
  time?: string;
  practitioner: string;
  notes?: string;
  done: boolean;
  /** Horse owners pay the farrier direct and upload a screenshot to show the yard. Deleted 4 days after the visit. */
  paymentProof?: { image: string; at: string; by: string };
};

export const FORAGES = ['Hay', 'Haylage'] as const;
export type Forage = (typeof FORAGES)[number];
export const BEDDINGS = ['Straw', 'Shavings', 'Other'] as const;
export type Bedding = (typeof BEDDINGS)[number];

export const TURNOUT_TIMES = ['Day', 'Night', 'Day & night', 'Kept in'] as const;
export type TurnoutTime = (typeof TURNOUT_TIMES)[number];

export type Worming = {
  wec: boolean; // on a worm egg count programme: tested before worming
  lastWec?: string; // YYYY-MM-DD
  wecResult?: string; // eggs per gram, e.g. "50 epg"
  lastWormed?: string; // YYYY-MM-DD
  wormer?: string; // product used
};

export type EmergencyContact = { name: string; phone: string; relation?: string };

export type Contact = { name: string; phone: string; practice?: string };
export type ContactKind = 'vet' | 'farrier' | 'physio';

export type Horse = {
  id: string;
  ownerId: string;
  name: string;
  stableName?: string; // passport / show name
  breed: string;
  sex: 'Mare' | 'Gelding' | 'Stallion' | 'Filly' | 'Colt';
  colour: string;
  markings?: string;
  yearOfBirth: number;
  heightHands: string; // e.g. "16.2"
  microchip?: string;
  passportNumber?: string;
  photo?: string;
  livery: LiveryType;
  barn?: string; // which barn the horse lives in
  stableId?: string;
  paddockId?: string;
  turnoutWinter?: TurnoutTime;
  turnoutSummer?: TurnoutTime;
  turnout: string; // optional notes on the routine, e.g. "in if it's very wet"
  underVetCare: boolean;
  vetCareNote?: string;
  feeding: { am: string; pm: string; forage?: Forage[]; hay: string; supplements: string; notes: string };
  bedding?: Bedding[];
  beddingOther?: string; // what "Other" bedding is
  tack: { saddle: string; bridle: string; bit: string; rugs: string; boots: string; peg?: string; notes: string };
  quirks: string;
  worming?: Worming;
  // Who the yard calls about this horse if the owner can't be reached, and whether they can agree vet treatment.
  emergency?: EmergencyContact & { canAuthoriseVet?: boolean };
  contacts?: Partial<Record<ContactKind, Contact>>; // the horse's own vet, farrier and physio
  documents: HorseDoc[];
  vaccinations: Vaccination[];
  training: TrainingEntry[];
};

export type Stable = { id: string; name: string; block: string }; // block: the barn it's in

export type Paddock = { id: string; name: string; notes: string; resting: boolean };

export type Booking = {
  id: string;
  arena: string;
  date: string;
  hour: number; // start hour, 1 hour slots
  ownerId: string;
  horseId?: string;
  note?: string;
};

export type EventKind = 'Competition' | 'Clinic' | 'Social' | 'Yard';

export type YardEvent = {
  id: string;
  title: string;
  kind: EventKind;
  date: string;
  time?: string;
  location?: string;
  description?: string;
};

export type Update = {
  id: string;
  title: string;
  body: string;
  date: string;
  pinned: boolean;
};

export type Message = {
  id: string;
  fromId: string;
  body: string;
  at: string; // ISO timestamp
  broadcast?: boolean;
};

export type Thread = {
  id: string;
  ownerId: string; // the horse owner this conversation is with
  messages: Message[];
  lastReadByOwner: string;
  lastReadByYard: string;
};

/** An item on the yard's price list. Used on invoices; owners can ask for it if requestable. */
export type Service = {
  id: string;
  name: string;
  price: number;
  unit: string;
  category?: string; // e.g. Clipping, Grooming, Extras
  requestable?: boolean; // owners can request it (default yes)
};

/** A quick day-to-day ask from an owner: keep the horse in, a haynet morning or evening, or a short note. */
export type CareRequest = {
  id: string;
  ownerId: string;
  horseId: string;
  date: string;
  fullLivery?: boolean; // the yard does all the horse's care that day
  keepIn: boolean;
  farrier?: boolean; // have the horse in and ready for the farrier
  haynetAM: boolean;
  haynetPM: boolean;
  other?: string;
  at: string;
  status: 'Sent' | 'Done' | 'Not done';
  /** Private note for the yard owner and staff; never shown to the horse owner. */
  yardNote?: string;
  handledBy?: string;
  handledAt?: string;
};

export type ServiceRequest = {
  id: string;
  ownerId: string;
  horseId: string;
  serviceId: string;
  date: string;
  notes?: string;
  status: 'Requested' | 'Confirmed' | 'Done' | 'Not done';
  /** Private note for the yard owner and staff; never shown to the horse owner. */
  yardNote?: string;
  invoiced: boolean;
};

export type InvoiceLine = { id: string; description: string; qty: number; unitPrice: number };

export type Invoice = {
  id: string;
  number: string;
  ownerId: string;
  issued: string;
  due: string;
  lines: InvoiceLine[];
  status: 'Draft' | 'Sent';
  note?: string;
  // The owner says they've paid (e.g. sent a bank transfer); the yard confirms by recording the payment.
  paidClaim?: { at: string; method: string };
  /** The month (YYYY-MM) this is the livery invoice for, when made by the monthly run. */
  period?: string;
  /** The requested services and lessons it billed, so deleting a draft frees them up again. */
  sources?: { services: string[]; lessons: string[] };
};

export type Payment = {
  id: string;
  ownerId: string;
  amount: number;
  date: string;
  method: string;
  invoiceId?: string;
};

/** How horse owners pay the yard. */
export type YardPayment = {
  accountName?: string;
  sortCode?: string;
  accountNumber?: string;
  cardLink?: string; // a card payment link from the yard's payment provider (Stripe, SumUp, Square…)
};

export type Yard = {
  id: string;
  /** The code horse owners type in to join this yard. The yard owner can change it; it's unique across all yards. */
  code: string;
  name: string;
  address: string;
  about: string;
  arenas: string[];
  arenaOpenHour: number;
  arenaCloseHour: number;
  liveryPrices: Record<LiveryType, number>; // monthly
  lessonPrice: number; // per 30-minute lesson
  instructor: string;
  lessonArena: string; // lessons are always held here
  barns?: string[]; // e.g. Top Barn, Mews Stables, in the order the yard likes
  features?: Partial<Record<string, boolean>>; // switched off when false; see data/features.ts
  payment?: YardPayment; // how owners pay invoices
  /** Things the yard ticks off for each new horse owner: induction, contract signed… */
  checklist?: ChecklistItem[];
  /** Monthly invoices made automatically on a set day. */
  autoInvoice?: AutoInvoice;
};

/** A 30-minute lesson slot the yard has opened, starting on the hour or half past. Booked once a horse owner takes it. */
/** A notification for one person: shown in their inbox and pushed to their phone. */
export type AppNotification = {
  id: string;
  userId: string;
  kind: 'lessons' | 'vaccination' | 'request' | 'payment' | 'farrier' | 'join' | 'left';
  key: string; // stops the same reminder being sent twice
  title: string;
  body: string;
  at: string;
  href?: string;
  read: boolean;
  delivered: boolean; // pushed to the device (or shown as a banner on web)
  dates?: string[]; // lesson alerts: the days that gained new times
};

export type Lesson = {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM, minutes 00 or 30
  booking?: {
    ownerId: string;
    horseId?: string;
    notes?: string;
    bookedAt: string; // ISO timestamp
    invoiced: boolean;
  };
};

export type DB = {
  version: number;
  yard: Yard;
  users: User[];
  horses: Horse[];
  stables: Stable[];
  paddocks: Paddock[];
  visits: Visit[];
  bookings: Booking[];
  lessons: Lesson[];
  notifications: AppNotification[];
  careRequests: CareRequest[];
  events: YardEvent[];
  updates: Update[];
  threads: Thread[];
  services: Service[];
  serviceRequests: ServiceRequest[];
  invoices: Invoice[];
  payments: Payment[];
  /** Names of people who have left or been removed, so their old invoices still say who they were for. */
  former?: Record<string, string>;
};
