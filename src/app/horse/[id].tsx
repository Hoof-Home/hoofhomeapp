import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { type ArrangedSection, SectionsScreen } from '@/components/Arranged';
import { Tip } from '@/components/help';
import { MoreMenu } from '@/components/MoreMenu';
import { MoveHorse } from '@/components/MoveHorse';
import { PictureViewer } from '@/components/PictureViewer';
import { StoredImage } from '@/components/StoredImage';
import { toast } from '@/components/Toast';
import {
  Body,
  Button,
  Card,
  Checkbox,
  Empty,
  Facts,
  Figure,
  HorseAvatar,
  Icon,
  IconBadge,
  IconButton,
  type IconName,
  LinkText,
  ListItem,
  Pill,
  Row,
  Screen,
  Section,
  Small,
  Strong,
  Tiles,
  confirm,
} from '@/components/ui';
import { useWide } from '@/components/useWide';
import { canAskForExtras } from '@/data/closing';
import { on } from '@/data/features';
import { SMALL, pickImage } from '@/data/images';
import { goBack, upFrom } from '@/data/nav';
import { useMe, useStore } from '@/data/store';
import type { ContactKind, DB, DocKind, Horse, HorseDoc, Visit } from '@/data/types';
import { PAPERWORK, addDays, ageFrom, formatDate, horseBarn, relativeDay, today, visitDone } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

// The visits the profile shows the last date for.
const LAST_SEEN = ['Farrier', 'Dentist', 'Physio', 'Saddle fitter', 'Vaccinations'] as const;

const PEOPLE: { key: ContactKind; label: string; icon: IconName }[] = [
  { key: 'vet', label: 'Vet', icon: 'plus-circle' },
  { key: 'farrier', label: 'Farrier', icon: 'tool' },
  { key: 'physio', label: 'Physio', icon: 'activity' },
  { key: 'dentist', label: 'Dentist', icon: 'smile' },
];

const DOC_LABEL: Record<DocKind, string> = {
  passport: 'Passport',
  vaccination: 'Vaccination record',
  insurance: 'Insurance',
  other: 'Document',
};

