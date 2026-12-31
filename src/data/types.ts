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
  /**
   * Livery prices agreed with this owner in place of the yard's usual ones, by horse id. Each is for one livery type: if
   * the horse moves to another, it's the usual price again. Only the yard side has them.
   */
  ownPrices?: Record<string, { livery: LiveryType; price: number }>;
  /** A horse owner who joined with the yard code: reminded daily until their horse's set-up is complete. */
  setupDue?: boolean;
  /** How-to tips: on for people who signed up in the app; the tips they've already seen. */
  tips?: { on: boolean; seen: string[] };
  /** Quiet hours: no push notifications between these times (HH:MM), e.g. 21:00 to 07:00. They still go in the inbox. */
  quiet?: { from: string; to: string };
  /**
   * A horse owner the yard is removing: they leave on `until`, and can download their data before then. `canRequest`:
   * whether they may still ask for extras meanwhile. See closing.ts.
   */
  notice?: { from: string; until: string; byId: string; canRequest: boolean };
};

/** A person's sign-in, which can belong to more than one yard (they have a User record, with a role, in each). */
export type Account = {
  id: string;
  name: string;
  email: string;
  phone: string;
  /** The password, scrambled (see hashPassword). In this demo it's kept on the device; a real server would hold it. */
  password?: string;
};

export type AutoInvoice = {
  on: boolean;
  day: number; // day of the month, 1–28
  dueDays: number; // payment due this many days after
  send: boolean; // false: saved as drafts for the yard owner to check and send
  extras: boolean; // include requested services and lessons not yet billed
  lastRun?: string; // YYYY-MM, the last month it made invoices
  run?: string; // which run that was, so two devices noticing the day at once don't both do it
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
  /** The yard marked an overdue booster as not done: kept off “Waiting for you” until this date. */
  snoozedUntil?: string;
};

export type TrainingEntry = {
  id: string;
  date: string;
  type: string; // Flatwork, Jumping, Hack, Lunge, Lesson...
  minutes: number;
  notes?: string;
};

export type VisitKind = 'Vet' | 'Farrier' | 'Physio' | 'Dentist' | 'Saddle fitter' | 'Other';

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
  /** The yard visit this horse was added to by its owner, if any. */
  yardVisitId?: string;
};

/**
 * A visit the yard owner puts in the diary for the whole yard (the farrier coming on Tuesday). Horse owners add their
 * own horses to it: each horse added gets its own Visit, linked by yardVisitId.
 */
