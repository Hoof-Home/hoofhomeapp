import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { Button, Card, Empty, KeyValue, Pill, Row, Screen, Small, Spacer, confirm } from '@/components/ui';
import { notifyRequestChanged, notifyRequestOutcome } from '@/data/notify';
import { goBack } from '@/data/nav';
import {
  acceptRequest,
  canUndoDone,
  cancelRequest,
  requestStatusForOwner,
  setRequestDone,
  setYardNote,
  unacceptRequest,
} from '@/data/requests';
import { CancelRequest } from '@/components/CancelRequest';
import { useMe, useStore } from '@/data/store';
import { careLabel, formatDate, horseWhere, isYardSide, relativeDay, withQty } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

const when = (iso?: string) => (iso ? `${formatDate(iso.slice(0, 10))}, ${new Date(iso).toTimeString().slice(0, 5)}` : undefined);

/** One owner request, opened from the diary: what was asked, its status, and Done / Not done for the yard. */
export default function RequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const yardSide = isYardSide(me.role);
  const care = db.careRequests.find((r) => r.id === id);
  const service = db.serviceRequests.find((r) => r.id === id);
  const r = care ?? service;
  const [note, setNote] = useState(r?.yardNote ?? '');
  useEffect(() => setNote(r?.yardNote ?? ''), [r?.id, r?.yardNote]);

  if (!r || (!yardSide && r.ownerId !== me.id))
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Request' }} />
        <Empty icon="inbox" text="This request isn't there any more." />
      </Screen>
    );

  const horse = db.horses.find((h) => h.id === r.horseId);
  const owner = db.users.find((u) => u.id === r.ownerId);
  const first = owner?.name.split(' ')[0] ?? 'the owner';
  const what = care
    ? careLabel(care)
    : withQty(db.services.find((s) => s.id === service!.serviceId)?.name ?? 'Extra service', service!.quantity);
  const raw = care ? care.status : service!.status;
  const status = yardSide ? (raw === 'Sent' || raw === 'Requested' ? 'New' : raw) : requestStatusForOwner(raw);
  const pending = raw === 'Sent' || raw === 'Requested';
  // The owner can change or withdraw their own request until the yard has done it (or billed it).
  const mine = r.ownerId === me.id;
  const open = pending || raw === 'Accepted' || raw === 'Confirmed';
  const billed = !!service?.invoiced;
  const tone = status === 'Done' ? 'moss' : status === 'Not done' || status === 'Cancelled' ? 'rose' : 'saddle';
  const handler = care?.handledBy ? db.users.find((u) => u.id === care.handledBy)?.name : undefined;

  const answer = (s: 'Done' | 'Not done') =>
    mutate((d) => {
      const x = d.careRequests.find((y) => y.id === r.id);
      if (!x) return;
      x.status = s;
      x.handledBy = me.id;
      x.handledAt = new Date().toISOString();
      notifyRequestOutcome(d, x);
    });
  const setService = (s: 'Confirmed' | 'Done') =>
    mutate((d) => {
      const x = d.serviceRequests.find((y) => y.id === r.id);
      if (x) x.status = s;
    });

  return (
    <Screen>
      <Stack.Screen options={{ title: care ? 'Owner request' : 'Service request' }} />
      <Card>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.sansBold, fontSize: 17, color: colors.ink }}>
              {horse?.name ?? 'Horse'} · {relativeDay(r.date)}
            </Text>
            <Text style={{ fontFamily: fonts.sans, fontSize: 15, color: colors.ink, marginTop: 4 }}>{what}</Text>
          </View>
          <Pill tone={tone} label={status} />
        </Row>
        <Spacer h={space.md} />
        <KeyValue label="For" value={formatDate(r.date)} />
        {yardSide && !!horseWhere(db, r.horseId) && <KeyValue label="Stable" value={horseWhere(db, r.horseId)} />}
        {yardSide && <KeyValue label="From" value={owner?.name} />}
        {care && <KeyValue label="Sent" value={when(care.at)} />}
        {service?.notes && <KeyValue label="Notes" value={service.notes} />}
        {r.status === 'Cancelled' && (
          <KeyValue
            label="Cancelled"
            value={[r.reason, yardSide && db.users.find((u) => u.id === r.cancelledBy)?.name].filter(Boolean).join(' · ')}
          />
        )}
        {care?.acceptedBy && (
          <KeyValue label="Accepted by" value={db.users.find((u) => u.id === care.acceptedBy)?.name ?? 'The yard'} />
        )}
        {care && (care.status === 'Done' || care.status === 'Not done') && (
          <KeyValue
            label={care.status === 'Done' ? 'Done by' : 'Marked not done by'}
            value={[handler, when(care.handledAt)].filter(Boolean).join(' · ')}
            last
          />
        )}

        {yardSide && pending && (
          <Row style={{ marginTop: space.md }}>
            <Button icon="thumbs-up" label="Accept" onPress={() => mutate((d) => acceptRequest(d, r.id, me.id))} />
          </Row>
        )}
        {yardSide && (raw === 'Accepted' || raw === 'Confirmed') && (
          <Row style={{ marginTop: space.md }}>
            <Button
              small
              variant="ghost"
              icon="rotate-ccw"
              label="Undo accept"
              onPress={() => mutate((d) => unacceptRequest(d, r.id))}
            />
          </Row>
        )}
        {yardSide && raw === 'Done' && (
          <Row style={{ marginTop: space.md, flexWrap: 'wrap' }}>
            {canUndoDone(db, r.id) ? (
              <Button
                small
                variant="ghost"
                icon="rotate-ccw"
                label="Undo done"
                onPress={() => mutate((d) => setRequestDone(d, r.id, false, me.id))}
              />
            ) : (
              <Small>This is on an invoice, so it can&apos;t be undone.</Small>
            )}
          </Row>
        )}
        {yardSide && care && care.status !== 'Cancelled' && (
          <Row style={{ marginTop: space.md, flexWrap: 'wrap' }}>
            {care.status !== 'Done' && <Button small icon="check" label="Done" onPress={() => answer('Done')} />}
            {care.status !== 'Not done' && (
              <Button
                small
                variant="secondary"
                icon="x"
                label="Not done"
                onPress={() => confirm(`Let ${first} know this wasn't done?`, () => answer('Not done'), 'Not done')}
              />
            )}
            {care.status !== 'Done' && care.status !== 'Not done' && (
              <CancelRequest onCancel={(reason) => mutate((d) => cancelRequest(d, r.id, reason, me.id))} />
            )}
          </Row>
        )}
        {yardSide && service && service.status !== 'Done' && service.status !== 'Cancelled' && (
          <Row style={{ marginTop: space.md, flexWrap: 'wrap' }}>
            <Button small icon="check" label="Mark done" onPress={() => setService('Done')} />
            <CancelRequest onCancel={(reason) => mutate((d) => cancelRequest(d, r.id, reason, me.id))} />
          </Row>
        )}
        {!yardSide && r.status === 'Cancelled' && (
          <Small style={{ marginTop: space.md }}>
            {service
              ? "The yard can't do this one, so you won't be charged. Message them to rebook."
              : "The yard can't do this one. Message them if you need to sort something else."}
          </Small>
        )}
        {!yardSide && pending && (
          <Small style={{ marginTop: space.md }}>Pending: the yard will accept it, then let you know when it&apos;s done.</Small>
        )}
        {!yardSide && (raw === 'Accepted' || raw === 'Confirmed') && (
          <Small style={{ marginTop: space.md }}>The yard has accepted this and will let you know when it&apos;s done.</Small>
        )}
        {mine && open && !billed && (
          <Row style={{ marginTop: space.md, flexWrap: 'wrap' }}>
            <Button
              small
              variant="secondary"
              icon="edit-2"
              label="Change"
              onPress={() => router.push({ pathname: care ? '/care-request' : '/service-request', params: { id: r.id } })}
            />
            <Button
              small
              variant="danger"
              icon="trash-2"
              label="Withdraw"
              onPress={() =>
                confirm(
                  'Withdraw this request? The yard will be told you no longer need it.',
                  () => {
                    mutate((d) => {
                      notifyRequestChanged(d, r, 'withdrawn');
                      d.careRequests = d.careRequests.filter((x) => x.id !== r.id);
                      d.serviceRequests = d.serviceRequests.filter((x) => x.id !== r.id);
                    });
                    goBack();
                  },
                  'Withdraw',
                )
              }
            />
          </Row>
        )}
      </Card>
      {yardSide && (
        <Card style={{ marginTop: space.md }}>
          <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.ink }}>Yard note</Text>
          <Small>Only the yard owner and staff see this.</Small>
          <TextInput
            value={note}
            onChangeText={setNote}
            onBlur={() => (r.yardNote ?? '') !== note.trim() && mutate((d) => setYardNote(d, r.id, note))}
            placeholder="e.g. Tom doing it at 4pm"
            placeholderTextColor={colors.faint}
            accessibilityLabel="Yard note"
            multiline
            style={{
              marginTop: space.sm,
              minHeight: 60,
              borderWidth: 0.5,
              borderColor: colors.stone,
              borderRadius: radius.md,
              padding: 10,
              fontFamily: fonts.sans,
              fontSize: 14,
              color: colors.ink,
              backgroundColor: colors.paper,
            }}
          />
        </Card>
      )}
      <Spacer h={space.md} />
      {horse && (
        <Button variant="secondary" icon="heart" label={`Open ${horse.name}`} onPress={() => router.push(`/horse/${horse.id}`)} />
      )}
    </Screen>
  );
}
