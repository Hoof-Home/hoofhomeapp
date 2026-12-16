import { Stack } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { Body, Button, Card, Chips, DateField, Field, IconButton, ListItem, Row, Screen, Section, Small } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { goBack } from '@/data/nav';
import { money, priceGroups, takesQuantity, today, uid, withQty } from '@/data/util';
import { colors, space } from '@/theme';
import { only } from '@/components/guards';

/** Horse owners ask the yard for extras; the yard confirms them and can add them to an invoice. */
function ServiceRequest() {
  const { db, mutate } = useStore();
  const me = useMe();
  const horses = db.horses.filter((h) => h.ownerId === me.id);
  const [horseId, setHorseId] = useState<string | undefined>(horses[0]?.id);
  const [serviceId, setServiceId] = useState<string | undefined>();
  const [date, setDate] = useState(today());
  const [qty, setQty] = useState(1);
  const chosen = db.services.find((x) => x.id === serviceId);
  const counted = takesQuantity(chosen);
  const [notes, setNotes] = useState('');

  const save = () => {
    if (!horseId || !serviceId) return;
    const s = db.services.find((x) => x.id === serviceId);
    const h = db.horses.find((x) => x.id === horseId);
    const now = new Date().toISOString();
    mutate((d) => {
      d.serviceRequests.push({
        id: uid('sr'),
        ownerId: me.id,
        horseId,
        serviceId,
        date,
        quantity: counted && qty > 1 ? qty : undefined,
        notes: notes.trim() || undefined,
        status: 'Requested',
        invoiced: false,
      });
      // Let the yard know in the conversation too.
      const t = d.threads.find((x) => x.ownerId === me.id);
      const body = `Service request: ${withQty(s?.name ?? '', counted ? qty : 1)} for ${h?.name} on ${date}${notes.trim() ? ` — ${notes.trim()}` : ''}`;
      if (t) {
        t.messages.push({ id: uid('m'), fromId: me.id, body, at: now });
        t.lastReadByOwner = now;
      } else {
        d.threads.push({
          id: uid('th'),
          ownerId: me.id,
          messages: [{ id: uid('m'), fromId: me.id, body, at: now }],
          lastReadByOwner: now,
          lastReadByYard: '',
        });
      }
    });
    goBack();
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Request a service' }} />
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
              {items.map((s, i) => (
                <ListItem
                  key={s.id}
                  last={i === items.length - 1}
                  title={s.name}
                  subtitle={`${money(s.price)} ${s.unit}`}
                  onPress={() => {
                    setServiceId(s.id);
                    setQty(1);
                  }}
                  right={
                    <Body style={{ color: serviceId === s.id ? colors.forest : colors.faint, fontSize: 18 }}>
                      {serviceId === s.id ? '●' : '○'}
                    </Body>
                  }
                />
              ))}
            </Card>
          </Section>
        ))}
        {chosen && counted && (
          <Card style={{ marginBottom: space.md }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Body>How many?</Body>
                <Small>
                  {qty} × {money(chosen.price)} = {money(chosen.price * qty)}
                </Small>
              </View>
              <IconButton name="minus" label="One fewer" onPress={() => setQty((q) => Math.max(1, q - 1))} />
              <Body style={{ minWidth: 32, textAlign: 'center', fontSize: 18 }}>{qty}</Body>
              <IconButton name="plus" label="One more" onPress={() => setQty((q) => Math.min(99, q + 1))} />
            </Row>
          </Card>
        )}
        <DateField label="When" value={date} onChange={setDate} />
        <Field
          label="Notes for the yard"
          multiline
          value={notes}
          onChangeText={setNotes}
          placeholder="e.g. Farrier at 9:30, please hold"
        />
        <Button label="Send request" onPress={save} disabled={!serviceId || !horseId} />
      </Screen>
    </>
  );
}

export default only(['owner'], ServiceRequest, 'services');
