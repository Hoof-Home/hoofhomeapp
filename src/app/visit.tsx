import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { MoreMenu } from '@/components/MoreMenu';
import { PictureViewer } from '@/components/PictureViewer';
import { StoredImage } from '@/components/StoredImage';
import { toast } from '@/components/Toast';
import {
  Body,
  Button,
  Card,
  Empty,
  Facts,
  HorseAvatar,
  Icon,
  IconBadge,
  Pill,
  Row,
  Screen,
  Section,
  Small,
  Strong,
  confirm,
  dateInWords,
} from '@/components/ui';
import { pickImage } from '@/data/images';
import { goBack } from '@/data/nav';
import { notifyVisits, visitBackOn } from '@/data/notify';
import { useMe, useStore } from '@/data/store';
import { addDays, formatDate, horseWhere, isYardSide, visitDone } from '@/data/util';
import { colors, radius, space } from '@/theme';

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
        <Empty icon="calendar" text="This visit isn’t in the diary any more." />
      </Screen>
    );

  const isOwner = horse.ownerId === me.id;
  const owner = db.users.find((u) => u.id === horse.ownerId);
  const proof = v.paymentProof;
  const been = visitDone(v);
  const kind = v.kind === 'Other' ? 'Visit' : `${v.kind} visit`;

  const upload = async () => {
    setBusy(true);
    try {
      const image = await pickImage();
      if (!image) return;
      mutate((d) => {
        const x = d.visits.find((y) => y.id === v.id);
        if (x) x.paymentProof = { image, at: new Date().toISOString(), by: me.id };
      });
      toast(`${db.yard.name} can see it’s paid`);
    } finally {
      setBusy(false);
    }
  };
  const takeOffProof = () =>
    confirm(
      'Remove this payment screenshot?',
      () =>
        mutate((d) => {
          const x = d.visits.find((y) => y.id === v.id);
          if (x) x.paymentProof = undefined;
        }),
      'Remove',
    );
  const remove = () =>
    confirm(
      v.yardVisitId ? `Take ${horse.name} off this ${kind.toLowerCase()}?` : `Delete ${horse.name}’s ${kind.toLowerCase()}?`,
      () => {
        const told = !isOwner && !been && owner ? `. ${owner.name.split(' ')[0]} has been told` : '';
        mutate((d) => {
          notifyVisits(d, [v], 'off', me.id);
          d.visits = d.visits.filter((x) => x.id !== v.id);
        });
        goBack(`/horse/${horse.id}`);
        toast(`${v.yardVisitId ? `${horse.name} taken off` : 'Visit deleted'}${told}`, {
          undo: () =>
            mutate((d) => {
              d.visits.push(v);
              visitBackOn(d, [v]);
            }),
        });
      },
      v.yardVisitId ? 'Remove' : 'Delete',
    );

  return (
    <>
      <Stack.Screen
        options={{
          title: kind,
          headerRight:
            isOwner || me.role === 'yard'
              ? () => (
                  <MoreMenu
                    title={kind}
                    label="More for this visit"
                    items={[
                      !v.yardVisitId && {
                        icon: 'edit-2',
                        label: 'Change this visit',
                        hint: 'The day, the time or who’s coming',
                        onPress: () => router.push({ pathname: '/horse/record', params: { type: 'visit', visit: v.id } }),
                      },
                      {
                        icon: 'trash-2',
                        label: v.yardVisitId ? `Take ${horse.name} off this visit` : 'Delete this visit',
                        danger: true,
                        onPress: remove,
                      },
                    ]}
                  />
                )
              : undefined,
        }}
      />
      <Screen>
        <Card onPress={() => router.push(`/horse/${horse.id}`)} label={`Open ${horse.name}`} style={{ marginBottom: space.md }}>
          <Row gap={14}>
            <HorseAvatar name={horse.name} colour={horse.colour} photo={horse.photo} size={50} />
            <View style={{ flex: 1 }}>
              <Strong style={{ fontSize: 17, lineHeight: 23 }}>{horse.name}</Strong>
              <Small>{[horseWhere(db, horse.id), !isOwner && owner?.name].filter(Boolean).join(' · ')}</Small>
            </View>
            <Icon name="chevron-right" color={colors.faint} />
          </Row>
        </Card>

        <Card style={{ paddingVertical: 6, marginBottom: 28 }}>
          <Row style={{ justifyContent: 'space-between', paddingVertical: 10 }}>
            <Strong>{dateInWords(v.date)}</Strong>
            <Pill tone={been ? 'moss' : 'saddle'} label={been ? 'Done' : 'Booked'} />
          </Row>
          <Facts
            rows={
              [
                ['Time', v.time],
                [v.kind === 'Other' ? 'Who' : v.kind, v.practitioner !== v.kind && v.practitioner],
                ['Notes', v.notes],
              ].filter(([, x]) => x) as [string, string][]
            }
          />
        </Card>

        {v.kind === 'Farrier' && (
          <Section title="Paying the farrier">
            <Card>
              {proof ? (
                <>
                  <Row gap={space.md} style={{ marginBottom: space.md }}>
                    <IconBadge name="check" size={38} />
                    <View style={{ flex: 1 }}>
                      <Strong>Paid</Strong>
                      <Small>
                        {isOwner ? 'You' : (owner?.name.split(' ')[0] ?? 'The owner')} uploaded this on{' '}
                        {formatDate(proof.at.slice(0, 10))}
                      </Small>
                    </View>
                  </Row>
                  <Pressable onPress={() => setBig(true)} accessibilityLabel="Payment screenshot" accessibilityRole="imagebutton">
                    <StoredImage
                      uri={proof.image}
                      resizeMode="contain"
                      style={{ width: '100%', height: 260, borderRadius: radius.sm, backgroundColor: colors.oat }}
                    />
                  </Pressable>
                </>
              ) : (
                <Body muted>
                  {isOwner
                    ? `You pay the farrier directly. Upload a screenshot once you have, so ${db.yard.name} knows it’s sorted.`
                    : `${owner?.name.split(' ')[0] ?? 'The owner'} hasn’t uploaded proof of payment yet.`}
                </Body>
              )}
              {isOwner && (
                <Row style={{ marginTop: space.md, flexWrap: 'wrap' }}>
                  <Button
                    small
                    icon="upload"
                    busy={busy}
                    variant={proof ? 'secondary' : 'primary'}
                    label={proof ? 'Replace it' : 'Upload payment screenshot'}
                    onPress={upload}
                  />
                  {proof && <Button small variant="ghost" label="Remove" onPress={takeOffProof} />}
                </Row>
              )}
              {(isOwner || proof) && (
                <Small style={{ marginTop: space.md }}>
                  Only {isOwner ? 'you' : 'the owner'} and the yard team can see it, and it’s deleted by itself on{' '}
                  {formatDate(addDays(v.date, 4))}.
                </Small>
              )}
            </Card>
          </Section>
        )}
      </Screen>
      <PictureViewer
        uri={big ? proof?.image : undefined}
        title="Farrier payment"
        note={proof && `Uploaded ${formatDate(proof.at.slice(0, 10))}`}
        onClose={() => setBig(false)}
      />
    </>
  );
}
