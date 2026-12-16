import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { Body, Button, Card, Chips, DateField, Field, Icon, IconButton, ListItem, Row, Screen, Section, Small } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { goBack } from '@/data/nav';
import { notifyNewService, notifyRequestChanged } from '@/data/notify';
import type { ServiceRequest } from '@/data/types';
import { money, priceGroups, takesQuantity, today, uid } from '@/data/util';
import { colors, space } from '@/theme';
import { only } from '@/components/guards';

/** Horse owners ask the yard for extras; the yard confirms them and can add them to an invoice. */
function ServiceRequest() {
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
  const [picks, setPicks] = useState<Record<string, number>>(
    editing ? { [editing.serviceId]: editing.quantity ?? 1 } : {},
  );
  const [date, setDate] = useState(editing?.date ?? today());
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const chosen = db.services.filter((x) => x.id in picks);
  const total = chosen.reduce((sum, x) => sum + x.price * (takesQuantity(x) ? picks[x.id] : 1), 0);

  const toggle = (sid: string) =>
    setPicks((p) => {
      if (sid in p) {
        const { [sid]: _, ...rest } = p;
        return rest;
      }
      return editing ? { [sid]: 1 } : { ...p, [sid]: 1 };
    });
  const setQty = (sid: string, q: number) => setPicks((p) => ({ ...p, [sid]: Math.min(99, Math.max(1, q)) }));
  const qtyOf = (sid: string) => {
    const x = db.services.find((y) => y.id === sid);
    return takesQuantity(x) && picks[sid] > 1 ? picks[sid] : undefined;
  };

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
          quantity: qtyOf(chosen[0].id),
          notes: notes.trim() || undefined,
          status: 'Requested',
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
        quantity: qtyOf(x.id),
        notes: notes.trim() || undefined,
        status: 'Requested',
        invoiced: false,
      }));
      d.serviceRequests.push(...made);
      // The yard owner and staff are told (once, for all of them); they wait in Needs attention.
      notifyNewService(d, made);
    });
    goBack();
  };

  return (
    <>
      <Stack.Screen options={{ title: editing ? 'Change request' : 'Request a service' }} />
      <Screen>
        {horses.length > 1 && (
          <Chips
            label="Horse"
            options={horses.map((h) => h.name)}
            value={horses.find((h) => h.id === horseId)?.name}
            onChange={(n) => setHorseId(horses.find((h) => h.name === n)?.id)}
          />
        )}
        {priceGroups(db.services.filter((s) => s.requestable !== false)).map(([cat, items]) => (
          <Section key={cat} title={cat}>
            <Card style={{ paddingVertical: 0 }}>
              {items.map((s, i) => {
                const on = s.id in picks;
                const counted = on && takesQuantity(s);
                return (
                  <View key={s.id}>
                    <ListItem
                      last={i === items.length - 1 && !counted}
                      title={s.name}
                      subtitle={`${money(s.price)} ${s.unit}`}
                      onPress={() => toggle(s.id)}
                      right={
                        <Icon
                          name={editing ? (on ? 'check-circle' : 'circle') : on ? 'check-square' : 'square'}
                          size={20}
                          color={on ? colors.forest : colors.faint}
                        />
                      }
                    />
                    {counted && (
                      <Row style={{ justifyContent: 'space-between', paddingBottom: space.sm }}>
                        <View style={{ flex: 1 }}>
                          <Body>How many?</Body>
                          <Small>
                            {picks[s.id]} × {money(s.price)} = {money(s.price * picks[s.id])}
                          </Small>
                        </View>
                        <IconButton name="minus" label="One fewer" onPress={() => setQty(s.id, picks[s.id] - 1)} />
                        <Body style={{ minWidth: 32, textAlign: 'center', fontSize: 18 }}>{picks[s.id]}</Body>
                        <IconButton name="plus" label="One more" onPress={() => setQty(s.id, picks[s.id] + 1)} />
                      </Row>
                    )}
                  </View>
                );
              })}
            </Card>
          </Section>
        ))}
        {chosen.length > 1 && (
          <Small style={{ marginBottom: space.md }}>
            {chosen.length} services chosen · {money(total)} in all
          </Small>
        )}
        <DateField label="When" value={date} onChange={setDate} />
        <Field
          label="Notes for the yard"
          multiline
          value={notes}
          onChangeText={setNotes}
          placeholder="e.g. Farrier at 9:30, please hold"
        />
        <Button
          label={editing ? 'Send the change' : chosen.length > 1 ? `Send ${chosen.length} requests` : 'Send request'}
          onPress={save}
          disabled={!chosen.length || !horseId}
        />
      </Screen>
    </>
  );
}

export default only(['owner'], ServiceRequest, 'services');
