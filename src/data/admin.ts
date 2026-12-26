import { supabase } from '@/lib/supabase';

/**
 * The Hoof & Home admin page's data: everyone who has signed up, every yard and every horse. It comes from the server's
 * admin_overview function (supabase/migrations/20261220000000_admin.sql), which only answers people listed in
 * app_admins. The demo has no admins.
 */
export type AdminPerson = {
  id: string;
  email: string | null;
  confirmed: boolean;
  joined: string | null;
  lastLogin: string | null;
  name: string | null;
  phone: string | null;
  yards: { name: string; role: 'yard' | 'staff' | 'owner' }[];
};

export type AdminYard = {
  id: string;
  name: string;
  created: string | null;
  deleteOn: string | null;
  owner: string | null;
  horseOwners: number;
  staff: number;
  horses: number;
};

export type AdminHorse = { id: string; name: string | null; yard: string; owner: string | null };

export type AdminOverview = {
  totals: { people: number; newThisWeek: number; yards: number; horses: number };
  people: AdminPerson[];
  yards: AdminYard[];
  horses: AdminHorse[];
};

/** Whether the signed-in person runs Hoof & Home (and so sees the Admin button). */
export async function amIAdmin(): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc('am_i_admin');
  return !error && data === true;
}

export async function fetchAdminOverview(): Promise<{ data: AdminOverview } | { problem: string }> {
  if (!supabase) return { problem: 'The admin page only works with the live app, not the demo.' };
  const { data, error } = await supabase.rpc('admin_overview');
  if (error) {
    return {
      problem:
        error.code === '42501'
          ? 'Only Hoof & Home admins can see this.'
          : 'Couldn’t load the admin page. Check your connection and try again.',
    };
  }
  return { data: data as AdminOverview };
}