export type YardVisit = {
  id: string;
  kind: VisitKind;
  date: string;
  time?: string;
  practitioner: string;
  notes?: string;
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
export type ContactKind = 'vet' | 'farrier' | 'physio' | 'dentist';

export type Horse = {
  id: string;
  ownerId: string;
  /** Yard paperwork for a new arrival, ticked by the yard owner: when and by whom. */
  paperwork?: Partial<Record<'induction' | 'contract', { at: string; by: string }>>;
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
  tack: {
    saddle: string;
    bridle: string;
    bit: string;
    rugs: string;
    rugSize?: string;
    boots: string;
    peg?: string;
    notes: string;
  };
  quirks: string;
  worming?: Worming;
  // Who the yard calls about this horse if the owner can't be reached, and whether they can agree vet treatment.
  emergency?: EmergencyContact & { canAuthoriseVet?: boolean };
  contacts?: Partial<Record<ContactKind, Contact>>; // the horse's own vet, farrier, physio and dentist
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

/** The yard's own list of event types; these four to start with. */
export const DEFAULT_EVENT_KINDS = ['Competition', 'Clinic', 'Social', 'Yard'];
export type EventKind = string;

export type YardEvent = {
  id: string;
  title: string;
  kind: EventKind;
  date: string;
  time?: string;
  endTime?: string; // HH:MM
  arena?: string; // one of the yard's arenas
  location?: string;
  description?: string;
};

export type Update = {
  id: string;
  title: string;
  body: string;
  date: string;
  pinned: boolean;
  /** When the notice was last edited, if it has been. */
  edited?: string;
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

/**
 * A barn's group chat: the yard owner and staff, and the owners of the horses in that barn. Everyone in it can post
 * and reply. Keyed by the barn's name.
 */
export type BarnGroup = {
  barn: string;
  messages: Message[];
  /** When each person last read the group (user id → ISO timestamp). */
  lastRead: Record<string, string>;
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
  /** Sent: pending until the yard owner or staff accept it. */
  status: 'Sent' | 'Accepted' | 'Done' | 'Not done' | 'Cancelled';
  acceptedBy?: string;
  /** Why the yard cancelled it (said no), shown to the owner. */
  reason?: string;
  cancelledBy?: string;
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
  /** How many (bags, bales…) for feed and bedding; one when not given. */
  quantity?: number;
  notes?: string;
  status: 'Requested' | 'Confirmed' | 'Done' | 'Not done' | 'Cancelled';
  /** Who at the yard put it down, when they were asked over a stable door rather than in the app. */
  loggedBy?: string;
  /** Why the yard cancelled it (said no), shown to the owner. */
  reason?: string;
  cancelledBy?: string;
  /** Private note for the yard owner and staff; never shown to the horse owner. */
  yardNote?: string;
  invoiced: boolean;
};

/** What an invoice line came from, so taking it off lets it be billed another time and nothing is billed twice. */
export type LineSource = {
  service?: string; // an extra service the owner asked for
  lesson?: string;
  livery?: { horseId: string; month: string }; // month: YYYY-MM
  feeShare?: string; // their share of what the yard pays Hoof & Home for this month (YYYY-MM)
  setupFee?: boolean; // on invoices from 2026, when each new owner had a set-up fee and the same amount off
  price?: string; // something on the price list, added by hand
};

export type InvoiceLine = { id: string; description: string; qty: number; unitPrice: number; from?: LineSource };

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
  /** The extras and lessons it billed, so deleting a draft frees them up again. */
  sources?: { services: string[]; lessons: string[]; setupFee?: boolean };
  /** When the yard owner last changed it after sending (YYYY-MM-DD). */
  edited?: string;
};

export type Payment = {
  id: string;
  ownerId: string;
  amount: number;
  date: string;
  method: string;
  invoiceId?: string;
  /** It came through Stripe (its name for the payment), so only Stripe can change it. A refund is one with less than nothing. */
  stripe?: string;
};

/** How horse owners pay the yard. */
export type YardPayment = {
  accountName?: string;
  sortCode?: string;
  accountNumber?: string;
  cardLink?: string; // a card payment link from the yard's payment provider (Stripe, SumUp, Square…)
};

/** How a yard stands with its monthly payment to Hoof & Home, as Stripe last told the server. See plan.ts. */
export type YardPlan = {
  /** Payments are open, so it can be set up. */
  on: boolean;
  /** Only for Hoof & Home's admins, trying it out with a pretend card: their yard pays, even if it's really free for good. */
  trying?: boolean;
  /** late: the last payment didn't go through. ending: they've stopped it, so it runs out on `next`. ended: it has. */
  state?: 'paying' | 'late' | 'ending' | 'ended';
  /** The day of the next payment, or when it ends (YYYY-MM-DD). */
  next?: string;
  /** The day its payments began, after any free months (YYYY-MM-DD). Not there while a promotion code makes them free. */
  since?: string;
  /**
   * What it pays each month (£) from its next payment, or would if it set that up now. Not there if the server hasn't been
   * given 20270201000000_prices_by_size.sql, or hasn't asked Stripe since it was.
   */
  price?: number;
  /** What it paid before, the oldest first, each until the first payment that wasn't at that price (YYYY-MM-DD). */
  was?: { price: number; until: string }[];
  /** It pays one price for good, however many horses it has, as its card was in before the price went by size. */
  kept?: boolean;
  /** The last day it can put its card in to have that, if it still can (YYYY-MM-DD). */
  keepBy?: string;
};

export type Yard = {
  id: string;
  /** When it signed up, by the server's clock (an ISO time). */
  signedUp?: string;
  /** The yard owner chose to remove the yard from Hoof & Home: its data is kept until deleteOn, then deleted for good. */
  closing?: { requestedAt: string; deleteOn: string; byId: string };
  /** The code staff type in to join this yard as staff, from the invite the yard owner shares. */
  staffCode?: string;
  /** False while a new yard owner is still going through set-up. */
  setupDone?: boolean;
  /** Telling other yards about Hoof & Home, and the free months that has earned. The server looks after it. */
  subscription?: {
    /** The yard whose referral code this yard used, if any. */
    referredBy?: string;
    /** That yard's name, kept by the server (other yards aren't visible to this one). */
    referredByName?: string;
    /** Yards that used this yard's referral code. `waiting`: they haven't made their first payment yet. */
    referrals?: { yardId: string; name: string; date: string; waiting?: boolean }[];
    /** Free months earned that way run until this date (YYYY-MM-DD), or FOR_GOOD if it signed up before the price began. */
    freeUntil?: string;
  };
  /** How the yard stands with what it pays Hoof & Home. The server only tells the yard owner. */
  plan?: YardPlan;
  /** Share what the yard pays Hoof & Home between its horse owners, on their monthly invoices. */
  shareFee?: boolean;
  /** This yard's code to share with other yards: they get set up, this yard gets free months. */
  referralCode?: string;
  /** The yard's own look: its logo (an image) and the app's main colour. */
  brand?: { logo?: string; colour?: string };
  /**
   * How invoices go into the yard's accounts package: the sales account code, product name and VAT, and the day the
   * yard's tax (financial) year starts, as MM-DD (6 April, the UK tax year, unless the yard changes it).
   */
  accounts?: {
    salesAccount: string;
    item: string;
    vat: boolean;
    taxYearStart?: string;
    format?: 'Xero' | 'QuickBooks' | 'Spreadsheet';
  };
  /** The code horse owners type in to join this yard. The yard owner can change it; it's unique across all yards. */
  code: string;
  name: string;
  address: string;
  about: string;
  arenas: string[];
  arenaOpenHour: number;
  arenaCloseHour: number;
  liveryPrices: Record<LiveryType, number>; // monthly
  lessonPrice: number; // a 30-minute lesson
  /** The price of a 45 or 60-minute lesson, by minutes. When one isn't set it's worked out from the 30-minute price. */
  lessonPrices?: { [minutes: number]: number };
  /** Length of new lessons, in minutes: 30, 45 or 60. */
  lessonMinutes?: number;
  instructor: string;
  lessonArena: string; // lessons are always held here
  barns?: string[]; // e.g. Top Barn, Mews Stables, in the order the yard likes
  features?: Partial<Record<string, boolean>>; // switched off when false; see data/features.ts
  payment?: YardPayment; // how owners pay invoices
  /** Things the yard ticks off for each new horse owner: induction, contract signed… */
  checklist?: ChecklistItem[];
  /** Types of yard event the yard owner can pick from, add to and rename. */
  eventKinds?: string[];
  /** Monthly invoices made automatically on a set day. */
  autoInvoice?: AutoInvoice;
};

/** A 30-minute lesson slot the yard has opened, starting on the hour or half past. Booked once a horse owner takes it. */
/** A notification for one person: shown in their inbox and pushed to their phone. */
export type AppNotification = {
  id: string;
  userId: string;
  kind: 'lessons' | 'vaccination' | 'request' | 'payment' | 'farrier' | 'join' | 'left' | 'setup' | 'message' | 'closing';
  key: string; // stops the same reminder being sent twice
  title: string;
  body: string;
  at: string;
  href?: string;
  read: boolean;
  delivered: boolean; // pushed to the device (or shown as a banner on web)
  dates?: string[]; // lesson alerts: the days that gained new times
};

export const LESSON_STYLES = ['Flat', 'Jumping'] as const;
export type LessonStyle = (typeof LESSON_STYLES)[number];

export type Lesson = {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  /** How long it is: 30, 45 or 60 minutes (30 for older lessons). */
  minutes?: number;
  /** What it's offered for: flatwork, jumping or both (both when not set). */
  styles?: LessonStyle[];
  booking?: {
    ownerId: string;
    horseId?: string;
    notes?: string;
    /** Flat or jumping, picked by the owner when booking. */
    style?: LessonStyle;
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
  /** Visits the yard owner has put in the diary for horse owners to add their horses to. */
  yardVisits?: YardVisit[];
  bookings: Booking[];
  lessons: Lesson[];
  notifications: AppNotification[];
  careRequests: CareRequest[];
  events: YardEvent[];
  updates: Update[];
  threads: Thread[];
  barnGroups?: BarnGroup[];
  services: Service[];
  serviceRequests: ServiceRequest[];
  invoices: Invoice[];
  payments: Payment[];
  /** Names of people who have left or been removed, so their old invoices still say who they were for. */
  former?: Record<string, string>;
};
