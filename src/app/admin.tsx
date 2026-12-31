import { Stack } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import {
  Button,
  Card,
  Columns,
  Empty,
  Figure,
  ListItem,
  LongList,
  Notice,
  Pill,
  Row,
  Screen,
  SearchBox,
  Segmented,
  Small,
  Strong,
  matches,
} from '@/components/ui';
import { checkPlans, fetchAdminOverview, type AdminOverview, type AdminPerson, type AdminYard } from '@/data/admin';
import { PRICE, SIZES_FROM, dayWords, perMonth, priceOf, standing } from '@/data/plan';
import { formatDate, money, plural, shortWhen, today, toISODate } from '@/data/util';
import { colors, fonts, space } from '@/theme';

const TABS = ['People', 'Yards', 'Horses'] as const;
type Tab = (typeof TABS)[number];

const ROLE: Record<AdminPerson['yards'][number]['role'], string> = {
  yard: 'Yard owner',
  staff: 'Staff',
  owner: 'Horse owner',
};

/** For the people who run Hoof & Home: who has signed up, every yard, who's paying and every horse. Only admins get an answer. */
export default function Admin() {
  const [overview, setOverview] = useState<AdminOverview>();
  const [problem, setProblem] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('People');
  const [query, setQuery] = useState('');
  const [stripeSays, setStripeSays] = useState<string>();

  /** Shows what the server knows, then has it ask Stripe how every yard's payments are going, which takes longer. */
  const show = useCallback(async (r: Awaited<ReturnType<typeof fetchAdminOverview>>) => {
    setLoading(false);
    if ('problem' in r) return setProblem(r.problem);
    setProblem('');
    setOverview(r.data);
    if (r.data.payments !== 'live' && r.data.payments !== 'test') return;
    const checked = await checkPlans();
    setStripeSays(checked.problem);
    const now = checked.changed ? await fetchAdminOverview() : undefined;
    if (now && 'data' in now) setOverview(now.data);
  }, []);
  const refresh = () => {
    setLoading(true);
    fetchAdminOverview().then(show);
  };

  useEffect(() => {
    fetchAdminOverview().then(show);
  }, [show]);

  return (
    <>
      <Stack.Screen options={{ title: 'Admin' }} />
      <Screen>
        {loading && !overview ? (
          <ActivityIndicator color={colors.forest} style={{ marginTop: space.xxl }} />
        ) : problem && !overview ? (
          <>
            <Empty icon="shield" text={problem} />
            <Button variant="secondary" icon="refresh-cw" label="Try again" onPress={refresh} />
          </>
        ) : overview ? (
          <>
            <Columns min={140}>
              <Total label="People" value={overview.totals.people} />
              <Total label="New this week" value={overview.totals.newThisWeek} />
              <Total label="Yards" value={overview.totals.yards} />
              <Total label="Horses" value={overview.totals.horses} />
            </Columns>
            <Payments overview={overview} stripeSays={stripeSays} />
            <Segmented
              label="What to list"
              options={TABS.map((t) => ({ key: t, label: t }))}
              value={tab}
              onChange={setTab}
              style={{ marginTop: space.sm, marginBottom: space.md }}
            />
            <SearchBox
              value={query}
              onChange={setQuery}
              placeholder={
                tab === 'People'
                  ? 'Search name, email or phone'
                  : tab === 'Yards'
                    ? 'Search yards or owners'
                    : 'Search horses, yards or owners'
              }
            />
            {tab === 'People' && <People people={overview.people} query={query} />}
            {tab === 'Yards' && <Yards yards={overview.yards} query={query} />}
            {tab === 'Horses' && <Horses overview={overview} query={query} />}
            <Button
              variant="ghost"
              icon="refresh-cw"
              label={loading ? 'Refreshing…' : 'Refresh'}
              onPress={refresh}
              style={{ marginTop: space.lg }}
            />
            <Small style={{ textAlign: 'center', marginTop: space.sm }}>
              Only names, contact details, yards and how they’re paying us are shown here: never horse records, messages or
              invoices.
            </Small>
          </>
        ) : null}
      </Screen>
    </>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <Card style={{ paddingVertical: space.md, marginBottom: space.md }}>
      <Figure size={26}>{String(value)}</Figure>
      <Small>{label}</Small>
    </Card>
  );
}

