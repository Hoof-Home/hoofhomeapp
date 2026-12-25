import { shareText } from './share';
import type { DB } from './types';

/** Where the app lives on the web (app.json's DNS name). Invites link here, with the code filled in. */
export const APP_URL = 'https://app.hoofandhome.co.uk';

/** The page for making an account with a yard's code (or a staff code) already in the box. */
export const joinLink = (code: string) => `${APP_URL}/signup?code=${encodeURIComponent(code)}`;

/** Asks the yard's horse owners to join, with a link that fills in the yard code. */
export function inviteOwners(db: DB) {
  const { name, code } = db.yard;
  return shareText(
    `${name} is using Hoof & Home to look after the horses. Join here: ${joinLink(code)}\n\nIt fills in our yard code for you. If it asks, the code is ${code}.`,
    `Join ${name} on Hoof & Home`,
  );
}

/** Asks someone to join as yard staff, with a link that fills in the staff code. */
export function inviteStaff(db: DB) {
  const { name, staffCode } = db.yard;
  if (!staffCode) return Promise.resolve();
  return shareText(
    `You're invited to join the team at ${name} on Hoof & Home. Join here: ${joinLink(staffCode)}\n\nIt fills in our staff code for you. If it asks, the code is ${staffCode}.`,
    `Join ${name} on Hoof & Home`,
  );
}

/** For a horse owner whose yard isn't on Hoof & Home yet: a message to send to whoever runs it. */
export function tellMyYard() {
  return shareText(
    `Have you seen Hoof & Home? It puts the whole yard in one place: requests, the diary, messages, every horse’s details and the livery bills. You can look round a sample yard before signing up: ${APP_URL}`,
    'Hoof & Home, for livery yards',
  );
}
