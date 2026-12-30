import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { only } from '@/components/guards';
import { type Picks, ServicePicks, howMany, picksTotal } from '@/components/ServicePicks';
import { HorsePicker } from '@/components/shared';
import { toast } from '@/components/Toast';
import { Button, Card, DateField, Empty, Field, Figure, Row, Screen, Small } from '@/components/ui';
import { canAskForExtras } from '@/data/closing';
import { goBack } from '@/data/nav';
import { notifyNewService, notifyRequestChanged } from '@/data/notify';
import { useMe, useStore } from '@/data/store';
import type { ServiceRequest } from '@/data/types';
import { money, today, uid } from '@/data/util';
import { space } from '@/theme';

/** Horse owners ask the yard for extras; the yard confirms them and can add them to an invoice. */
function ServiceRequestScreen() {
  const { db, mutate } = useStore();
  const me = useMe();
  const { id, horse } = useLocalSearchParams<{ id?: string; horse?: string }>();
  // Changing a request they sent, while the yard hasn't done it yet.
  const editing = id ? db.serviceRequests.find((r) => r.id === id && r.ownerId === me.id) : undefined;
  const horses = db.horses.filter((h) => h.ownerId === me.id);
  const [horseId, setHorseId] = useState<string | undefined>(
    editing?.horseId ?? horses.find((h) => h.id === horse)?.id ?? horses[0]?.id,
  );
  // The services ticked, each with how many. A new request can tick several; changing one keeps it to one.
  const [picks, setPicks] = useState<Picks>(editing ? { [editing.serviceId]: editing.quantity ?? 1 } : {});
  const [date, setDate] = useState(editing?.date ?? today());
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const chosen = db.services.filter((x) => x.id in picks);
  const total = picksTotal(chosen, picks);
  const offered = db.services.filter((s) => s.requestable !== false);

  const save = () => {
    if (!horseId || !chosen.length) return;
    mutate((d) => {
      const old = editing && d.serviceRequests.find((x) => x.id === editing.id);
      if (old) {
        // The yard confirms it again, as it's changed.
        Object.assign(old, {
          horseId,
          serviceId: chosen[0].id,
          date,
          quantity: howMany(picks[chosen[0].id]),
          notes: notes.trim() || undefined,
          status: 'Requested',
          // One the yard put down for them is theirs once they've changed it.
          loggedBy: undefined,
        });
        notifyRequestChanged(d, old, 'changed');
        return;
      }
      // One request for each service, so the yard can confirm and bill each on its own.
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
      // The yard owner and staff are told (once, for all of them); they wait in Needs attention.
      notifyNewService(d, made);
    });
    goBack();
    toast(editing ? 'Change sent to the yard' : 'Sent. You’ll hear when the yard accepts it');
  };

  if (!canAskForExtras(me))
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Request a service' }} />
        <Empty
          icon="shopping-bag"
          text={`${db.yard.name} has turned off extras until you leave. Contact them if you need something.`}
        />
      </Screen>
    );

  return (
    <>
      <Stack.Screen options={{ title: editing ? 'Change request' : 'Request a service' }} />
      <Screen
        footer={
          <Row gap={space.lg}>
            <View style={{ flex: 1 }}>
              <Figure size={22}>{money(total)}</Figure>
              <Small>{chosen.length ? `${chosen.length} chosen · on your next invoice` : 'Choose what you’d like'}</Small>
            </View>
            <Button icon="send" label={editing ? 'Send change' : 'Send'} onPress={save} disabled={!chosen.length || !horseId} />
          </Row>
        }
      >
        <HorsePicker horses={horses} value={horseId} onChange={setHorseId} />
        <DateField label="When?" value={date} onChange={setDate} />
        {!offered.length && (
          <Card>
            <Empty icon="shopping-bag" text="Your yard hasn’t listed any extra services yet." />
          </Card>
        )}
        <ServicePicks
          services={offered}
          picks={picks}
          setPicks={setPicks}
          single={!!editing}
          countAll={(editing?.quantity ?? 1) > 1}
        />
        {offered.length > 0 && (
          <Field
            label="Notes for the yard"
            optional
            multiline
            value={notes}
            onChangeText={setNotes}
            placeholder="e.g. Farrier at 9:30, please hold"
          />
        )}
      </Screen>
    </>
  );
}

export default only(['owner'], ServiceRequestScreen, 'services');
