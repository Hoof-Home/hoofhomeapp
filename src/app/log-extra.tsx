import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { only } from '@/components/guards';
import { type Picks, ServicePicks, howMany, picksTotal } from '@/components/ServicePicks';
import { HorseChip } from '@/components/shared';
import { toast } from '@/components/Toast';
import {
  Button,
  Card,
  Checkbox,
  DateField,
  Empty,
  Field,
  Figure,
  LinkText,
  Row,
  Screen,
  SearchBox,
  Section,
  Small,
  matches,
  styles,
} from '@/components/ui';
import { on } from '@/data/features';
import { goBack } from '@/data/nav';
import { extrasFor, logExtras, unlogExtras } from '@/data/requests';
import { useMe, useStore } from '@/data/store';
import type { DB, Service } from '@/data/types';
import { addDays, money, relativeDay, today } from '@/data/util';
import { colors, space } from '@/theme';

/** With more horses than this there's a box to find them in. */
const MANY = 12;

/**
 * The price list with what this yard does most at the top, out of the last three months, so the usual thing is a tap away.
 * A short list stays as it is.
 */
function usualFirst(db: DB): Service[] {
  if (db.services.length <= 6) return db.services;
  const since = addDays(today(), -90);
  const times = new Map<string, number>();
  for (const r of db.serviceRequests)
    if (r.date >= since && r.status !== 'Cancelled') times.set(r.serviceId, (times.get(r.serviceId) ?? 0) + 1);
  const usual = db.services
    .filter((s) => times.has(s.id))
    .sort((a, b) => times.get(b.id)! - times.get(a.id)!)
    .slice(0, 4);
  return [...usual.map((s) => ({ ...s, category: 'The usual' })), ...db.services.filter((s) => !usual.includes(s))];
}

/**
 * The yard puts an extra down itself, for when somebody asks over a stable door: which horses, what they had, and when.
 * It goes on the owner's next invoice like any they'd asked for in the app, and they're told.
 */
