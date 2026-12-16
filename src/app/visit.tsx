import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { Body, Button, Card, Empty, Eyebrow, KeyValue, Pill, Row, Screen, Small, Spacer, confirm } from '@/components/ui';
import { pickImage } from '@/data/images';
import { goBack } from '@/data/nav';
import { useMe, useStore } from '@/data/store';
import { addDays, formatDate, isYardSide, relativeDay } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';
import { StoredImage } from '@/components/StoredImage';

/** One vet, farrier or physio visit. For the farrier, horse owners upload proof they've paid. */
export default function VisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const [big, setBig] = useState(false);
  const [busy, setBusy] = useState(false);
  const v = db.visits.find((x) => x.id === id);
  const horse = v && db.horses.find((h) => h.id === v.horseId);

  if (!v || !horse || (!isYardSide(me.role) && horse.ownerId !== me.id))
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Visit' }} />
        <Empty icon="calendar" text="This visit isn't in the diary any more." />
      </Screen>
    );

  const isOwner = horse.ownerId === me.id;
  const owner = db.users.find((u) => u.id === horse.ownerId);
  const farrier = v.kind === 'Farrier';
  const proof = v.paymentProof;
  const deleteOn = addDays(v.date, 4);

  const upload = async () => {
    setBusy(true);
    try {
      const image = await pickImage();
      if (!image) return;
      mutate((d) => {
        const x = d.visits.find((y) => y.id === v.id);
        if (x) x.paymentProof = { image, at: new Date().toISOString(), by: me.id };
      });
    } finally {
      setBusy(false);
    }
  };
  const remove = () =>
    confirm('Remove this payment screenshot?', () =>
      mutate((d) => {
        const x = d.visits.find((y) => y.id === v.id);
        if (x) x.paymentProof = undefined;
      }),
    );

  return (
    <>
      <Stack.Screen options={{ title: `${v.kind} visit` }} />
      <Screen>
        <Card>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.sansBold, fontSize: 17, color: colors.ink }}>
                {v.kind} · {horse.name}
              </Text>
              <Small>
                {relativeDay(v.date)}
                {v.time ? ` at ${v.time}` : ''}
              </Small>
            </View>
            <Pill tone={v.done ? 'moss' : 'saddle'} label={v.done ? 'Done' : 'Booked'} />
          </Row>
          <Spacer h={space.md} />
          <KeyValue label="Date" value={formatDate(v.date, { year: true })} />
          {!!v.practitioner && <KeyValue label={v.kind} value={v.practitioner} />}
          {!isOwner && <KeyValue label="Owner" value={owner?.name} />}
          {!!v.notes && <KeyValue label="Notes" value={v.notes} last />}
        </Card>
        <Spacer h={space.lg} />

        {farrier && (
          <>
            <Eyebrow style={{ marginBottom: space.sm }}>Paying the farrier</Eyebrow>
            <Card>
              {isOwner && (
                <Body muted>
                  You pay the farrier direct. Upload a screenshot of your payment so the yard can see it's been paid.
                </Body>
              )}
              {!isOwner && !proof && (
                <Body muted>{owner?.name.split(' ')[0] ?? 'The owner'} hasn't uploaded proof of payment yet.</Body>
              )}
              {proof && (
                <>
                  <Row style={{ justifyContent: 'space-between', marginTop: isOwner ? space.md : 0 }}>
                    <Pill tone="moss" icon="check" label="Paid" />
                    <Small>Uploaded {formatDate(proof.at.slice(0, 10))}</Small>
                  </Row>
                  <Pressable onPress={() => setBig(true)} accessibilityLabel="Payment screenshot" accessibilityRole="imagebutton">
                    <StoredImage
                      uri={proof.image}
                      resizeMode="contain"
                      style={{
                        width: '100%',
                        height: 260,
                        marginTop: space.md,
                        borderRadius: radius.md,
                        backgroundColor: colors.oat,
                      }}
                    />
                  </Pressable>
                </>
              )}
              {isOwner && (
                <Row style={{ marginTop: space.md, flexWrap: 'wrap' }}>
                  <Button
                    small
                    icon="upload"
                    variant={proof ? 'secondary' : 'primary'}
                    label={busy ? 'Opening…' : proof ? 'Replace screenshot' : 'Upload payment screenshot'}
                    onPress={upload}
                  />
                  {proof && <Button small variant="ghost" label="Remove" onPress={remove} />}
                </Row>
              )}
              <Small style={{ marginTop: space.md }}>
                Screenshots are deleted automatically on {formatDate(deleteOn)}, 4 days after the appointment. Only the horse's
                owner, the yard owner and staff can see it.
              </Small>
            </Card>
            <Spacer h={space.lg} />
          </>
        )}

        <Button variant="secondary" icon="heart" label={`Open ${horse.name}`} onPress={() => router.push(`/horse/${horse.id}`)} />
        {(isOwner || me.role === 'yard') && (
          <>
            {!v.yardVisitId && (
              <>
                <Spacer h={space.md} />
                <Button
                  variant="secondary"
                  icon="edit-2"
                  label="Change this visit"
                  onPress={() => router.push({ pathname: '/horse/record', params: { type: 'visit', visit: v.id } })}
                />
              </>
            )}
            <Spacer h={space.md} />
            <Button
              variant="danger"
              icon="trash-2"
              label={v.yardVisitId ? `Take ${horse.name} off this visit` : 'Delete this visit'}
              onPress={() =>
                confirm(
                  v.yardVisitId ? `Take ${horse.name} off this ${v.kind.toLowerCase()} visit?` : `Delete ${horse.name}'s ${v.kind.toLowerCase()} visit?`,
                  () => {
                    mutate((d) => void (d.visits = d.visits.filter((x) => x.id !== v.id)));
                    goBack();
                  },
                  v.yardVisitId ? 'Remove' : 'Delete',
                )
              }
            />
          </>
        )}
      </Screen>

      <Modal visible={big && !!proof} transparent animationType="fade" onRequestClose={() => setBig(false)}>
        <Pressable
          onPress={() => setBig(false)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.85)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: space.lg,
          }}
        >
          {proof && <StoredImage uri={proof.image} resizeMode="contain" style={{ width: '100%', height: '90%' }} />}
        </Pressable>
      </Modal>
    </>
  );
}
