import { Stack, router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { RequestButtons } from '@/components/requests';
import { toast } from '@/components/Toast';
import {
  Body,
  Button,
  Card,
  Empty,
  Facts,
  Heading,
  HorseAvatar,
  Icon,
  Pill,
  Row,
  Screen,
  Small,
  Spacer,
  Strong,
  confirm,
} from '@/components/ui';
import { canAskForExtras } from '@/data/closing';
import { goBack } from '@/data/nav';
import { notifyRequestChanged } from '@/data/notify';
import { requestStatusForOwner, requestsById } from '@/data/requests';
import { useMe, useStore } from '@/data/store';
import { careLabel, formatDate, horseWhere, isYardSide, money, relativeDay, withQty } from '@/data/util';
import { colors, radius, space } from '@/theme';

const when = (iso?: string) => (iso ? `${formatDate(iso.slice(0, 10))}, ${new Date(iso).toTimeString().slice(0, 5)}` : undefined);

/** One owner request: what was asked, where it's got to, and what each side can do about it. */
export default function RequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const yardSide = isYardSide(me.role);
  const care = db.careRequests.find((r) => r.id === id);
  const service = db.serviceRequests.find((r) => r.id === id);
  const r = care ?? service;

  if (!r || (!yardSide && r.ownerId !== me.id))
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Request' }} />
        <Empty icon="inbox" text="This request isn’t there any more." />
      </Screen>
    );

  const horse = db.horses.find((h) => h.id === r.horseId);
  const owner = db.users.find((u) => u.id === r.ownerId);
  const priced = db.services.find((s) => s.id === service?.serviceId);
  const what = care ? careLabel(care) : withQty(priced?.name ?? 'Extra service', service!.quantity);
  const raw = care ? care.status : service!.status;
  const status = yardSide ? (raw === 'Sent' || raw === 'Requested' ? 'New' : raw) : requestStatusForOwner(raw);
  const pending = raw === 'Sent' || raw === 'Requested';
  const accepted = raw === 'Accepted' || raw === 'Confirmed';
  // The owner can change or withdraw their own request until the yard has done it (or billed it).
  const mine = r.ownerId === me.id;
  const open = pending || accepted;
  const billed = !!service?.invoiced;
  // Put down by the yard, not asked for in the app: nothing was sent or accepted.
  const logged = service?.loggedBy;
  const tone =
    status === 'Done' || (!yardSide && accepted) ? 'moss' : raw === 'Not done' || raw === 'Cancelled' ? 'rose' : 'saddle';
  const name = (uid?: string) => db.users.find((u) => u.id === uid)?.name;
  // The yard's buttons work from the same item as the lists do. Switched-off features have none.
  const item = yardSide ? requestsById(db, [r.id])[0] : undefined;

  const withdraw = () =>
    confirm(
      'Withdraw this request? The yard will be told you no longer need it.',
      () => {
        mutate((d) => {
          notifyRequestChanged(d, r, 'withdrawn');
          d.careRequests = d.careRequests.filter((x) => x.id !== r.id);
          d.serviceRequests = d.serviceRequests.filter((x) => x.id !== r.id);
        });
        goBack();
        toast('Request withdrawn');
      },
      'Withdraw',
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: logged ? 'Extra' : yardSide ? 'Owner request' : 'Your request' }} />
      <Card style={{ marginBottom: space.md }}>
        <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
          <HorseAvatar name={horse?.name ?? '?'} colour={horse?.colour ?? 'Bay'} photo={horse?.photo} size={52} />
          <View style={{ flex: 1 }}>
            <Heading>{what}</Heading>
            <Body muted>
              {horse?.name ?? 'Horse'} · {relativeDay(r.date)}
            </Body>
          </View>
          <Pill tone={tone} label={status} />
        </Row>

        {raw === 'Cancelled' || raw === 'Not done' ? (
          <Row
            style={{
              marginTop: space.lg,
              padding: 12,
              borderRadius: radius.sm,
              backgroundColor: colors.roseSoft,
              alignItems: 'flex-start',
            }}
          >
            <Icon name="info" size={17} color={colors.rose} />
            <View style={{ flex: 1 }}>
              <Strong>{raw === 'Not done' ? 'This wasn’t done' : r.reason ? `“${r.reason}”` : 'Cancelled by the yard'}</Strong>
              {!yardSide && (
                <Small style={{ color: colors.ink }}>
                  {service ? 'You won’t be charged. ' : ''}Message the yard if you’d like to sort something else.
                </Small>
              )}
            </View>
          </Row>
        ) : logged ? (
          !yardSide && (
            <Small style={{ marginTop: space.md }}>
              {`${name(logged)?.split(' ')[0] ?? 'The yard'} added this for you. If it doesn’t look right, message the yard.`}
            </Small>
          )
        ) : (
          <Steps
            now={pending ? 0 : accepted ? 1 : 2}
            steps={[
              { label: 'Sent', note: care ? when(care.at)?.split(', ')[0] : undefined },
              { label: 'Accepted', note: name(care?.acceptedBy)?.split(' ')[0] },
              { label: 'Done', note: name(care?.handledBy)?.split(' ')[0] },
            ]}
          />
        )}

        {item && <RequestButtons item={item} />}
        {!yardSide && open && !logged && (
          <Small style={{ marginTop: space.md }}>
            {pending
              ? 'The yard will accept it, then let you know when it’s done.'
              : 'The yard has this in hand and will let you know when it’s done.'}
          </Small>
        )}
        {mine && open && !billed && (
          <Row style={{ marginTop: space.md }}>
            {(care || canAskForExtras(me)) && (
              <Button
                small
                variant="secondary"
                icon="edit-2"
                label="Change"
                onPress={() => router.push({ pathname: care ? '/care-request' : '/service-request', params: { id: r.id } })}
                style={{ flex: 1 }}
              />
            )}
            <Button small variant="danger" label="Withdraw" onPress={withdraw} style={{ flex: 1 }} />
          </Row>
        )}
      </Card>

      <Card style={{ marginBottom: space.md, paddingVertical: 6 }}>
        <Facts
          rows={[
            ['For', formatDate(r.date, { year: true })],
            ['Stable', yardSide && horseWhere(db, r.horseId)],
            [logged ? 'Owner' : 'From', yardSide && owner?.name],
            ['Added by', !!logged && (name(logged) ?? 'The yard')],
            ['Sent', when(care?.at)],
            ['Notes', service?.notes],
            [
              'Price',
              me.role !== 'staff' &&
                !!priced &&
                raw !== 'Cancelled' &&
                raw !== 'Not done' &&
                money(priced.price * (service!.quantity ?? 1)),
            ],
            ['Accepted by', !!care?.acceptedBy && (name(care.acceptedBy) ?? 'The yard')],
            [
              raw === 'Not done' ? 'Marked by' : 'Done by',
              !!care?.handledBy && [name(care.handledBy), when(care.handledAt)].filter(Boolean).join(' · '),
            ],
            ['Cancelled by', yardSide && raw === 'Cancelled' && name(r.cancelledBy)],
          ]}
        />
      </Card>
      <Spacer h={space.xs} />
      {horse && (
        <Button variant="secondary" icon="horse" label={`Open ${horse.name}`} onPress={() => router.push(`/horse/${horse.id}`)} />
      )}
    </Screen>
  );
}