/** How a yard stands with its payments to Hoof & Home, in a word or two. Nothing if payments aren't open yet. */
function paying(y: AdminYard): { label: string; tone: React.ComponentProps<typeof Pill>['tone'] } | undefined {
  const free = y.freeUntil ?? undefined;
  const until = (day: string) => `Free until ${formatDate(day, { weekday: false })}`;
  switch (standing({ plan: y.plan ?? undefined, subscription: { freeUntil: free }, signedUp: y.created ?? undefined })) {
    case 'paying': {
      // Set up, but a promotion code may make it free for now, or its free months may still be going.
      const since = y.plan?.since;
      return { label: !since ? 'Free this month' : since > today() ? until(since) : 'Paying', tone: 'moss' };
    }
    case 'late':
      return { label: 'Payment failed', tone: 'rose' };
    case 'ending':
      return { label: 'Stopping', tone: 'saddle' };
    case 'ended':
      return { label: 'Stopped', tone: 'saddle' };
    case 'due':
      return { label: 'Not set up', tone: 'oat' };
    case 'always':
      return { label: 'Free for good', tone: 'moss' };
    case 'free':
      return free ? { label: until(free), tone: 'moss' } : undefined;
    case 'waiting':
      return undefined;
  }
}

/** What it pays each month (£), or would if it set that up now. Nothing for one that never pays. */
const priceFor = (y: AdminYard): number | undefined =>
  paying(y)?.label === 'Free for good'
    ? undefined
    : priceOf({ yard: { plan: y.plan ?? undefined }, horses: { length: y.horses } }).price;

const NOT_OPEN = {
  off: {
    title: 'Yards can’t pay yet',
    text: 'Stripe isn’t connected. In Supabase, add your live secret key from Stripe to the Vault, with the name stripe_secret_key.',
  },
  wrong: {
    title: 'That isn’t the right key',
    text: 'The stripe_secret_key in Supabase’s Vault should be your live secret key from Stripe, which starts with sk_live_ or rk_live_.',
  },
  test: {
    title: 'Only admins can try paying',
    text: 'The key in Supabase’s Vault is one of Stripe’s test keys, so it only works for an admin’s own yard, with pretend cards. Swap it for the live one when you’re ready for yards to pay.',
  },
};

/** Whether yards can pay Hoof & Home yet, how many do, and what it comes to. */
function Payments({ overview, stripeSays }: { overview: AdminOverview; stripeSays?: string }) {
  const { payments, yards } = overview;
  if (!payments) return null; // the server is older than paying
  const those = (label: string) => yards.filter((y) => paying(y)?.label === label);
  const count = (label: string) => those(label).length;
  const failed = count('Payment failed');
  const total = those('Paying').reduce((sum, y) => sum + priceFor(y)!, 0);
  // Once the price can go by size, the server says what each yard would pay that hasn't started to.
  const oneSize = yards.some((y) => y.plan && !y.plan.state && y.plan.price === undefined && priceFor(y));
  const others = [
    failed ? plural(failed, 'failed payment') : '',
    ...['Stopping', 'Stopped', 'Not set up', 'Free this month', 'Free for good'].map((l) =>
      count(l) ? `${count(l)} ${l.toLowerCase()}` : '',
    ),
  ].filter(Boolean);
  return (
    <>
      {payments !== 'live' && <Notice icon="credit-card" {...NOT_OPEN[payments]} />}
      {oneSize && (
        <Notice
          icon="alert-circle"
          title="One more file to run"
          text={`New yards pay by how many horses they have from ${dayWords(SIZES_FROM)}, but only once you’ve run 20270201000000_prices_by_size.sql in Supabase. Until then they all pay ${PRICE}.`}
        />
      )}
      {!!stripeSays && <Notice icon="alert-circle" tone="rose" title="Stripe couldn’t be asked" text={stripeSays} />}
      {(payments === 'live' || payments === 'test') && (
        <Card style={{ paddingVertical: space.md, marginBottom: space.md }}>
          <Strong>{`${count('Paying')} of ${plural(yards.length, 'yard')} paying${total ? `, ${money(total)} a month` : ''}`}</Strong>
          {others.length > 0 && <Small>{others.join(' · ')}</Small>}
        </Card>
      )}
    </>
  );
}