const call = (phone: string) => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`);

export default function HorseProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const [viewing, setViewing] = useState<HorseDoc | undefined>();
  const [moving, setMoving] = useState(false);
  const horse = db.horses.find((h) => h.id === id);

  if (!horse) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Horse' }} />
        <Empty icon="heart" text="This horse isn’t on the yard any more." />
      </Screen>
    );
  }

  // Horse owners only ever see their own horses.
  if (me.role === 'owner' && horse.ownerId !== me.id) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Horse' }} />
        <Empty icon="lock" text="You can only see your own horses." />
      </Screen>
    );
  }

  const isOwner = horse.ownerId === me.id;
  const owner = db.users.find((u) => u.id === horse.ownerId);
  const yardSide = me.role !== 'owner';
  const canEdit = isOwner || me.role === 'yard';
  // Yard staff see everything about a horse's care, but not its passport or vaccinations.
  const staff = me.role === 'staff';
  // Horse owners ask the yard for extras (a clip, a bag of feed) straight from their horse.
  const askService = isOwner && me.role === 'owner' && on(db, 'services') && canAskForExtras(me);
  const askCare = isOwner && me.role === 'owner' && on(db, 'requests');
  const t = today();

  const change = (f: (h: Horse, d: DB) => void) =>
    mutate((d) => {
      const h = d.horses.find((x) => x.id === horse.id);
      if (h) f(h, d);
    });
  const edit = (part?: string) =>
    router.push({ pathname: '/horse/edit', params: part ? { id: horse.id, part } : { id: horse.id } });
  const record = (type: string, entry?: string) =>
    router.push({ pathname: '/horse/record', params: entry ? { id: horse.id, type, entry } : { id: horse.id, type } });
  const editLink = (part: string) => (canEdit ? { label: 'Edit', onPress: () => edit(part) } : undefined);

  const setPhoto = async () => {
    const uri = await pickImage('library', SMALL);
    if (uri) change((h) => void (h.photo = uri));
  };
  const clearVet = () => {
    const note = horse.vetCareNote;
    change((h) => {
      h.underVetCare = false;
      h.vetCareNote = undefined;
    });
    toast(`${horse.name} is no longer under vet care`, {
      undo: () =>
        change((h) => {
          h.underVetCare = true;
          h.vetCareNote = note;
        }),
    });
  };
  const remove = () =>
    confirm(
      `Remove ${horse.name}? Their feeding, health and visit records go too. This can’t be undone.`,
      () => {
        mutate((d) => {
          d.horses = d.horses.filter((h) => h.id !== horse.id);
          d.visits = d.visits.filter((v) => v.horseId !== horse.id);
          d.bookings = d.bookings.filter((b) => b.horseId !== horse.id);
        });
        goBack(upFrom('horse', me.role));
        toast(`${horse.name} removed`);
      },
      'Remove',
    );

  const head = (
    <>
      <Tip screen="horse" />
      <Header horse={horse} onPhoto={canEdit ? setPhoto : undefined} />
      <View style={{ marginBottom: space.lg }}>
        <Tiles
          items={
            isOwner && !yardSide
              ? [
                  askCare && {
                    icon: 'sunrise',
                    label: 'Ask for care',
                    onPress: () => router.push({ pathname: '/care-request', params: { horse: horse.id } }),
                  },
                  { icon: 'calendar', label: 'Add a visit', onPress: () => record('visit') },
                  { icon: 'activity', label: 'Log a ride', onPress: () => record('training') },
                  { icon: 'file-plus', label: 'Add a document', onPress: () => record('document') },
                ]
              : [
                  owner?.role === 'owner' &&
                    on(db, 'services') && {
                      icon: 'shopping-bag',
                      label: 'Log an extra',
                      onPress: () => router.push({ pathname: '/log-extra', params: { horse: horse.id } }),
                    },
                  me.role === 'yard' &&
                    owner &&
                    !isOwner &&
                    on(db, 'messages') && {
                      icon: 'message-circle',
                      label: `Message ${owner.name.split(' ')[0]}`,
                      onPress: () => router.push(`/thread/${owner.id}`),
                    },
                  !!owner?.phone &&
                    !isOwner && { icon: 'phone', label: `Call ${owner.name.split(' ')[0]}`, onPress: () => call(owner.phone) },
                  me.role === 'yard' && { icon: 'move', label: 'Move stable', onPress: () => setMoving(true) },
                  me.role === 'yard' && { icon: 'calendar', label: 'Add a visit', onPress: () => record('visit') },
                ]
          }
        />
      </View>

      {horse.underVetCare && (
        <Card tone="rose" style={{ marginBottom: space.lg }}>
          <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
            <Icon name="plus-circle" size={20} color={colors.rose} />
            <View style={{ flex: 1 }}>
              <Strong style={{ color: colors.rose }}>Under vet care</Strong>
              <Body style={{ marginTop: 2 }}>{horse.vetCareNote || 'No details added.'}</Body>
            </View>
          </Row>
          {canEdit && (
            <Row style={{ marginTop: space.md }}>
              <Button small variant="danger" label="All better" onPress={clearVet} />
              <Button small variant="ghost" label="Change the note" onPress={() => edit('vet')} />
            </Row>
          )}
        </Card>
      )}
      {(askService || (canEdit && !horse.underVetCare)) && (
        <Card style={{ paddingVertical: 4, marginBottom: space.lg }}>
          {canEdit && !horse.underVetCare && (
            <ListItem
              title="Mark as under vet care"
              subtitle={yardSide ? 'Flags it to the whole team' : `Flags it to everyone at ${db.yard.name}`}
              left={<IconBadge name="plus-circle" tone="rose" size={38} />}
              onPress={() => edit('vet')}
              last={!askService}
            />
          )}
          {askService && (
            <ListItem
              title="Add a service request"
              subtitle="A clip, extra bedding, holding for the farrier"
              left={<IconBadge name="shopping-bag" size={38} />}
              onPress={() => router.push({ pathname: '/service-request', params: { horse: horse.id } })}
              last
            />
          )}
        </Card>
      )}
    </>
  );

  const stable = db.stables.find((s) => s.id === horse.stableId);
  const paddock = db.paddocks.find((p) => p.id === horse.paddockId);
  const docs = staff ? horse.documents.filter((x) => x.kind !== 'passport' && x.kind !== 'vaccination') : horse.documents;
  const { feeding, tack, worming } = horse;

  const sections: ArrangedSection[] = [
    {
      key: 'quirks',
      title: 'Quirks & needs',
      short: 'Quirks',
      node: (
        <Section title="Quirks & needs" action={editLink('quirks')}>
          <Card tone="saddle">
            <Body muted={!horse.quirks}>
              {horse.quirks || (canEdit ? 'Nothing yet. Add anything the yard team should know.' : 'Nothing noted.')}
            </Body>
          </Card>
        </Section>
      ),
    },
    {
      key: 'feeding',
      title: 'Feeding',
      node: (
        <Section title="Feeding" action={editLink('feeding')}>
          <Card style={{ paddingVertical: 4 }}>
            <Facts
              blanks={canEdit}
              rows={[
                ['Morning', feeding.am],
                ['Evening', feeding.pm],
                [
                  feeding.forage?.length ? feeding.forage.join(' & ') : 'Hay or haylage',
                  feeding.hay || (feeding.forage?.length ? 'Yes' : ''),
                ],
                ['Supplements', feeding.supplements],
                ['Notes', feeding.notes],
              ]}
            />
          </Card>
        </Section>
      ),
    },
    {
      key: 'yard',
      title: 'Stable & turnout',
      node: (
        <Section title="Stable & turnout" action={editLink('yard')}>
          <Card style={{ paddingVertical: 4 }}>
            <Facts
              blanks={canEdit}
              rows={[
                ['Stable', stable ? `${stable.name}, ${stable.block}` : horseBarn(db, horse)],
                ['Livery', horse.livery],
                ['Turnout field', paddock && `${paddock.name}${paddock.notes ? ` (${paddock.notes.toLowerCase()})` : ''}`],
                ['Winter turnout', horse.turnoutWinter],
                ['Summer turnout', horse.turnoutSummer],
                ['Turnout notes', horse.turnout],
                [
                  'Bedding',
                  (horse.bedding ?? []).map((b) => (b === 'Other' && horse.beddingOther ? horse.beddingOther : b)).join(', '),
                ],
              ]}
            />
          </Card>
        </Section>
      ),
    },
    {
      key: 'tack',
      title: 'Tack & rugs',
      short: 'Tack',
      node: (
        <Section title="Tack & rugs" action={editLink('tack')}>
          <Card style={{ paddingVertical: 4 }}>
            <Facts
              blanks={canEdit}
              rows={[
                ['Rugs', tack.rugs],
                ['Rug size', tack.rugSize],
                ['Saddle', tack.saddle],
                ['Bridle', tack.bridle],
                ['Bit', tack.bit],
                ['Boots', tack.boots],
                ['Peg number', tack.peg],
              ]}
            />
          </Card>
        </Section>
      ),
    },
    {
      key: 'visits',
      title: 'Vet, farrier & physio',
      short: 'Visits',
      node: <Visits horse={horse} onAdd={canEdit ? () => record('visit') : undefined} />,
    },
    {
      key: 'lastseen',
      title: 'Last seen',
      place: 'side',
      node: <LastSeen horse={horse} staff={staff} />,
    },
    {
      key: 'vaccinations',
      title: 'Vaccinations',
      node: !staff ? (
        <Section title="Vaccinations" action={canEdit ? { label: 'Add', onPress: () => record('vaccination') } : undefined}>
          <Card style={{ paddingVertical: 4 }}>
            {!horse.vaccinations.length && <Empty icon="shield" text="No vaccinations recorded yet." />}
            {[...horse.vaccinations]
              .sort((a, b) => (a.date < b.date ? 1 : -1))
              .map((v, i, all) => {
                const overdue = !!v.nextDue && v.nextDue < t;
                const soon = !!v.nextDue && !overdue && v.nextDue <= addDays(t, 60);
                return (
                  <ListItem
                    key={v.id}
                    last={i === all.length - 1}
                    title={v.type}
                    subtitle={[`Given ${formatDate(v.date, { weekday: false, year: true })}`, v.vet].filter(Boolean).join(' · ')}
                    onPress={canEdit ? () => record('vaccination', v.id) : undefined}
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
        </Section>
      ) : null,
    },
    {
      key: 'worming',
      title: 'Worming',
      node: (
        <Section title="Worming" action={editLink('worming')}>
          <Card style={{ paddingVertical: 4 }}>
            <Facts
              rows={[
                [
                  'Last wormed',
                  worming?.lastWormed &&
                    [formatDate(worming.lastWormed, { weekday: false, year: true }), worming.wormer].filter(Boolean).join(' · '),
                ],
                [
                  'Egg count',
                  worming?.lastWec
                    ? [worming.wecResult, formatDate(worming.lastWec, { weekday: false, year: true })].filter(Boolean).join(' · ')
                    : worming?.wec && 'On the programme, none recorded yet',
                ],
              ]}
            />
          </Card>
        </Section>
      ),
    },
    {
      key: 'contacts',
      title: 'Contacts',
      place: 'side',
      node: <Contacts horse={horse} onEdit={canEdit ? () => edit('contacts') : undefined} yardSide={yardSide} />,
    },
    {
      key: 'identity',
      title: 'Identity',
      place: 'side',
      node: (
        <Section title="Identity" action={editLink('identity')}>
          <Card style={{ paddingVertical: 4 }}>
            <Facts
              blanks={canEdit}
              rows={[
                ['Breed', horse.breed],
                ['Sex', horse.sex],
                ['Colour', horse.colour],
                ['Markings', horse.markings],
                ['Born', horse.yearOfBirth ? `${horse.yearOfBirth} (${ageFrom(horse.yearOfBirth)} years old)` : ''],
                ['Height', horse.heightHands && `${horse.heightHands}hh`],
                ['Microchip', horse.microchip],
                ...(staff ? [] : ([['Passport no.', horse.passportNumber]] as const)),
              ]}
            />
          </Card>
        </Section>
      ),
    },
    {
      key: 'documents',
      title: staff ? 'Documents' : 'Passport & documents',
      short: 'Documents',
      node:
        !staff || docs.length > 0 ? (
          <Section
            title={staff ? 'Documents' : 'Passport & documents'}
            action={canEdit ? { label: 'Upload', onPress: () => record('document') } : undefined}
          >
            {docs.length === 0 ? (
              <Card>
                <Empty icon="file" text="Photos of the passport, vaccination card and insurance go here." />
              </Card>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -5 }}>
                {docs.map((doc) => (
                  <Document
                    key={doc.id}
                    doc={doc}
                    onPress={doc.image ? () => setViewing(doc) : canEdit ? () => record('document', doc.id) : undefined}
                  />
                ))}
              </View>
            )}
          </Section>
        ) : null,
    },
    {
      key: 'training',
      title: 'Training & exercise',
      short: 'Training',
      node: (
        <Training horse={horse} onAdd={canEdit ? () => record('training') : undefined} onOpen={(x) => record('training', x)} />
      ),
    },
    {
      // Paperwork for a new arrival. Only the yard owner ticks it; the horse's owner sees the dates on their Account page.
      key: 'paperwork',
      title: 'Paperwork',
      place: 'side',
      node: me.role === 'yard' ? <Paperwork horse={horse} /> : null,
    },
  ];

  return (
    <>
      <Stack.Screen
        options={{
          title: horse.name,
          headerRight: canEdit
            ? () => (
                <Row gap={4}>
                  <IconButton name="edit-2" label={`Edit ${horse.name}`} onPress={() => edit()} />
                  <MoreMenu
                    title={horse.name}
                    label={`More for ${horse.name}`}
                    items={[
                      { icon: 'camera', label: horse.photo ? 'Change the photo' : 'Add a photo', onPress: setPhoto },
                      !!horse.photo && {
                        icon: 'image',
                        label: 'Take the photo off',
                        onPress: () => change((h) => void (h.photo = undefined)),
                      },
                      { icon: 'edit-2', label: 'Edit everything', onPress: () => edit() },
                      {
                        icon: 'trash-2',
                        label: isOwner ? 'Remove this horse' : `Remove ${horse.name} from the yard`,
                        danger: true,
                        onPress: remove,
                      },
                    ]}
                  />
                </Row>
              )
            : undefined,
        }}
      />
      <SectionsScreen head={head} screen="horse" sections={sections} />
      {moving && <MoveHorse horseId={horse.id} onClose={() => setMoving(false)} />}
      <PictureViewer
        uri={viewing?.image}
        title={viewing?.title}
        note={viewing && `${DOC_LABEL[viewing.kind]} · ${formatDate(viewing.date, { weekday: false, year: true })}`}
        onClose={() => setViewing(undefined)}
      >
        {canEdit && viewing && (
          <Button
            small
            variant="glass"
            icon="edit-2"
            label="Change or remove"
            onPress={() => {
              const x = viewing.id;
              setViewing(undefined);
              record('document', x);
            }}
          />
        )}
      </PictureViewer>
    </>
  );
}

/** The horse at a glance: photo, show name, age and size, whose it is, livery and stable. */
function Header({ horse, onPhoto }: { horse: Horse; onPhoto?: () => void }) {
  const { db } = useStore();
  const me = useMe();
  const wide = useWide();
  const owner = db.users.find((u) => u.id === horse.ownerId);
  const stable = db.stables.find((s) => s.id === horse.stableId);
  const size = wide ? 104 : 84;
  const photo = <HorseAvatar name={horse.name} colour={horse.colour} photo={horse.photo} size={size} />;
  return (
    <Row gap={space.lg} style={{ marginBottom: space.lg }}>
      {onPhoto ? (
        <Pressable
          onPress={onPhoto}
          accessibilityRole="button"
          accessibilityLabel={horse.photo ? 'Change the photo' : 'Add a photo'}
          style={({ pressed }) => pressed && { opacity: 0.7 }}
        >
          {photo}
          <View
            style={{
              position: 'absolute',
              right: -2,
              bottom: -2,
              width: 30,
              height: 30,
              borderRadius: 15,
              borderWidth: 2.5,
              borderColor: colors.linen,
              backgroundColor: colors.forest,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="camera" size={13} color={colors.cream} />
          </View>
        </Pressable>
      ) : (
        photo
      )}
      <View style={{ flex: 1, gap: 3 }}>
        {!!horse.stableName && (
          <Body style={{ fontFamily: fonts.serifItalic, fontSize: 18, lineHeight: 24 }}>{horse.stableName}</Body>
        )}
        <Small>
          {[
            horse.yearOfBirth ? `${ageFrom(horse.yearOfBirth)} years` : '',
            horse.heightHands && `${horse.heightHands}hh`,
            [horse.colour.toLowerCase(), horse.sex.toLowerCase()].filter(Boolean).join(' '),
          ]
            .filter(Boolean)
            .join(' · ')}
        </Small>
        {me.role !== 'owner' && owner && horse.ownerId !== me.id && (
          <LinkText
            icon="user"
            label={owner.name}
            onPress={() => router.push(`/client/${owner.id}`)}
            style={{ alignSelf: 'flex-start' }}
          />
        )}
        <Row gap={6} style={{ flexWrap: 'wrap', marginTop: 3 }}>
          <Pill tone="moss" label={`${horse.livery} livery`} />
          {(stable || horseBarn(db, horse)) && <Pill label={stable?.name ?? horseBarn(db, horse)!} />}
        </Row>
      </View>
    </Row>
  );
}

/** What's booked, then the last few that have been. */
function Visits({ horse, onAdd }: { horse: Horse; onAdd?: () => void }) {
  const { db } = useStore();
  const [all, setAll] = useState(false);
  const mine = db.visits.filter((v) => v.horseId === horse.id).sort((a, b) => (a.date < b.date ? -1 : 1));
  const booked = mine.filter((v) => !visitDone(v));
  const been = mine.filter(visitDone).reverse();
  const shown = [...booked, ...(all ? been : been.slice(0, 4))];
  const line = (v: Visit) =>
    [
      visitDone(v)
        ? formatDate(v.date, { weekday: false, year: true })
        : `${relativeDay(v.date)}${v.time ? ` at ${v.time}` : ''}`,
      v.notes,
      v.paymentProof && 'Paid ✓',
    ]
      .filter(Boolean)
      .join(' · ');
  return (
    <Section title="Vet, farrier & physio" action={onAdd && { label: 'Add visit', onPress: onAdd }}>
      <Card style={{ paddingVertical: 4 }}>
        {!shown.length && <Empty icon="tool" text="No visits yet." />}
        {shown.map((v, i) => (
          <ListItem
            key={v.id}
            last={i === shown.length - 1 && (all || been.length <= 4)}
            title={v.practitioner && v.practitioner !== v.kind ? `${v.kind} · ${v.practitioner}` : v.kind}
            subtitle={line(v)}
            onPress={() => router.push({ pathname: '/visit', params: { id: v.id } })}
            right={visitDone(v) ? <Pill label="Done" /> : <Pill tone="saddle" label="Booked" />}
          />
        ))}
        {!all && been.length > 4 && (
          <LinkText
            label={`Show all ${mine.length} visits`}
            onPress={() => setAll(true)}
            style={{ alignSelf: 'center', minHeight: 48 }}
          />
        )}
      </Card>
    </Section>
  );
}

/** The last time each kind of visit happened, and the next one booked. */
function LastSeen({ horse, staff }: { horse: Horse; staff: boolean }) {
  const { db } = useStore();
  const t = today();
  const day = (iso: string) => formatDate(iso, { weekday: false, year: true });
  const rows = LAST_SEEN.filter((k) => k !== 'Vaccinations' || !staff).map((k) => {
    const dates =
      k === 'Vaccinations'
        ? horse.vaccinations.map((v) => v.date)
        : db.visits.filter((v) => v.horseId === horse.id && v.kind === k).map((v) => v.date);
    const last = dates
      .filter((d) => d <= t)
      .sort()
      .pop();
    const next = k === 'Vaccinations' ? undefined : dates.filter((d) => d > t).sort()[0];
    return [
      k,
      [last && day(last), next && `${last ? 'next' : 'Next'} ${formatDate(next, { weekday: false })}`]
        .filter(Boolean)
        .join(' · '),
    ] as const;
  });
  return (
    <Section title="Last seen">
      <Card style={{ paddingVertical: 4 }}>
        <Facts blanks rows={rows} />
      </Card>
    </Section>
  );
}

/** Who to ring about this horse: its owner first, then their next of kin, then the people who look after it. */
function Contacts({ horse, onEdit, yardSide }: { horse: Horse; onEdit?: () => void; yardSide: boolean }) {
  const { db } = useStore();
  const me = useMe();
  const owner = db.users.find((u) => u.id === horse.ownerId);
  const kin = owner?.emergency;
  const first = owner?.name.split(' ')[0];
  const phone = (name: string, number?: string) =>
    number ? (
      <IconButton name="phone" size={18} color={colors.saddle} label={`Call ${name}`} onPress={() => call(number)} />
    ) : undefined;
  const known = PEOPLE.filter((p) => horse.contacts?.[p.key]?.name);
  const unknown = PEOPLE.filter((p) => !horse.contacts?.[p.key]?.name).map((p) => p.label.toLowerCase());
  return (
    <Section title="Contacts" action={onEdit && { label: 'Edit', onPress: onEdit }}>
      <Card style={{ paddingVertical: 4, marginBottom: space.md }}>
        <ListItem
          title={owner?.id === me.id ? 'You' : (owner?.name ?? 'Owner')}
          subtitle={[`Emergency contact for ${horse.name}`, owner?.phone].filter(Boolean).join(' · ')}
          left={<IconBadge name="alert-circle" tone="rose" size={38} />}
          onPress={yardSide && owner && owner.id !== me.id ? () => router.push(`/client/${owner.id}`) : undefined}
          side={owner?.id === me.id ? undefined : phone(owner?.name ?? 'the owner', owner?.phone)}
        />
        <ListItem
          last
          title={kin?.name || (owner?.id === me.id ? 'Your next of kin' : `${first ?? 'Owner'}’s next of kin`)}
          subtitle={
            kin?.name
              ? [
                  owner?.id === me.id ? 'Your next of kin' : `${first}’s next of kin`,
                  kin.relation && kin.relation.toLowerCase(),
                  kin.phone,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : 'Not added yet'
          }
          left={<IconBadge name="users" tone="rose" size={38} />}
          onPress={owner?.id === me.id ? () => router.push('/profile') : undefined}
          side={owner?.id === me.id ? undefined : phone(kin?.name || 'next of kin', kin?.phone)}
        />
      </Card>
      <Card style={{ paddingVertical: 4 }}>
        {known.map(({ key, label, icon }, i) => {
          const c = horse.contacts![key]!;
          return (
            <ListItem
              key={key}
              last={i === known.length - 1 && !unknown.length}
              title={c.name}
              subtitle={[label, c.practice, c.phone].filter(Boolean).join(' · ')}
              left={<IconBadge name={icon} size={38} />}
              side={phone(c.name, c.phone)}
            />
          );
        })}
        {unknown.length > 0 && <Small style={{ paddingVertical: 10 }}>Not added yet: {unknown.join(', ')}</Small>}
      </Card>
    </Section>
  );
}

function Document({ doc, onPress }: { doc: HorseDoc; onPress?: () => void }) {
  const wide = useWide();
  return (
    <View style={{ width: wide ? `${100 / 3}%` : '50%', padding: 5 }}>
      <Card onPress={onPress} label={`${doc.title}. ${DOC_LABEL[doc.kind]}`} style={{ padding: 0, overflow: 'hidden' }}>
        {doc.image ? (
          <StoredImage uri={doc.image} style={{ width: '100%', height: 116 }} resizeMode="cover" />
        ) : (
          <View style={{ height: 116, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.oat }}>
            <Icon name="file-text" size={28} color={colors.saddle} />
          </View>
        )}
        <View style={{ padding: 11 }}>
          <Strong numberOfLines={1} style={{ fontSize: 13.5, lineHeight: 19 }}>
            {doc.title}
          </Strong>
          <Small numberOfLines={1} style={{ fontSize: 12, lineHeight: 17 }}>
            {[doc.title === DOC_LABEL[doc.kind] ? '' : DOC_LABEL[doc.kind], formatDate(doc.date, { weekday: false, year: true })]
              .filter(Boolean)
              .join(' · ')}
          </Small>
        </View>
      </Card>
    </View>
  );
}

function Training({ horse, onAdd, onOpen }: { horse: Horse; onAdd?: () => void; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const since = addDays(today(), -7);
  const week = horse.training.filter((x) => x.date >= since);
  const minutes = week.reduce((s, x) => s + x.minutes, 0);
  const list = [...horse.training].sort((a, b) => (a.date < b.date ? 1 : -1));
  const shown = all ? list : list.slice(0, 5);
  const long = minutes >= 60 ? `${Math.floor(minutes / 60)} hr${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;
  return (
    <Section title="Training & exercise" action={onAdd && { label: 'Log a session', onPress: onAdd }}>
      <Card style={{ paddingVertical: 4 }}>
        {!list.length && <Empty icon="activity" text="Log rides, lessons and lunging to keep track of their work." />}
        {list.length > 0 && (
          <Row
            gap={space.md}
            style={{
              paddingVertical: space.md,
              borderBottomWidth: 1,
              borderBottomColor: colors.oat,
              justifyContent: 'space-between',
              alignItems: 'baseline',
            }}
          >
            <Small>Last 7 days</Small>
            <Figure size={20}>
              {week.length ? `${week.length} session${week.length === 1 ? '' : 's'}, ${long}` : 'No work'}
            </Figure>
          </Row>
        )}
        {shown.map((x, i) => (
          <ListItem
            key={x.id}
            last={i === shown.length - 1 && (all || list.length <= 5)}
            title={`${x.type} · ${x.minutes} min`}
            subtitle={[relativeDay(x.date), x.notes].filter(Boolean).join(' · ')}
            onPress={onAdd ? () => onOpen(x.id) : undefined}
          />
        ))}
        {!all && list.length > 5 && (
          <LinkText
            label={`Show all ${list.length} sessions`}
            onPress={() => setAll(true)}
            style={{ alignSelf: 'center', minHeight: 48 }}
          />
        )}
      </Card>
    </Section>
  );
}

function Paperwork({ horse }: { horse: Horse }) {
  const { db, mutate } = useStore();
  const me = useMe();
  // The yard's own horses have no one else to show, and with invoices switched off there's no Account page.
  const shown = on(db, 'billing') && db.users.some((u) => u.id === horse.ownerId && u.role === 'owner');
  return (
    <Section
      title="Paperwork"
      note={shown ? 'Only you can tick these. The owner sees the dates on their Account page.' : 'Only you see this.'}
    >
      <Card style={{ paddingVertical: 8, borderRadius: radius.md }}>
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
                    if (h) h.paperwork = { ...h.paperwork, [key]: v ? { at: today(), by: me.id } : undefined };
                  })
                }
              />
              {done && (
                <Small style={{ marginTop: -6, marginBottom: space.sm, marginLeft: 34 }}>
                  Ticked {formatDate(done.at)}
                  {by ? ` by ${by.name}` : ''}
                </Small>
              )}
            </View>
          );
        })}
      </Card>
    </Section>
  );
}
