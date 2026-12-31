import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { canAskForExtras } from '@/data/closing';
import { on } from '@/data/features';
import { goBack } from '@/data/nav';
import { notifyNewRequest, notifyNewService, notifyRequestChanged } from '@/data/notify';
import { useMe, useStore } from '@/data/store';
import type { CareRequest, ServiceRequest } from '@/data/types';
import { careLabel, money, today, uid, withQty } from '@/data/util';
import { space } from '@/theme';

import { type Picks, ServicePicks, howMany, picksTotal } from './ServicePicks';
import { HorsePicker, near } from './shared';
import { toast } from './Toast';
import {
  Button,
  ChoiceTiles,
  DateField,
  Empty,
  Field,
  Figure,
  type IconName,
  Notice,
  Row,
  Screen,
  Section,
  Small,
  Spacer,
} from './ui';

type Ask = 'keepIn' | 'haynetAM' | 'haynetPM' | 'farrier' | 'fullLivery' | 'other';
const ASKS: { key: Ask; icon: IconName; label: string; hint: string }[] = [
  { key: 'keepIn', icon: 'horse', label: 'Keep in', hint: 'No turnout that day' },
  { key: 'haynetAM', icon: 'sunrise', label: 'Morning haynet', hint: 'First thing' },
  { key: 'haynetPM', icon: 'sunset', label: 'Evening haynet', hint: 'At evening stables' },
  { key: 'farrier', icon: 'farrier', label: 'Farrier’s coming', hint: 'In and ready, please' },
  { key: 'fullLivery', icon: 'star', label: 'Full livery', hint: 'All care for the day' },
  { key: 'other', icon: 'edit-3', label: 'Something else', hint: 'Tell the yard what' },
];

/**
 * The one place horse owners ask for anything: care for the day (keep in, haynets, a note) and extras from the price list,
 * all in one go. The yard gets each as a request of its own, to accept and tick off. Changing one they've sent shows only
 * its own half: `changing` says which kind it is.
 */