function LogExtra() {
  const { db, mutate } = useStore();
  const me = useMe();
  const given = useLocalSearchParams<{ horse?: string; date?: string }>();
  // Only horses with somebody to bill, so not the yard's own.
  const owners = new Map(db.users.filter((u) => u.role === 'owner').map((u) => [u.id, u]));
  const horses = db.horses.filter((h) => owners.has(h.ownerId)).sort((a, b) => a.name.localeCompare(b.name));
  const [picked, setPicked] = useState(() => horses.filter((h) => h.id === given.horse).map((h) => h.id));
  // From a horse's own page it's for that horse, though there's a link to add others.
  const [others, setOthers] = useState(false);
  const showAll = others || !picked.length || picked[0] !== given.horse;
  const [q, setQ] = useState('');
  const [picks, setPicks] = useState<Picks>({});
  const [date, setDate] = useState(given.date || today());
  const [finished, setFinished] = useState(true);
  const [notes, setNotes] = useState('');

  const t = today();
  const done = date < t || (date === t && finished);
  const chosen = db.services.filter((s) => s.id in picks);
  const count = picked.length * chosen.length;
  const billed = on(db, 'billing');
  const seesPrices = me.role === 'yard';
  const day = relativeDay(date).replace(/^(Today|Tomorrow|Yesterday)$/, (word) => word.toLowerCase());
  // They may have asked in the app as well, or somebody else has logged it: nobody should pay for it twice.
  const already = db.serviceRequests.filter(
    (r) =>
      r.date === date &&
      r.serviceId in picks &&
      picked.includes(r.horseId) &&
      ['Requested', 'Confirmed', 'Done'].includes(r.status),
  );
  const nameFor = (r: (typeof already)[number]) =>
    `${db.services.find((s) => s.id === r.serviceId)?.name} for ${db.horses.find((h) => h.id === r.horseId)?.name}`;

  const save = () => {
    const extras = extrasFor(
      db,
      picked,
      chosen.map((s) => ({ id: s.id, quantity: howMany(picks[s.id]) })),
      { date, notes: notes.trim() || undefined, status: done ? 'Done' : 'Confirmed', loggedBy: me.id },
    );
    mutate((d) => logExtras(d, extras));
    goBack();
    const theirs = [...new Set(extras.map((r) => r.ownerId))].map((id) => owners.get(id)!.name.split(' ')[0]);
    const invoice = theirs.length === 1 ? `${theirs[0]}’s next invoice` : 'their next invoices';
    toast(!done ? `On your list for ${day}` : billed ? `Logged. It’s on ${invoice}` : 'Logged', {
      undo: () => mutate((d) => unlogExtras(d, extras)),
    });
  };

  if (!horses.length || !db.services.length)
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Log an extra' }} />
        <Card>
          {!horses.length ? (
            <Empty
              icon="horse"
              text="Once you’ve a horse owner and their horse on the yard, you can log what they’ve had here."
              action={seesPrices ? { label: 'Add a horse', icon: 'plus', onPress: () => router.push('/horse/edit') } : undefined}
            />
          ) : (
            <Empty
              icon="tag"
              text={
                seesPrices
                  ? 'Put what you charge for on your price list, and it’ll be here to tick.'
                  : 'Nothing’s on the price list yet.'
              }
              action={seesPrices ? { label: 'Open your prices', onPress: () => router.push('/pricing') } : undefined}
            />
          )}
        </Card>
      </Screen>
    );

  const shown = horses.filter((h) => picked.includes(h.id) || (showAll && matches(q, h.name, owners.get(h.ownerId)!.name)));
  /** Two horses with one name are told apart by whose they are. */
  const nameOf = (h: (typeof horses)[number]) =>
    horses.some((x) => x.id !== h.id && x.name === h.name) ? `${h.name} (${owners.get(h.ownerId)!.name.split(' ')[0]})` : h.name;

  return (
    <>
      <Stack.Screen options={{ title: 'Log an extra' }} />
      <Screen
        footer={
          <>
            {already.length > 0 && (
              <Small style={{ color: colors.rose, marginBottom: space.sm }}>
                {`Already down for ${day}: ${[...new Set(already.map(nameFor))].join(', ')}.`}
              </Small>
            )}
            <Row gap={space.lg}>
              <View style={{ flex: 1 }}>
                <Figure size={22}>
                  {seesPrices ? money(picked.length * picksTotal(chosen, picks)) : `${count} ${count === 1 ? 'extra' : 'extras'}`}
                </Figure>
                <Small>
                  {!picked.length
                    ? 'Choose a horse'
                    : !chosen.length
                      ? 'Choose what it had'
                      : [
                          seesPrices && `${count} ${count === 1 ? 'extra' : 'extras'}`,
                          date < t && relativeDay(date),
                          done ? billed && 'on the next invoice' : `on the list for ${day}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                </Small>
              </View>
              <Button icon="check" label={done ? 'Log it' : 'Add to the list'} onPress={save} disabled={!count} />
            </Row>
          </>
        }
      >
        <Section title={showAll ? 'Which horses?' : 'Which horse?'} note={showAll ? 'Pick everyone who had it.' : undefined}>
          {showAll && horses.length > MANY && <SearchBox value={q} onChange={setQ} placeholder="Find a horse or its owner" />}
          <View style={styles.chipWrap} accessibilityLabel="Which horses?">
            {shown.map((h) => (
              <HorseChip
                key={h.id}
                many
                horse={h}
                label={nameOf(h)}
                on={picked.includes(h.id)}
                onPress={() => setPicked((p) => (p.includes(h.id) ? p.filter((x) => x !== h.id) : [...p, h.id]))}
              />
            ))}
          </View>
          {!shown.length && <Small>Nobody matches “{q.trim()}”.</Small>}
          {!showAll && horses.length > 1 && <LinkText icon="plus" label="Add another horse" onPress={() => setOthers(true)} />}
        </Section>
        <DateField label="When?" value={date} onChange={setDate} />
        {date === t && (
          <View style={{ marginTop: -space.sm, marginBottom: space.lg }}>
            <Checkbox label="It’s already done" value={finished} onChange={setFinished} />
          </View>
        )}
        {date > t && <Small style={{ marginBottom: space.lg }}>You’ll tick it off on the day, like any other request.</Small>}
        <Section title="What did they have?" style={{ marginBottom: space.lg }}>
          <ServicePicks services={usualFirst(db)} picks={picks} setPicks={setPicks} countAll hidePrices={!seesPrices} />
        </Section>
        <Field
          label="Note for the owner"
          optional
          multiline
          value={notes}
          onChangeText={setNotes}
          placeholder="e.g. Heavyweight on, it was −4"
        />
      </Screen>
    </>
  );
}

export default only(['yard', 'staff'], LogExtra, 'services');
