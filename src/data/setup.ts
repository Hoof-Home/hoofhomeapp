import type { DB, Horse, User } from './types';
import { uid } from './util';

/** A new horse with nothing filled in yet. */
export function blankHorse(ownerId: string): Horse {
  return {
    id: uid('h'),
    ownerId,
    name: '',
    breed: '',
    sex: 'Gelding',
    colour: 'Bay',
    yearOfBirth: new Date().getFullYear() - 10,
    heightHands: '',
    livery: 'Full',
    turnout: '',
    underVetCare: false,
    feeding: { am: '', pm: '', hay: '', supplements: '', notes: '' },
    tack: { saddle: '', bridle: '', bit: '', rugs: '', boots: '', notes: '' },
    quirks: '',
    documents: [],
    vaccinations: [],
    training: [],
  };
}

export const VACCINES = ['Equine flu & tetanus', 'Equine flu', 'Tetanus', 'Herpes (EHV)', 'Strangles'] as const;

/**
 * What a new horse owner still has to fill in: their horse's details, its care and health records, and their
 * own next of kin. They're reminded each day until it's all there.
 */
export function horseMissing(h: Horse): string[] {
  const out: string[] = [];
  if (!h.breed.trim()) out.push('breed');
  if (!h.colour.trim()) out.push('colour');
  if (!h.yearOfBirth) out.push('year born');
  if (!h.heightHands.trim()) out.push('height');
  if (!h.feeding.am.trim() && !h.feeding.pm.trim()) out.push('feeding');
  if (!h.feeding.forage?.length) out.push('hay or haylage');
  if (!h.bedding?.length) out.push('bedding');
  if (!h.passportNumber?.trim() && !h.microchip?.trim()) out.push('passport or microchip');
  if (!h.vaccinations.length) out.push('vaccinations');
  return out;
}

export type SetupGap = { horseId?: string; label: string; missing: string[] };

/** Everything still to do for this owner, grouped by horse; empty when set-up is complete. */
export function setupGaps(db: DB, u: User): SetupGap[] {
  const horses = db.horses.filter((h) => h.ownerId === u.id);
  const gaps: SetupGap[] = [];
  if (!horses.length) gaps.push({ label: 'Your horse', missing: ['add your horse'] });
  for (const h of horses) {
    const missing = horseMissing(h);
    if (missing.length) gaps.push({ horseId: h.id, label: h.name, missing });
  }
  const you: string[] = [];
  if (!u.phone.trim()) you.push('your mobile');
  if (!u.emergency?.name || !u.emergency.phone) you.push('your next of kin');
  if (you.length) gaps.push({ label: 'You', missing: you });
  return gaps;
}

/** "Pip: breed, bedding · You: your next of kin". */
export function gapsText(gaps: SetupGap[]): string {
  return gaps.map((g) => `${g.label}: ${g.missing.join(', ')}`).join(' · ');
}
