import { Stack } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button, Card, Chips, Empty, Pill, Row, Screen, SearchBox, Small, matches } from '@/components/ui';
import { fetchAdminOverview, type AdminOverview, type AdminPerson, type AdminYard } from '@/data/admin';
import { formatDate, formatTime, toISODate } from '@/data/util';
import { colors, fonts, space } from '@/theme';

const TABS = ['People', 'Yards', 'Horses'] as const;
type Tab = (typeof TABS)[number];
const PAGE = 50;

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
  const [shown, setShown] = useState(PAGE);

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

  const pick = (t: Tab) => (setTab(t), setShown(PAGE));
  const search = (q: string) => (setQuery(q), setShown(PAGE));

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
            <Row style={{ gap: space.sm, marginBottom: space.lg, flexWrap: 'wrap' }}>
              <Total label="People" value={overview.totals.people} />
              <Total label="New this week" value={overview.totals.newThisWeek} />
              <Total label="Yards" value={overview.totals.yards} />
              <Total label="Horses" value={overview.totals.horses} />
            </Row>
            <Chips options={TABS} value={tab} onChange={pick} />
            <SearchBox
              value={query}
              onChange={search}
              placeholder={
                tab === 'People'
                  ? 'Search name, email or phone'
                  : tab === 'Yards'
                    ? 'Search yards or owners'
                    : 'Search horses, yards or owners'
              }
            />
            {tab === 'People' && (
              <People people={overview.people} query={query} shown={shown} more={() => setShown(shown + PAGE)} />
            )}
            {tab === 'Yards' && <Yards yards={overview.yards} query={query} />}
            {tab === 'Horses' && <Horses overview={overview} query={query} shown={shown} more={() => setShown(shown + PAGE)} />}
            <Button variant="ghost" icon="refresh-cw" label={loading ? 'Refreshing…' : 'Refresh'} onPress={load} />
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
    <Card style={{ flexGrow: 1, flexBasis: '45%', paddingVertical: space.md, marginBottom: 0 }}>
      <Text style={{ fontFamily: fonts.serif, fontSize: 26, color: colors.forest }}>{value}</Text>
      <Small>{label}</Small>
    </Card>
  );
}

function when(ts: string | null): string {
  if (!ts) return '';
  return formatDate(toISODate(new Date(ts)), { weekday: false, year: true });
}

function Count({ n, of, noun }: { n: number; of: number; noun: string }) {
  return <Small style={{ marginBottom: space.md }}>{n === of ? `${of} ${noun}` : `${n} of ${of} ${noun}`}</Small>;
}

function More({ left, onPress }: { left: number; onPress: () => void }) {
  if (left <= 0) return null;
  return <Button variant="secondary" label={`Show more (${left} left)`} onPress={onPress} />;
}

function People({ people, query, shown, more }: { people: AdminPerson[]; query: string; shown: number; more: () => void }) {
  const list = people.filter((p) => matches(query, p.name ?? '', p.email ?? '', p.phone ?? '', ...p.yards.map((y) => y.name)));
  if (list.length === 0) return <Empty icon="search" text="Nobody matches." />;
  return (
    <>
      <Count n={list.length} of={people.length} noun={people.length === 1 ? 'person' : 'people'} />
      {list.slice(0, shown).map((p) => (
        <Card key={p.id} style={{ marginBottom: space.sm }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 16, color: colors.ink }}>{p.name || 'No name yet'}</Text>
              <Text selectable style={{ fontFamily: fonts.sans, fontSize: 14, color: colors.ink }}>
                {p.email}
              </Text>
              {!!p.phone && (
                <Text selectable style={{ fontFamily: fonts.sans, fontSize: 14, color: colors.ink }}>
                  {p.phone}
                </Text>
              )}
            </View>
            {!p.confirmed && <Pill tone="saddle" label="Email not confirmed" />}
          </Row>
          <Small style={{ marginTop: space.xs }}>
            {p.yards.length === 0 ? 'Not in a yard yet' : p.yards.map((y) => `${y.name} (${ROLE[y.role]})`).join(' · ')}
          </Small>
          <Small>
            Joined {when(p.joined)}
            {p.lastLogin ? ` · Last logged in ${formatTime(p.lastLogin)}` : ' · Never logged in'}
          </Small>
        </Card>
      ))}
      <More left={list.length - shown} onPress={more} />
    </>
  );
}

function Yards({ yards, query }: { yards: AdminYard[]; query: string }) {
  const list = yards.filter((y) => matches(query, y.name, y.owner ?? ''));
  if (list.length === 0) return <Empty icon="search" text="No yards match." />;
  return (
    <>
      <Count n={list.length} of={yards.length} noun={yards.length === 1 ? 'yard' : 'yards'} />
      {list.map((y) => (
        <Card key={y.id} style={{ marginBottom: space.sm }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm }}>
            <Text style={{ flex: 1, fontFamily: fonts.sansBold, fontSize: 16, color: colors.ink }}>{y.name}</Text>
            {!!y.deleteOn && <Pill tone="rose" label={`Closing ${formatDate(y.deleteOn, { weekday: false })}`} />}
          </Row>
          <Small>Owner: {y.owner || 'Unknown'}</Small>
          <Small>
            {y.horses} {y.horses === 1 ? 'horse' : 'horses'} · {y.horseOwners} horse {y.horseOwners === 1 ? 'owner' : 'owners'} ·{' '}
            {y.staff} staff
          </Small>
          <Small>Set up {when(y.created)}</Small>
        </Card>
      ))}
    </>
  );
}

function Horses({ overview, query, shown, more }: { overview: AdminOverview; query: string; shown: number; more: () => void }) {
  const all = overview.horses;
  const list = all.filter((h) => matches(query, h.name ?? '', h.yard, h.owner ?? ''));
  if (list.length === 0) return <Empty icon="search" text="No horses match." />;
  return (
    <>
      <Count n={list.length} of={all.length} noun={all.length === 1 ? 'horse' : 'horses'} />
      <Card style={{ paddingVertical: 0, marginBottom: space.md }}>
        {list.slice(0, shown).map((h, i, shownList) => (
          <View
            key={h.id}
            style={{
              paddingVertical: space.md,
              borderBottomWidth: i === shownList.length - 1 ? 0 : 1,
              borderBottomColor: colors.stone,
            }}
          >
            <Text style={{ fontFamily: fonts.sansMedium, fontSize: 15, color: colors.ink }}>{h.name || 'Unnamed horse'}</Text>
            <Small>
              {h.yard}
              {h.owner ? ` · ${h.owner}` : ''}
            </Small>
          </View>
        ))}
      </Card>
      <More left={list.length - shown} onPress={more} />
    </>
  );
}