/** Where something has got to: a dot for each step, filled in as it goes. */
function Steps({ steps, now }: { steps: { label: string; note?: string }[]; now: number }) {
  return (
    <View
      style={{ flexDirection: 'row', marginTop: space.lg }}
      accessibilityRole="text"
      accessibilityLabel={`${steps[now].label}. Step ${now + 1} of ${steps.length}`}
    >
      {steps.map((s, i) => {
        const reached = i <= now;
        return (
          <View key={s.label} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
              <View
                style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : reached ? colors.forest : colors.oat }}
              />
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: radius.sm,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: reached ? colors.forest : colors.paper,
                  borderWidth: 2,
                  borderColor: reached ? colors.forest : colors.stone,
                }}
              >
                {reached && <Icon name="check" size={13} color={colors.cream} />}
              </View>
              <View
                style={{
                  flex: 1,
                  height: 2,
                  backgroundColor: i === steps.length - 1 ? 'transparent' : i < now ? colors.forest : colors.oat,
                }}
              />
            </View>
            <Small style={{ marginTop: 5, color: reached ? colors.ink : colors.muted }}>{s.label}</Small>
            {reached && !!s.note && <Small style={{ fontSize: 12, lineHeight: 16 }}>{s.note}</Small>}
          </View>
        );
      })}
    </View>
  );
}
