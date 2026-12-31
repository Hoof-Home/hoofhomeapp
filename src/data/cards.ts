import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import { useStore } from './store';

/**
 * Horse owners paying the yard's invoices by card, into the yard's own account with Stripe. The server does all of it
 * (supabase/functions, and supabase/migrations/20270102000000_card_payments.sql): the app only says which yard and which
 * invoice, and goes to the page it's given.
 */

/** How card payments stand at a yard. Only its owner is told more than whether they're ready. */
export type Cards = {
  /** The yard has them at all. */
  on: boolean;
  /** It can be paid by card now. */
  ready?: boolean;
  /** It has been to Stripe to set them up. */
  started?: boolean;
  /** Stripe is waiting for it to add something. */
  due?: boolean;
  /** It's free for good, so Hoof & Home takes no share of its card payments. */
  free?: boolean;
  /** What's in its Stripe balance, in pence. */
  balance?: number;
  /** The last time Stripe sent money to its bank: how much, in pence, and how that went. */
  payout?: { amount: number; status: string; arrives: string };
};

const NONE: Cards = { on: false };
const NO_ANSWER = 'Can’t reach Hoof & Home. Check your signal and try again.';

/** What the server knows already. None if it's never heard of card payments, or can't be reached. */
async function cardsAt(yardId: string): Promise<Cards> {
  if (!supabase) return NONE;
  const { data, error } = await supabase.rpc('card_status', { p_yard: yardId });
  return error ? NONE : (data as Cards);
}

/** Runs one of supabase/functions. Always gives back an answer, with `problem` if it isn't the one that was wanted. */
async function run<T extends object>(name: string, given: Record<string, string>): Promise<T & { problem?: string }> {
  const app = Platform.OS === 'web' ? `${window.location.origin}${process.env.EXPO_BASE_URL ?? ''}` : '';
  const { data, error } = await supabase!.functions.invoke(name, { body: { ...given, app } });
  if (!error) return data;
  const said = await (error.context instanceof Response ? error.context.json().catch(() => undefined) : undefined);
  return { problem: said?.problem ?? NO_ANSWER } as T & { problem?: string };
}

/** The same, with Stripe asked there and then. For the yard owner. */
export async function checkCards(yardId: string): Promise<Cards & { problem?: string }> {
  return run<Cards>('connect-status', { yard: yardId });
}

type Page = { url?: string; done?: boolean };

/** Goes to a page of Stripe's. On a phone it opens in the browser, on top of the app. */
async function follow(page: Page & { problem?: string }): Promise<{ problem?: string; done?: boolean }> {
  if (!page.url) return page;
  if (Platform.OS === 'web') window.location.assign(page.url);
  else await Linking.openURL(page.url);
  return {};
}

/** Takes the yard owner to Stripe, to set up card payments or add what it's waiting for. */
export const setUpCards = async (yardId: string) => follow(await run<Page>('connect-onboard', { yard: yardId }));

/** Takes a horse owner to Stripe, to pay an invoice. `done`: it turns out it's paid already. */
export const payByCard = async (yardId: string, invoiceId: string) =>
  follow(await run<Page>('pay-invoice', { yard: yardId, invoice: invoiceId }));

/** How card payments stand at the yard that's open. Nothing until the server has said. */
export function useCards(): Cards | undefined {
  const { db, backend } = useStore();
  const id = db.yard.id;
  const [found, setFound] = useState<{ id: string; cards: Cards }>();
  useEffect(() => {
    if (backend !== 'server') return;
    let here = true;
    void cardsAt(id).then((cards) => here && setFound({ id, cards }));
    return () => {
      here = false;
    };
  }, [id, backend]);
  if (backend !== 'server') return NONE;
  return found?.id === id ? found.cards : undefined;
}
