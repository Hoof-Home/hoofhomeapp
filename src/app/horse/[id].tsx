import { Tip } from '@/components/help';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Modal, Platform, Pressable, Text, View } from 'react-native';

import {
  Body,
  Button,
  Card,
  Empty,
  HorseAvatar,
  IconButton,
  Icon,
  KeyValue,
  ListItem,
  Pill,
  Row,
  Screen,
  Section,
  Small,
  Spacer,
  Title,
  confirm,
  Checkbox,
  Eyebrow,
} from '@/components/ui';
import { pickImage } from '@/data/images';
import { useMe, useStore } from '@/data/store';
import { goBack } from '@/data/nav';
import type { ContactKind, DocKind } from '@/data/types';
import { addDays, ageFrom, emergencyLabel, formatDate, horseBarn, PAPERWORK, relativeDay, today } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';
import { on } from '@/data/features';
import { MoveHorse } from '@/components/MoveHorse';
import { Arranged } from '@/components/Arranged';
import { StoredImage } from '@/components/StoredImage';

// The visits the profile shows the last date for.
const LAST_SEEN = ['Farrier', 'Dentist', 'Physio', 'Saddle fitter', 'Vaccinations'] as const;

const CONTACT_KINDS: { key: ContactKind; label: string; icon: 'plus-circle' | 'tool' | 'activity' }[] = [
  { key: 'vet', label: 'Vet', icon: 'plus-circle' },
  { key: 'farrier', label: 'Farrier', icon: 'tool' },
  { key: 'physio', label: 'Physio', icon: 'activity' },
];

const DOC_LABEL: Record<DocKind, string> = {
  passport: 'Passport',
  vaccination: 'Vaccination record',
  insurance: 'Insurance',
  other: 'Document',
};

