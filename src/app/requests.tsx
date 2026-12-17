import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { only } from '@/components/guards';
import { Button, Card, Checkbox, Chips, DateField, Empty, Heading, Icon, Pill, Row, Screen, Small } from '@/components/ui';
import { CancelRequest } from '@/components/CancelRequest';
import {
  RequestItem as Item,
  acceptRequest,
  cancelRequest,
  doneRequests,
  requestsOn,
  setRequestDone,
  setYardNote,
  unacceptRequest,
} from '@/data/requests';
import { useMe, useStore } from '@/data/store';
import { formatDate, today } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

function RequestRow({ item }: { item: Item }) {
  const { mutate } = useStore();
  const me = useMe();
  const [note, setNote] = useState(item.note ?? '');
  useEffect(() => setNote(item.note ?? ''), [item.id, item.note]);
  const save = () => {
    if ((item.note ?? '') !== note.trim()) mutate((d) => setYardNote(d, item.id, note));
  };
  return (
    <Card style={{ marginBottom: space.sm }} tone={item.done ? 'moss' : undefined}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: fonts.sansBold,
              fontSize: 15,
              color: colors.ink,
              textDecorationLine: item.done ? 'line-through' : 'none',
            }}
          >
            {item.horse}
          </Text>
          <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: colors.ink, marginTop: 2 }}>{item.what}</Text>
          {!!item.ownerNotes && <Small>“{item.ownerNotes}”</Small>}
          {!!item.where && <Small>{item.where}</Small>}
          <Small>From {item.owner}</Small>
        </View>
        <Pressable
          onPress={() => router.push({ pathname: '/request', params: { id: item.id } })}
          accessibilityLabel={`Details for ${item.horse}`}
          hitSlop={8}
        >
          <Row gap={6}>
            <Pill tone={item.done ? 'moss' : item.notDone ? 'rose' : 'saddle'} label={item.status} />
            <Icon name="chevron-right" size={16} color={colors.faint} />
          </Row>
        </Pressable>
      </Row>
      {(item.pending || (!item.done && !item.notDone)) && (
        <Row style={{ marginTop: space.sm, flexWrap: 'wrap' }}>
          {item.pending ? (
            <Button small icon="thumbs-up" label="Accept" onPress={() => mutate((d) => acceptRequest(d, item.id, me.id))} />
          ) : (
            <Button
              small
              variant="ghost"
              icon="rotate-ccw"
              label="Undo accept"
              onPress={() => mutate((d) => unacceptRequest(d, item.id))}
            />
          )}
          {!item.done && !item.notDone && (
            <CancelRequest onCancel={(reason) => mutate((d) => cancelRequest(d, item.id, reason, me.id))} />
          )}
        </Row>
      )}
      {item.status === 'Cancelled' ? (
        <Small style={{ marginTop: space.sm }}>Cancelled: {item.reason}</Small>
      ) : item.done ? (
        <Row style={{ marginTop: space.sm, justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Small style={{ flex: 1 }}>
            {['Done', item.doneBy && `by ${item.doneBy}`, item.doneAt && new Date(item.doneAt).toTimeString().slice(0, 5)]
              .filter(Boolean)
              .join(' ')}
            {item.invoiced ? ' · on an invoice, so it can’t be undone' : ''}
          </Small>
          {!item.invoiced && (
            <Button
              small
              variant="ghost"
              icon="rotate-ccw"
              label="Undo done"
              onPress={() => mutate((d) => setRequestDone(d, item.id, false, me.id))}
            />
          )}
        </Row>
      ) : (
        <View style={{ marginTop: space.sm }}>
          <Checkbox
            label={item.done ? 'Done' : 'Tick when done'}
            value={item.done}
            onChange={(v) => mutate((d) => setRequestDone(d, item.id, v, me.id))}
          />
        </View>
      )}
      <TextInput
        value={note}
        onChangeText={setNote}
        onBlur={save}
        onSubmitEditing={save}
        placeholder="Yard note, e.g. Tom doing it at 4pm"
        placeholderTextColor={colors.faint}
        accessibilityLabel={`Yard note for ${item.horse}`}
        style={{
          marginTop: space.sm,
          borderWidth: 0.5,
          borderColor: colors.stone,
          borderRadius: radius.md,
          paddingHorizontal: 12,
          paddingVertical: 8,
          fontFamily: fonts.sans,
          fontSize: 14,
          color: colors.ink,
          backgroundColor: colors.paper,
        }}
      />
    </Card>
  );
}

/** The day's owner requests for the yard owner and staff: tick them off and keep private notes. */
function Requests() {
  const { db } = useStore();
  const params = useLocalSearchParams<{ date?: string }>();
  const [date, setDate] = useState(params.date || today());
  const [view, setView] = useState<'By day' | 'Done list'>('By day');
  const items = requestsOn(db, date);
  const left = items.filter((i) => !i.done && !i.notDone).length;
  return (
    <>
      <Stack.Screen options={{ title: 'Owner requests' }} />
      <Screen>
        <Chips options={['By day', 'Done list'] as const} value={view} onChange={setView} />
        {view === 'Done list' ? (
          <DoneList />
        ) : (
          <>
            <DateField label="Day" value={date} onChange={setDate} />
            {items.length > 0 && (
              <Row style={{ marginBottom: space.md }} gap={space.sm}>
                <Pill tone={left ? 'saddle' : 'moss'} label={left ? `${left} to do` : 'All done'} />
                <Small>
                  {items.length} request{items.length === 1 ? '' : 's'} · notes are only seen by the yard and staff
                </Small>
              </Row>
            )}
            {items.length ? (
              items.map((i) => <RequestRow key={i.id} item={i} />)
            ) : (
              <Empty icon="inbox" text="No owner requests for this day." />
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
    return <Empty icon="check-circle" text="Nothing marked done yet. Requests you tick off will be listed here." />;
  const items = all.slice(0, shown);
  return (
    <>
      <Small style={{ marginBottom: space.md }}>
        {all.length} done request{all.length === 1 ? '' : 's'}, newest first.
      </Small>
      {items.map((i, n) => (
        <View key={i.id}>
          {(n === 0 || items[n - 1].date !== i.date) && (
            <Heading style={{ marginTop: n ? space.md : 0, marginBottom: space.sm }}>{formatDate(i.date)}</Heading>
          )}
          <RequestRow item={i} />
        </View>
      ))}
      {all.length > shown && <Button variant="secondary" label="Show more" onPress={() => setShown(shown + 40)} />}
    </>
  );
}

export default only(['yard', 'staff'], Requests);
