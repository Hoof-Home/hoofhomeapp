import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { only } from '@/components/guards';
import { type Press, eased } from '@/components/press';
import { HorsePicker } from '@/components/shared';
import { toast } from '@/components/Toast';
import {
  Button,
  Card,
  DateField,
  Empty,
  Field,
  Figure,
  IconButton,
  Row,
  Screen,
  Section,
  Small,
  Strong,
  Tick,
  styles,
} from '@/components/ui';
import { canAskForExtras } from '@/data/closing';
import { goBack } from '@/data/nav';
import { notifyNewService, notifyRequestChanged } from '@/data/notify';
import { useMe, useStore } from '@/data/store';
import type { ServiceRequest } from '@/data/types';
import { money, priceGroups, takesQuantity, today, uid } from '@/data/util';
import { colors, space, tabular } from '@/theme';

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
  const [picks, setPicks] = useState<Record<string, number>>(editing ? { [editing.serviceId]: editing.quantity ?? 1 } : {});
  const [date, setDate] = useState(editing?.date ?? today());
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const chosen = db.services.filter((x) => x.id in picks);
  const total = chosen.reduce((sum, x) => sum + x.price * (takesQuantity(x) ? picks[x.id] : 1), 0);
  const offered = db.services.filter((s) => s.requestable !== false);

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
        {priceGroups(offered).map(([cat, items]) => (
          <Section key={cat} title={cat}>
            <Card style={{ paddingVertical: 4 }}>
              {items.map((s, i) => {
                const on = s.id in picks;
                const counted = on && takesQuantity(s);
                return (
                  <View key={s.id} style={i ? { borderTopWidth: 1, borderTopColor: colors.oat } : undefined}>
                    <Pressable
                      onPress={() => toggle(s.id)}
                      accessibilityRole={editing ? 'radio' : 'checkbox'}
                      aria-checked={on}
                      accessibilityLabel={`${s.name}, ${money(s.price)} ${s.unit}`}
                      style={({ pressed, hovered }: Press) => [
                        styles.listItem,
                        eased,
                        hovered && { backgroundColor: 'rgba(122, 74, 52, 0.05)' },
                        pressed && { backgroundColor: 'rgba(122, 74, 52, 0.09)' },
                      ]}
                    >
                      <Tick on={on} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.listTitle}>{s.name}</Text>
                        {s.unit !== 'each' && <Small>{s.unit}</Small>}
                      </View>
                      <Strong style={tabular}>{money(s.price)}</Strong>
                    </Pressable>
                    {counted && (
                      <Row style={{ paddingBottom: space.sm, paddingLeft: 36 }} gap={2}>
                        <Small style={{ flex: 1 }}>How many?</Small>
                        <IconButton
                          name="minus-circle"
                          label={`One less: ${s.name}`}
                          disabled={picks[s.id] <= 1}
                          onPress={() => setQty(s.id, picks[s.id] - 1)}
                        />
                        <Strong style={[tabular, { minWidth: 28, textAlign: 'center', fontSize: 17 }]}>{picks[s.id]}</Strong>
                        <IconButton
                          name="plus-circle"
                          label={`One more: ${s.name}`}
                          onPress={() => setQty(s.id, picks[s.id] + 1)}
                        />
                      </Row>
                    )}
                  </View>
                );
              })}
            </Card>
          </Section>
        ))}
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
