import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import { only } from '@/components/guards';
import { HorseJobs, RequestRow } from '@/components/requests';
import { DayStrip, DayTitle } from '@/components/shared';
import { Button, Card, Empty, Heading, Pill, Row, Screen, Segmented, Small } from '@/components/ui';
import { on } from '@/data/features';
import { type RequestItem, doneRequests, openRequests, requestsOn } from '@/data/requests';
import { useMe, useStore } from '@/data/store';
import { formatDate, relativeDay, today } from '@/data/util';
import { space } from '@/theme';

/** A list of requests as one card for each horse, in the order the horses first come up. */
function ByHorse({ items }: { items: RequestItem[] }) {
  const { db } = useStore();
  const me = useMe();
  return [...new Set(items.map((i) => i.horseId))].map((id) => (
    <HorseJobs key={id} db={db} horseId={id}>
      {items
        .filter((i) => i.horseId === id)
        .map((i) => (
          <RequestRow key={i.id} item={i} showDay={false} showPrice={me.role === 'yard'} />
        ))}
    </HorseJobs>
  ));
}

/** The day's owner requests for the yard owner and staff: tick them off and keep private notes. */
function Requests() {
  const { db } = useStore();
  const params = useLocalSearchParams<{ date?: string }>();
  const [date, setDate] = useState(params.date || today());
  const [view, setView] = useState<'day' | 'done'>('day');
  const items = requestsOn(db, date);
  const left = items.filter((i) => !i.done && !i.notDone);
  const answered = items.filter((i) => i.done || i.notDone);
  const marked = useMemo(
    () => openRequests(db).reduce<Record<string, number>>((n, r) => ({ ...n, [r.date]: (n[r.date] ?? 0) + 1 }), {}),
    [db],
  );
  return (
    <>
      <Stack.Screen options={{ title: 'Owner requests' }} />
      <Screen>
        <Segmented
          label="Which requests"
          options={[
            { key: 'day', label: 'By day' },
            { key: 'done', label: 'Done' },
          ]}
          value={view}
          onChange={setView}
        />
        {view === 'done' ? (
          <DoneList />
        ) : (
          <>
            <DayStrip value={date} onChange={setDate} marked={marked} markLabel="to do" />
            <Row style={{ justifyContent: 'space-between', marginTop: space.sm, marginBottom: space.md }}>
              <Row gap={8} style={{ alignItems: 'baseline' }}>
                <Heading>{relativeDay(date)}</Heading>
                {relativeDay(date) !== formatDate(date) && <Small>{formatDate(date)}</Small>}
              </Row>
              {items.length > 0 && (
                <Pill tone={left.length ? 'saddle' : 'moss'} label={left.length ? `${left.length} to do` : 'All done'} />
              )}
            </Row>
            {!items.length && (
              <Card>
                <Empty icon="inbox" text={`No owner requests for ${relativeDay(date) === 'Today' ? 'today' : 'this day'}.`} />
              </Card>
            )}
            <ByHorse items={left} />
            {answered.length > 0 && left.length > 0 && (
              <Heading style={{ marginTop: space.md, marginBottom: space.md, fontSize: 18 }}>Answered</Heading>
            )}
            <ByHorse items={answered} />
            {on(db, 'services') && (
              <Button
                variant="secondary"
                icon="extras"
                label="Log an extra"
                onPress={() => router.push({ pathname: '/log-extra', params: { date } })}
                style={{ marginTop: space.sm }}
              />
            )}
          </>
        )}
      </Screen>
    </>
  );
}

/** Everything marked done, newest day first, so the yard can look back (and undo a tick made by mistake). */
function DoneList() {
  const { db } = useStore();
  const [shown, setShown] = useState(40);
  const all = doneRequests(db);
  if (!all.length)
    return (
      <Card>
        <Empty icon="check-circle" text="Nothing marked done yet. Requests you tick off will be listed here." />
      </Card>
    );
  const items = all.slice(0, shown);
  return (
    <>
      {[...new Set(items.map((i) => i.date))].map((d) => (
        <View key={d} style={{ marginBottom: space.md }}>
          <DayTitle date={d} />
          <ByHorse items={items.filter((i) => i.date === d)} />
        </View>
      ))}
      {all.length > shown && <Button variant="secondary" label="Show more" onPress={() => setShown(shown + 40)} />}
    </>
  );
}

export default only(['yard', 'staff'], Requests);