const when = (ts: string | null) => (ts ? formatDate(toISODate(new Date(ts)), { weekday: false, year: true }) : '');

/** How many there are, or how many match what's been searched for. */
function Count({ n, of, one, many }: { n: number; of: number; one: string; many?: string }) {
  return (
    <Small style={{ marginBottom: space.md }}>{n === of ? plural(of, one, many) : `${n} of ${plural(of, one, many)}`}</Small>
  );
}

function People({ people, query }: { people: AdminPerson[]; query: string }) {
  const list = people.filter((p) => matches(query, p.name ?? '', p.email ?? '', p.phone ?? '', ...p.yards.map((y) => y.name)));
  if (list.length === 0) return <Empty icon="search" text="Nobody matches." />;
  return (
    <>
      <Count n={list.length} of={people.length} one="person" many="people" />
      <LongList
        items={list}
        first={50}
        step={50}
        noun="people"
        row={(p, last) => (
          <View style={{ paddingVertical: space.md, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.oat }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Text style={{ flex: 1, fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>
                {p.name || 'No name yet'}
              </Text>
              {!p.confirmed && <Pill tone="saddle" label="Email not confirmed" />}
            </Row>
            <Text selectable style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.ink }}>
              {[p.email, p.phone].filter(Boolean).join(' · ')}
            </Text>
            <Small style={{ marginTop: 2 }}>
              {p.yards.length === 0 ? 'Not in a yard yet' : p.yards.map((y) => `${y.name} (${ROLE[y.role]})`).join(' · ')}
            </Small>
            <Small>
              Joined {when(p.joined)}
              {p.lastLogin ? `, last logged in ${shortWhen(p.lastLogin)}` : ', never logged in'}
            </Small>
          </View>
        )}
      />
    </>
  );
}

function Yards({ yards, query }: { yards: AdminYard[]; query: string }) {
  const list = yards.filter((y) => matches(query, y.name, y.owner ?? '', paying(y)?.label ?? ''));
  if (list.length === 0) return <Empty icon="search" text="No yards match." />;
  return (
    <>
      <Count n={list.length} of={yards.length} one="yard" />
      <LongList
        items={list}
        first={50}
        step={50}
        noun="yards"
        row={(y, last) => {
          const pays = paying(y);
          const price = pays && priceFor(y);
          return (
            <ListItem
              last={last}
              strong
              title={y.name}
              subtitle={[y.owner || 'Owner not known', `set up ${when(y.created)}`].join(' · ')}
              note={[
                plural(y.horses, 'horse'),
                plural(y.horseOwners, 'horse owner'),
                `${y.staff} staff`,
                ...(price ? [perMonth(price).replaceAll(' ', '\u00a0')] : []), // all on one line
              ].join(' · ')}
              right={
                y.deleteOn ? (
                  <Pill tone="rose" label={`Closing ${formatDate(y.deleteOn, { weekday: false })}`} />
                ) : pays ? (
                  <Pill {...pays} />
                ) : undefined
              }
            />
          );
        }}
      />
    </>
  );
}

function Horses({ overview, query }: { overview: AdminOverview; query: string }) {
  const list = overview.horses.filter((h) => matches(query, h.name ?? '', h.yard, h.owner ?? ''));
  if (list.length === 0) return <Empty icon="search" text="No horses match." />;
  return (
    <>
      <Count n={list.length} of={overview.horses.length} one="horse" />
      <LongList
        items={list}
        first={50}
        step={50}
        noun="horses"
        row={(h, last) => (
          <ListItem last={last} title={h.name || 'Unnamed horse'} subtitle={[h.yard, h.owner].filter(Boolean).join(' · ')} />
        )}
      />
    </>
  );
}
