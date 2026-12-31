import { personIn } from './database.ts';
import { report } from './stripe.ts';

const CORS = {
  'access-control-allow-origin': '*', // a sign-in is needed for anything, and it isn't in a cookie
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type, *',
  'access-control-allow-methods': 'POST, OPTIONS',
};
const say = (what: unknown, status = 200) => Response.json(what, { status, headers: CORS });

type Asked = { person: { id: string; email?: string }; given: Record<string, string>; app: string };

/**
 * Something the app asks for, once it's clear who's asking. The answer is what the app wanted, or `problem`: why not, in words
 * for whoever asked.
 */
export function fromApp(name: string, answer: (asked: Asked) => Promise<Record<string, unknown>>) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return say({ problem: 'Not that way.' }, 405);
    try {
      const person = await personIn(req);
      if (!person) return say({ problem: 'Log in again, then try once more.' }, 401);
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const given = Object.fromEntries(Object.entries(body ?? {}).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
      return say(await answer({ person, given, app: appAt(given.app) }));
    } catch (e) {
      report(name, e);
      return say({ problem: 'We couldn’t reach Stripe just now. Try again in a few minutes.' });
    }
  };
}

/**
 * The app's address, to come back to from Stripe's pages: the one that's asking if it's in APP_URLS, or else the first of
 * those. Anyone could ask, so it's never just whatever they say.
 * Stripe's set-up pages only come back to a `secure` one, so not to an app on a developer's computer.
 */
export function appAt(asking = '', secure = false): string {
  const ours = (Deno.env.get('APP_URLS') ?? 'https://app.hoofandhome.co.uk').split(',').map((a) => a.trim().replace(/\/$/, '')).filter((a) => !secure || a.startsWith('https://'));
  return ours.includes(asking) ? asking : ours[0];
}