export function AskTheYard({ changing }: { changing?: 'care' | 'extra' }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const { id, horse } = useLocalSearchParams<{ id?: string; horse?: string }>();
  const mine = <T extends { id: string; ownerId: string }>(list: T[]) =>
    id ? list.find((r) => r.id === id && r.ownerId === me.id) : undefined;
  const oldCare = changing === 'care' ? mine(db.careRequests) : undefined;
  const oldExtra = changing === 'extra' ? mine(db.serviceRequests) : undefined;
  const old = oldCare ?? oldExtra;

  const horses = db.horses.filter((h) => h.ownerId === me.id);
  const [horseId, setHorseId] = useState<string | undefined>(
    old?.horseId ?? horses.find((h) => h.id === horse)?.id ?? horses[0]?.id,
  );
  const [date, setDate] = useState(old?.date ?? today());
  const [asks, setAsks] = useState<Ask[]>(oldCare ? ASKS.map((a) => a.key).filter((k) => !!oldCare[k]) : []);
  const [other, setOther] = useState(oldCare?.other ?? '');
  // The extras ticked, each with how many. A new request can tick several; changing one keeps it to one.
  const [picks, setPicks] = useState<Picks>(oldExtra ? { [oldExtra.serviceId]: oldExtra.quantity ?? 1 } : {});
  const [notes, setNotes] = useState(oldExtra?.notes ?? '');

  const offered = db.services.filter((s) => s.requestable !== false);
  const showCare = on(db, 'requests') && !oldExtra;
  const showExtras = on(db, 'services') && canAskForExtras(me) && !oldCare && offered.length > 0;

  const has = (k: Ask) => asks.includes(k);
  const care = {
    fullLivery: has('fullLivery'),
    keepIn: has('keepIn'),
    farrier: has('farrier'),
    haynetAM: has('haynetAM'),
    haynetPM: has('haynetPM'),
    other: has('other') && other.trim() ? other.trim() : undefined,
  };
  const careText = careLabel(care);
  const chosen = db.services.filter((x) => x.id in picks);
  const total = picksTotal(chosen, picks);
  const what = [careText, ...chosen.map((s) => withQty(s.name, picks[s.id]))].filter(Boolean).join(' · ');
  const ready = !!horseId && !!what;

  const send = () => {
    if (!ready || !horseId) return;
    const now = new Date().toISOString();
    mutate((d) => {
      if (oldCare) {
        const r = d.careRequests.find((x) => x.id === oldCare.id);
        if (!r) return;
        // The yard accepts it again, as it's changed.
        Object.assign(r, { horseId, date, ...care, at: now, status: 'Sent', acceptedBy: undefined });
        notifyRequestChanged(d, r, 'changed');
        return;
      }
      if (oldExtra) {
        const r = d.serviceRequests.find((x) => x.id === oldExtra.id);
        if (!r) return;
        Object.assign(r, {
          horseId,
          serviceId: chosen[0].id,
          date,
          quantity: howMany(picks[chosen[0].id]),
          notes: notes.trim() || undefined,
          status: 'Requested',
          // One the yard put down for them is theirs once they've changed it.
          loggedBy: undefined,
        });
        notifyRequestChanged(d, r, 'changed');
        return;
      }
      if (careText) {
        const r: CareRequest = { id: uid('cr'), ownerId: me.id, horseId, date, ...care, at: now, status: 'Sent' };
        d.careRequests.push(r);
        notifyNewRequest(d, r);
      }
      if (chosen.length) {
        // One request for each extra, so the yard can accept and bill each on its own.
        const made: ServiceRequest[] = chosen.map((x) => ({
          id: uid('sr'),
          ownerId: me.id,
          horseId,
          serviceId: x.id,
          date,
          quantity: howMany(picks[x.id]),
          notes: notes.trim() || undefined,
          status: 'Requested',
          invoiced: false,
        }));
        d.serviceRequests.push(...made);
        // The yard owner and staff are told once, for all of them.
        notifyNewService(d, made);
      }
    });
    goBack();
    toast(old ? 'Change sent to the yard' : 'Sent. You’ll hear when the yard accepts it');
  };

  const title = old ? 'Change request' : 'Ask the yard';
  if (!showCare && !showExtras)
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
        <Empty
          icon="service-bell"
          text={
            canAskForExtras(me)
              ? `${db.yard.name} isn’t taking requests in the app at the moment. Message or call them instead.`
              : `${db.yard.name} has turned off extras until you leave. Contact them if you need something.`
          }
        />
      </Screen>
    );

  const name = horses.find((h) => h.id === horseId)?.name;
  return (
    <>
      <Stack.Screen options={{ title }} />
      <Screen
        footer={
          <Row gap={space.lg}>
            <View style={{ flex: 1 }}>
              {ready ? (
                <>
                  {chosen.length > 0 && <Figure size={22}>{money(total)}</Figure>}
                  <Small numberOfLines={2}>
                    {name} {near(date)}: {what}
                  </Small>
                </>
              ) : (
                <Small>Tap what you’d like, then send it.</Small>
              )}
            </View>
            <Button icon="send" label={old ? 'Send the change' : 'Send to the yard'} onPress={send} disabled={!ready} />
          </Row>
        }
      >
        <HorsePicker horses={horses} value={horseId} onChange={setHorseId} />
        <DateField label="When?" value={date} onChange={setDate} />
        {showCare && (
          <Section title={showExtras ? 'Care for the day' : 'What would you like?'} note="Pick as many as you need.">
            <ChoiceTiles
              label="Care for the day"
              items={ASKS}
              value={asks}
              onToggle={(k) => setAsks((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]))}
            />
            {has('other') && (
              <>
                <Spacer h={space.lg} />
                <Field
                  label="What else?"
                  value={other}
                  onChangeText={setOther}
                  maxLength={80}
                  autoFocus={!oldCare}
                  placeholder="e.g. Swap to the medium-weight rug"
                  hint={`${other.length}/80`}
                />
              </>
            )}
          </Section>
        )}
        {on(db, 'services') && !canAskForExtras(me) && !old && (
          <Notice icon="info" title="Extras" text={`${db.yard.name} has turned off extras until you leave.`} />
        )}
        {showExtras && (
          <Section
            title={showCare ? 'From the price list' : 'What would you like?'}
            note="Added to your next invoice once they’re done."
            style={{ marginBottom: space.lg }}
          >
            <ServicePicks
              services={offered}
              picks={picks}
              setPicks={setPicks}
              single={!!oldExtra}
              countAll={(oldExtra?.quantity ?? 1) > 1}
            />
            {(chosen.length > 0 || !showCare) && (
              <Field
                label="Notes for the yard"
                optional
                multiline
                value={notes}
                onChangeText={setNotes}
                placeholder="e.g. Clip before Saturday, please"
              />
            )}
          </Section>
        )}
      </Screen>
    </>
  );
}