export default function HorseProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const [viewing, setViewing] = useState<string | undefined>();
  const [moving, setMoving] = useState(false);
  const horse = db.horses.find((h) => h.id === id);

  if (!horse) {
    return (
      <Screen>
        <Tip screen="horse" />
        <Empty text="This horse isn't on the yard any more." />
      </Screen>
    );
  }

  // Horse owners only ever see their own horses.
  if (me.role === 'owner' && horse.ownerId !== me.id) {
    return (
      <Screen>
        <Empty icon="lock" text="You can only see your own horses." />
      </Screen>
    );
  }

  const isOwner = horse.ownerId === me.id;
  const horseOwner = db.users.find((u) => u.id === horse.ownerId);
  const canEdit = isOwner || me.role === 'yard';
  // Horse owners ask the yard for extras (a clip, a bag of feed) straight from their horse.
  const askService = isOwner && me.role === 'owner' && on(db, 'services');
  // Yard staff see everything about a horse's care, but not its passport or vaccinations.
  const staff = me.role === 'staff';
  const docs = staff ? horse.documents.filter((x) => x.kind !== 'passport' && x.kind !== 'vaccination') : horse.documents;
  const owner = db.users.find((u) => u.id === horse.ownerId);
  const stable = db.stables.find((s) => s.id === horse.stableId);
  const paddock = db.paddocks.find((p) => p.id === horse.paddockId);
  const visits = db.visits.filter((v) => v.horseId === horse.id).sort((a, b) => (a.date < b.date ? -1 : 1));
  const upcoming = visits.filter((v) => !v.done);
  const past = visits
    .filter((v) => v.done)
    .reverse()
    .slice(0, 4);
  const t = today();
  const weekAgo = addDays(t, -7);
  const weekMinutes = horse.training.filter((x) => x.date >= weekAgo).reduce((s, x) => s + x.minutes, 0);
  const record = (type: string) => router.push({ pathname: '/horse/record', params: { id: horse.id, type } });

  const setPhoto = async () => {
    const uri = await pickImage();
    if (uri)
      mutate((d) => {
        const h = d.horses.find((x) => x.id === horse.id);
        if (h) h.photo = uri;
      });
  };

  const toggleVet = () =>
    mutate((d) => {
      const h = d.horses.find((x) => x.id === horse.id);
      if (h) h.underVetCare = !h.underVetCare;
    });

  return (
    <>
      <Stack.Screen
        options={{
          title: horse.name,
          headerRight: canEdit
            ? () => <IconButton name="edit-2" onPress={() => router.push(`/horse/edit?id=${horse.id}`)} />
            : undefined,
        }}
      />
      <Screen>
        {/* Header */}
        <View style={{ alignItems: 'center', marginBottom: space.xl }}>
          <Pressable onPress={canEdit ? setPhoto : undefined}>
            <HorseAvatar name={horse.name} colour={horse.colour} photo={horse.photo} size={112} />
            {canEdit && (
              <View
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: 0,
                  backgroundColor: colors.forest,
                  borderRadius: 16,
                  padding: 7,
                }}
              >
                <Icon name="camera" size={14} color={colors.cream} />
              </View>
            )}
          </Pressable>
          <Spacer h={space.md} />
          <Title>{horse.name}</Title>
          {!!horse.stableName && (
            <Body muted style={{ fontFamily: fonts.serifItalic, fontSize: 18 }}>
              {horse.stableName}
            </Body>
          )}
          <Small style={{ marginTop: 4 }}>
            {[`${ageFrom(horse.yearOfBirth)} yrs`, `${horse.heightHands}hh`, horse.colour, horse.sex].join(' · ')}
          </Small>
          <Row style={{ marginTop: space.md, flexWrap: 'wrap', justifyContent: 'center' }} gap={6}>
            <Pill tone="moss" label={`${horse.livery} livery`} />
            {(stable || horseBarn(db, horse)) && (
              <Pill label={stable ? `${stable.block} · ${stable.name}` : horseBarn(db, horse)!} />
            )}
            {horse.underVetCare && <Pill tone="rose" icon="plus-circle" label="Under vet care" />}
          </Row>
          {me.role === 'yard' && (
            <Row style={{ marginTop: space.md, flexWrap: 'wrap', justifyContent: 'center' }} gap={space.sm}>
              <Button small variant="secondary" icon="move" label="Move barn / stable" onPress={() => setMoving(true)} />
              {owner && on(db, 'messages') && (
                <Button
                  small
                  variant="secondary"
                  icon="message-circle"
                  label={`Message ${owner.name.split(' ')[0]}`}
                  onPress={() => router.push(`/thread/${owner.id}`)}
                />
              )}
            </Row>
          )}
        </View>
        {moving && <MoveHorse horseId={horse.id} onClose={() => setMoving(false)} />}

        {/* Paperwork for a new arrival: only the yard owner sees and ticks it. */}
        {me.role === 'yard' && (
          <Card style={{ marginBottom: space.xl }}>
            <Eyebrow style={{ marginBottom: space.sm }}>Paperwork</Eyebrow>
            {PAPERWORK.map(([key, label]) => {
              const done = horse.paperwork?.[key];
              const by = done && db.users.find((u) => u.id === done.by);
              return (
                <View key={key}>
                  <Checkbox
                    label={label}
                    value={!!done}
                    onChange={(v) =>
                      mutate((d) => {
                        const h = d.horses.find((x) => x.id === horse.id);
                        if (!h) return;
                        h.paperwork = { ...h.paperwork, [key]: v ? { at: today(), by: me.id } : undefined };
                      })
                    }
                  />
                  {done && (
                    <Small style={{ marginTop: -6, marginBottom: space.sm, marginLeft: 32 }}>
                      Ticked {formatDate(done.at)}
                      {by ? ` by ${by.name}` : ''}
                    </Small>
                  )}
                </View>
              );
            })}
          </Card>
        )}

        {/* Vet care */}
        {horse.underVetCare ? (
          <Card tone="rose" style={{ marginBottom: askService ? space.md : space.xl }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.rose }}>Under vet care</Text>
                <Body style={{ marginTop: 4 }}>{horse.vetCareNote || 'No details added.'}</Body>
              </View>
              {canEdit && <Button small variant="danger" label="Clear" onPress={toggleVet} />}
            </Row>
          </Card>
        ) : (
          canEdit && (
            <Button
              variant="secondary"
              icon="plus-circle"
              label="Mark as under vet care"
              onPress={() => router.push(`/horse/edit?id=${horse.id}&vet=1`)}
              style={{ marginBottom: askService ? space.md : space.xl }}
            />
          )
        )}
        {askService && (
          <Button
            variant="secondary"
            icon="shopping-bag"
            label="Add a service request"
            onPress={() => router.push({ pathname: '/service-request', params: { horse: horse.id } })}
            style={{ marginBottom: space.xl }}
          />
        )}

        <Arranged
          screen="horse"
          canArrange={me.role === 'yard' || staff}
          sections={[
            {
              key: 'quirks',
              title: 'Quirks & needs',
              node: (
                <Section title="Quirks & needs">
                  <Card tone="saddle">
                    <Body>{horse.quirks || 'Nothing noted yet — add anything the yard team should know.'}</Body>
                  </Card>
                </Section>
              ),
            },
            {
              key: 'identity',
              title: 'Identity',
              node: (
                <Section title="Identity">
                  <Card style={{ paddingVertical: 4 }}>
                    <KeyValue label="Breed" value={horse.breed} />
                    <KeyValue label="Sex" value={horse.sex} />
                    <KeyValue label="Colour" value={horse.colour} />
                    <KeyValue label="Markings" value={horse.markings} />
                    <KeyValue label="Born" value={`${horse.yearOfBirth} (${ageFrom(horse.yearOfBirth)} yrs)`} />
                    <KeyValue label="Height" value={`${horse.heightHands} hh`} />
                    <KeyValue label="Microchip" value={horse.microchip} last={staff} />
                    {!staff && <KeyValue label="Passport no." value={horse.passportNumber} last />}
                  </Card>
                </Section>
              ),
            },
            {
              key: 'yard',
              title: 'At the yard',
              node: (
                <Section title="At the yard">
                  <Card style={{ paddingVertical: 4 }}>
                    <KeyValue label="Livery" value={horse.livery} />
                    <KeyValue label="Barn" value={horseBarn(db, horse)} />
                    <KeyValue label="Stable" value={stable?.name} />
                    <KeyValue
                      label="Turnout field"
                      value={paddock ? `${paddock.name}${paddock.notes ? ` · ${paddock.notes}` : ''}` : undefined}
                    />
                    <KeyValue label="Winter turnout" value={horse.turnoutWinter} />
                    <KeyValue label="Summer turnout" value={horse.turnoutSummer} />
                    {!!horse.turnout && <KeyValue label="Turnout notes" value={horse.turnout} />}
                    <KeyValue
                      label="Bedding"
                      value={(horse.bedding ?? [])
                        .map((b) => (b === 'Other' && horse.beddingOther ? horse.beddingOther : b))
                        .join(', ')}
                      last
                    />
                  </Card>
                </Section>
              ),
            },
            {
              key: 'feeding',
              title: 'Feeding',
              node: (
                <Section title="Feeding">
                  <Card style={{ paddingVertical: 4 }}>
                    <KeyValue label="Morning" value={horse.feeding.am} />
                    <KeyValue label="Evening" value={horse.feeding.pm} />
                    <KeyValue
                      label={horse.feeding.forage?.length ? horse.feeding.forage.join(' & ') : 'Hay / haylage'}
                      value={horse.feeding.hay || (horse.feeding.forage?.length ? 'Yes' : '')}
                    />
                    <KeyValue label="Supplements" value={horse.feeding.supplements} />
                    <KeyValue label="Notes" value={horse.feeding.notes} last />
                  </Card>
                </Section>
              ),
            },
            {
              key: 'worming',
              title: 'Worming',
              node: (
                <Section title="Worming">
                  <Card style={{ paddingVertical: 4 }}>
                    <KeyValue label="WEC programme" value={horse.worming?.wec ? 'Yes' : 'No'} />
                    {horse.worming?.wec && (
                      <KeyValue
                        label="Last WEC"
                        value={
                          horse.worming.lastWec
                            ? `${formatDate(horse.worming.lastWec, { year: true })}${horse.worming.wecResult ? ` · ${horse.worming.wecResult}` : ''}`
                            : undefined
                        }
                      />
                    )}
                    <KeyValue
                      label="Last wormed"
                      value={horse.worming?.lastWormed ? formatDate(horse.worming.lastWormed, { year: true }) : undefined}
                    />
                    <KeyValue label="Wormer used" value={horse.worming?.wormer} last />
                  </Card>
                </Section>
              ),
            },
            {
              key: 'tack',
              title: 'Tack & rugs',
              node: (
                <Section title="Tack & rugs">
                  <Card style={{ paddingVertical: 4 }}>
                    <KeyValue label="Saddle" value={horse.tack.saddle} />
                    <KeyValue label="Bridle" value={horse.tack.bridle} />
                    <KeyValue label="Bit" value={horse.tack.bit} />
                    <KeyValue label="Rugs" value={horse.tack.rugs} />
                    <KeyValue label="Boots" value={horse.tack.boots} />
                    <KeyValue label="Peg number" value={horse.tack.peg} last />
                  </Card>
                </Section>
              ),
            },
            {
              key: 'contacts',
              title: 'Contacts',
              node: (
                <Section
                  title="Contacts"
                  action={
                    canEdit ? { label: 'Edit', onPress: () => router.push(`/horse/edit?id=${horse.id}&contacts=1`) } : undefined
                  }
                >
                  <Card style={{ paddingVertical: 0, marginBottom: space.sm }}>
                    {[
                      // A horse's emergency contact is its owner; if they can't be reached, the owner's next of kin.
                      {
                        key: 'horse',
                        title: 'Emergency contact for ' + horse.name,
                        e: horseOwner ? { name: horseOwner.name, phone: horseOwner.phone, relation: 'Owner' } : undefined,
                        extra: '',
                      },
                      {
                        key: 'owner',
                        title: `${horseOwner?.name.split(' ')[0] ?? 'Owner'}'s next of kin`,
                        e: horseOwner?.emergency,
                        extra: '',
                      },
                    ].map(({ key, title, e, extra }, i) => {
                      const call = e?.phone ? () => Linking.openURL(`tel:${e.phone.replace(/[^\d+]/g, '')}`) : undefined;
                      return (
                        <ListItem
                          key={key}
                          last={i === 1}
                          title={title}
                          subtitle={[emergencyLabel(e), extra].filter(Boolean).join(' · ') || 'Not added yet'}
                          left={
                            <View
                              style={{
                                width: 36,
                                height: 36,
                                borderRadius: 18,
                                backgroundColor: colors.roseSoft,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Icon name="alert-circle" size={17} color={colors.rose} />
                            </View>
                          }
                          onPress={call}
                          right={call ? <Icon name="phone" size={18} color={colors.saddle} /> : undefined}
                        />
                      );
                    })}
                  </Card>
                  <Card style={{ paddingVertical: 0 }}>
                    {CONTACT_KINDS.map(({ key, label, icon }, i) => {
                      const c = horse.contacts?.[key];
                      const call = c?.phone ? () => Linking.openURL(`tel:${c.phone.replace(/[^\d+]/g, '')}`) : undefined;
                      return (
                        <ListItem
                          key={key}
                          last={i === CONTACT_KINDS.length - 1}
                          title={c?.name ? `${label} · ${c.name}` : label}
                          subtitle={
                            c?.name ? [c.practice, c.phone].filter(Boolean).join(' · ') || 'No number yet' : 'Not added yet'
                          }
                          left={
                            <View
                              style={{
                                width: 36,
                                height: 36,
                                borderRadius: 18,
                                backgroundColor: colors.oat,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Icon name={icon} size={17} color={colors.forest} />
                            </View>
                          }
                          onPress={call}
                          right={call ? <Icon name="phone" size={18} color={colors.saddle} /> : undefined}
                        />
                      );
                    })}
                  </Card>
                  {Platform.OS === 'web' && <Small style={{ marginTop: 6 }}>Tap a number to call it on your phone.</Small>}
                </Section>
              ),
            },
            {
              key: 'visits',
              title: 'Vet, farrier & physio',
              node: (
                <Section
                  title="Vet, farrier & physio"
                  action={canEdit ? { label: 'Add visit', onPress: () => record('visit') } : undefined}
                >
                  {visits.length === 0 ? (
                    <Empty icon="tool" text="No visits booked." />
                  ) : (
                    <Card style={{ paddingVertical: 0 }}>
                      {[...upcoming, ...past].map((v, i, arr) => (
                        <ListItem
                          key={v.id}
                          last={i === arr.length - 1}
                          title={`${v.kind} · ${v.practitioner}`}
                          subtitle={`${v.done ? formatDate(v.date, { year: true }) : relativeDay(v.date)}${v.time ? ` at ${v.time}` : ''}${v.notes ? ` — ${v.notes}` : ''}${v.paymentProof ? ' · Paid ✓' : ''}`}
                          onPress={() => router.push({ pathname: '/visit', params: { id: v.id } })}
                          right={
                            v.done ? (
                              <Pill label="Done" />
                            ) : canEdit ? (
                              <Button
                                small
                                variant="secondary"
                                label="Done"
                                onPress={() =>
                                  mutate((d) => {
                                    const x = d.visits.find((y) => y.id === v.id);
                                    if (x) x.done = true;
                                  })
                                }
                              />
                            ) : (
                              <Pill tone="saddle" label="Booked" />
                            )
                          }
                        />
                      ))}
                    </Card>
                  )}
                </Section>
              ),
            },
            {
              key: 'lastseen',
              title: 'Last seen',
              node: (
                <Section
                  title="Last seen"
                  action={canEdit ? { label: 'Add a visit', onPress: () => record('visit') } : undefined}
                >
                  <Card style={{ paddingVertical: 4 }}>
                    {LAST_SEEN.filter((k) => k !== 'Vaccinations' || !staff).map((k, i, all) => {
                      // The latest date it happened (on or before today), and the next one booked.
                      let last: string | undefined;
                      let next: string | undefined;
                      if (k === 'Vaccinations') {
                        last = horse.vaccinations
                          .map((v) => v.date)
                          .filter((d) => d <= t)
                          .sort()
                          .pop();
                      } else {
                        const mine = db.visits.filter((v) => v.horseId === horse.id && v.kind === k);
                        last = mine
                          .map((v) => v.date)
                          .filter((d) => d <= t)
                          .sort()
                          .pop();
                        next = mine
                          .map((v) => v.date)
                          .filter((d) => d > t)
                          .sort()[0];
                      }
                      return (
                        <KeyValue
                          key={k}
                          label={k}
                          value={[
                            last ? formatDate(last, { weekday: false, year: true }) : 'Not recorded',
                            next ? `next ${formatDate(next, { weekday: false })}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          last={i === all.length - 1}
                        />
                      );
                    })}
                  </Card>
                </Section>
              ),
            },
            {
              key: 'vaccinations',
              title: 'Vaccinations',
              node: !staff ? (
                <Section
                  title="Vaccinations"
                  action={canEdit ? { label: 'Add', onPress: () => record('vaccination') } : undefined}
                >
                  {horse.vaccinations.length === 0 ? (
                    <Empty icon="shield" text="No vaccinations recorded." />
                  ) : (
                    <Card style={{ paddingVertical: 0 }}>
                      {horse.vaccinations.map((v, i) => {
                        const overdue = !!v.nextDue && v.nextDue < t;
                        const soon = !!v.nextDue && !overdue && v.nextDue <= addDays(t, 60);
                        return (
                          <ListItem
                            key={v.id}
                            last={i === horse.vaccinations.length - 1}
                            title={v.type}
                            subtitle={`Given ${formatDate(v.date, { year: true })}${v.vet ? ` · ${v.vet}` : ''}`}
                            right={
                              v.nextDue ? (
                                <Pill
                                  tone={overdue ? 'rose' : soon ? 'saddle' : 'moss'}
                                  label={overdue ? 'Overdue' : `Due ${formatDate(v.nextDue, { weekday: false, year: true })}`}
                                />
                              ) : undefined
                            }
                          />
                        );
                      })}
                    </Card>
                  )}
                </Section>
              ) : null,
            },
            {
              key: 'documents',
              title: 'Passport & documents',
              node:
                !staff || docs.length > 0 ? (
                  <Section
                    title={staff ? 'Documents' : 'Passport & documents'}
                    action={canEdit ? { label: 'Upload', onPress: () => record('document') } : undefined}
                  >
                    {docs.length === 0 ? (
                      <Empty icon="file" text="Add photos of the passport, vaccination card and insurance." />
                    ) : (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                        {docs.map((doc) => (
                          <Pressable
                            key={doc.id}
                            onPress={() => doc.image && setViewing(doc.image)}
                            style={{
                              width: '48%',
                              backgroundColor: colors.paper,
                              borderRadius: radius.md,
                              borderWidth: 0.5,
                              borderColor: colors.stone,
                              overflow: 'hidden',
                            }}
                          >
                            {doc.image ? (
                              <StoredImage uri={doc.image} style={{ width: '100%', height: 110 }} resizeMode="cover" />
                            ) : (
                              <View
                                style={{
                                  height: 110,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  backgroundColor: colors.oat,
                                }}
                              >
                                <Icon name="file-text" size={28} color={colors.faint} />
                              </View>
                            )}
                            <View style={{ padding: space.sm }}>
                              <Text style={{ fontFamily: fonts.sansMedium, fontSize: 13, color: colors.ink }} numberOfLines={1}>
                                {doc.title}
                              </Text>
                              <Small>
                                {DOC_LABEL[doc.kind]} · {formatDate(doc.date, { weekday: false, year: true })}
                              </Small>
                            </View>
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </Section>
                ) : null,
            },
            {
              key: 'training',
              title: 'Training & exercise',
              node: (
                <Section
                  title="Training & exercise"
                  action={canEdit ? { label: 'Log session', onPress: () => record('training') } : undefined}
                >
                  {horse.training.length === 0 ? (
                    <Empty icon="activity" text="Log rides, lessons and lunging to keep track of work." />
                  ) : (
                    <Card style={{ paddingVertical: 0 }}>
                      <View style={{ paddingVertical: space.md, borderBottomWidth: 0.5, borderBottomColor: colors.stone }}>
                        <Small>Last 7 days</Small>
                        <Text style={{ fontFamily: fonts.serif, fontSize: 26, color: colors.forest }}>
                          {horse.training.filter((x) => x.date >= weekAgo).length} sessions · {Math.round(weekMinutes / 6) / 10}{' '}
                          hrs
                        </Text>
                      </View>
                      {[...horse.training]
                        .sort((a, b) => (a.date < b.date ? 1 : -1))
                        .slice(0, 6)
                        .map((x, i, arr) => (
                          <ListItem
                            key={x.id}
                            last={i === arr.length - 1}
                            title={`${x.type} · ${x.minutes} min`}
                            subtitle={`${relativeDay(x.date)}${x.notes ? ` — ${x.notes}` : ''}`}
                          />
                        ))}
                    </Card>
                  )}
                </Section>
              ),
            },
            {
              key: 'owner',
              title: 'Owner',
              node:
                (me.role === 'yard' || staff) && owner ? (
                  <Section title="Owner">
                    <Card style={{ paddingVertical: 0 }}>
                      <ListItem
                        title={owner.name}
                        subtitle={[owner.phone, owner.email].filter(Boolean).join(' · ')}
                        onPress={() => router.push(`/client/${owner.id}`)}
                      />
                      <ListItem
                        last
                        title="Owner's next of kin"
                        subtitle={emergencyLabel(owner.emergency, owner.emergencyContact) || 'Not given'}
                      />
                    </Card>
                  </Section>
                ) : null,
            },
          ]}
        />

        {isOwner && (
          <Button
            variant="danger"
            label="Remove this horse"
            onPress={() =>
              confirm(
                `Remove ${horse.name} and all their records?`,
                () => {
                  mutate((d) => {
                    d.horses = d.horses.filter((h) => h.id !== horse.id);
                    d.visits = d.visits.filter((v) => v.horseId !== horse.id);
                    d.bookings = d.bookings.filter((b) => b.horseId !== horse.id);
                  });
                  goBack();
                },
                'Remove',
              )
            }
          />
        )}
      </Screen>

      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(undefined)}>
        <Pressable
          onPress={() => setViewing(undefined)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(20,28,20,0.92)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: space.lg,
          }}
        >
          {viewing && <StoredImage uri={viewing} style={{ width: '100%', height: '80%' }} resizeMode="contain" />}
          <Small style={{ color: colors.cream, marginTop: space.md }}>Tap to close</Small>
        </Pressable>
      </Modal>
    </>
  );
}
