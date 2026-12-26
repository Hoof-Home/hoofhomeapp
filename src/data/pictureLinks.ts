import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/lib/supabase';

/**
 * Pictures uploaded to the server are private to the yard, so each is opened with a short-lived signed link. Links are
 * asked for together (a list of thirty horses is one request, not thirty) and remembered on the device until they run
 * out, so a picture that's been seen isn't downloaded again.
 */
const HOURS = 6;
const LINKS_KEY = 'hoofandhome:picture-links';
type Link = { url: string; until: number };
let links = new Map<string, Link>();
let restored: Promise<void> | undefined;

/** Links from the last time the app was open. */
const restore = () =>
  (restored ??= AsyncStorage.getItem(LINKS_KEY)
    .then((raw) => {
      const saved = Object.entries(JSON.parse(raw ?? '{}') as Record<string, Link>);
      links = new Map([...saved.filter(([, l]) => l.until > Date.now()), ...links]);
    })
    .catch(() => {}));

/** On signing out: the next person on this device shouldn't be able to open them. */
export function forgetPictureLinks() {
  links.clear();
  AsyncStorage.removeItem(LINKS_KEY).catch(() => {});
}

/** The link, if there's already a good one to hand. */
export function knownLink(path: string): string | undefined {
  const l = links.get(path);
  return l && l.until > Date.now() ? l.url : undefined;
}

let wanted = new Set<string>();
let asking: Promise<void> | undefined;

/** Everything asked for in the same moment goes in one request. */
function ask(path: string): Promise<void> {
  wanted.add(path);
  asking ??= new Promise((done) =>
    setTimeout(async () => {
      const paths = [...wanted];
      wanted = new Set();
      asking = undefined;
      try {
        const { data } = (await supabase?.storage.from('yard-files').createSignedUrls(paths, HOURS * 3600)) ?? {};
        const until = Date.now() + (HOURS - 1) * 3600 * 1000;
        for (const x of data ?? []) if (x.path && x.signedUrl) links.set(x.path, { url: x.signedUrl, until });
        if (data?.length) AsyncStorage.setItem(LINKS_KEY, JSON.stringify(Object.fromEntries(links))).catch(() => {});
      } catch {
        // No signal: they're asked for again next time the picture's shown.
      }
      done();
    }, 0),
  );
  return asking;
}

/** A link to a picture in the yard's folder, or undefined if it can't be opened. */
export async function pictureLink(path: string): Promise<string | undefined> {
  await restore();
  if (!knownLink(path)) await ask(path);
  return knownLink(path);
}
