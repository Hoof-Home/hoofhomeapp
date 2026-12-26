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
  Pill,
  Row,
  Screen,
  SearchBox,
  Segmented,
  Small,
  matches,
} from '@/components/ui';
import { fetchAdminOverview, type AdminOverview, type AdminPerson, type AdminYard } from '@/data/admin';
import { formatDate, plural, shortWhen, toISODate } from '@/data/util';
import { colors, fonts, space } from '@/theme';

const TABS = ['People', 'Yards', 'Horses'] as const;
type Tab = (typeof TABS)[number];

const ROLE: Record<AdminPerson['yards'][number]['role'], string> = {
  yard: 'Yard owner',
  staff: 'Staff',
  owner: 'Horse owner',
};

/** For the people who run Hoof & Home: who has signed up, every yard and every horse. The server only answers admins. */
export default function Admin() {
  const [overview, setOverview] = useState<AdminOverview>();
  const [problem, setProblem] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('People');
  const [query, setQuery] = useState('');

  const show = useCallback((r: Awaited<ReturnType<typeof fetchAdminOverview>>) => {
    if ('data' in r) {
      setOverview(r.data);
      setProblem('');
    } else setProblem(r.problem);
    setLoading(false);
  }, []);
  const load = () => {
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
            <Button variant="secondary" icon="refresh-cw" label="Try again" onPress={load} />
          </>
        ) : overview ? (
          <>
            <Columns min={140}>
              <Total label="People" value={overview.totals.people} />
              <Total label="New this week" value={overview.totals.newThisWeek} />
              <Total label="Yards" value={overview.totals.yards} />
              <Total label="Horses" value={overview.totals.horses} />
            </Columns>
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
              onPress={load}
              style={{ marginTop: space.lg }}
            />
            <Small style={{ textAlign: 'center', marginTop: space.sm }}>
              Only names, contact details and yards are shown here: never horse records, messages or invoices.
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
  const list = yards.filter((y) => matches(query, y.name, y.owner ?? ''));
  if (list.length === 0) return <Empty icon="search" text="No yards match." />;
  return (
    <>
      <Count n={list.length} of={yards.length} one="yard" />
      <LongList
        items={list}
        first={50}
        step={50}
        noun="yards"
        row={(y, last) => (
          <ListItem
            last={last}
            strong
            title={y.name}
            subtitle={[y.owner || 'Owner not known', `set up ${when(y.created)}`].join(' · ')}
            note={[plural(y.horses, 'horse'), plural(y.horseOwners, 'horse owner'), `${y.staff} staff`].join(' · ')}
            right={y.deleteOn ? <Pill tone="rose" label={`Closing ${formatDate(y.deleteOn, { weekday: false })}`} /> : undefined}
          />
        )}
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
