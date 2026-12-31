import { createClient } from '@supabase/supabase-js';

/** Supabase gives projects one kind of key or the other, or both. */
function secret(): string {
  const newer = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}') as Record<string, string>;
  const key = newer.default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key) throw new Error('Supabase hasn’t given this function a secret key.');
  return key;
}

const connect = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, secret(), { auth: { persistSession: false, autoRefreshToken: false } });

/** Asks the database for one of the card_ functions in 20270102000000_card_payments.sql. */
export async function ask<T = unknown>(what: string, given: Record<string, unknown>): Promise<T> {
  const { data, error } = await connect().rpc(what, given);
  if (error) throw new Error(`${what}: ${error.message}`);
  return data as T;
}

/** Who a request is from, by their sign-in, which Supabase checks. */
export async function personIn(req: Request): Promise<{ id: string; email?: string } | undefined> {
  const token = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!token) return undefined;
  const { data } = await connect().auth.getUser(token);
  return data.user ? { id: data.user.id, email: data.user.email } : undefined;
}
