import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { Button, Chips, DateField, Field, Screen, Section, Small, Toggle } from '@/components/ui';
import { goBack } from '@/data/nav';
import { notifyNewRequest, notifyRequestChanged } from '@/data/notify';
import { useMe, useStore } from '@/data/store';
import type { CareRequest } from '@/data/types';
import { careLabel, today, uid } from '@/data/util';
import { space } from '@/theme';
import { only } from '@/components/guards';

/** Owners tell the yard about the day-to-day: keep in, a haynet morning or evening, or a short note. */
function CareRequestScreen() {
  const { db, mutate } = useStore();
  const me = useMe();
  const { id } = useLocalSearchParams<{ id?: string }>();
  // Changing a request they sent, while the yard hasn't done it yet.
  const editing = id ? db.careRequests.find((r) => r.id === id && r.ownerId === me.id) : undefined;
  const horses = db.horses.filter((h) => h.ownerId === me.id);
  const [horseId, setHorseId] = useState<string | undefined>(editing?.horseId ?? horses[0]?.id);
  const [date, setDate] = useState(editing?.date ?? today());
  const [fullLivery, setFullLivery] = useState(!!editing?.fullLivery);
  const [keepIn, setKeepIn] = useState(!!editing?.keepIn);
  const [farrier, setFarrier] = useState(!!editing?.farrier);
  const [haynetAM, setHaynetAM] = useState(!!editing?.haynetAM);
  const [haynetPM, setHaynetPM] = useState(!!editing?.haynetPM);
  const [otherOn, setOtherOn] = useState(!!editing?.other);
  const [other, setOther] = useState(editing?.other ?? '');

  const req = { fullLivery, keepIn, farrier, haynetAM, haynetPM, other: otherOn && other.trim() ? other.trim() : undefined };
  const ready = !!horseId && (fullLivery || keepIn || farrier || haynetAM || haynetPM || !!req.other);

  const send = () => {
    if (!ready || !horseId) return;
    const now = new Date().toISOString();
    mutate((d) => {
      const old = editing && d.careRequests.find((x) => x.id === editing.id);
      if (old) {
        // The yard accepts it again, as it's changed.
        Object.assign(old, { horseId, date, ...req, at: now, status: 'Sent', acceptedBy: undefined });
        notifyRequestChanged(d, old, 'changed');
        return;
      }
      const r: CareRequest = { id: uid('cr'), ownerId: me.id, horseId, date, ...req, at: now, status: 'Sent' };
      d.careRequests.push(r);
      notifyNewRequest(d, r);
    });
    goBack();
  };

  return (
    <>
      <Stack.Screen options={{ title: editing ? 'Change request' : 'Tell the yard' }} />
      <Screen>
        {horses.length > 1 && (
          <Chips
            label="Horse"
            options={horses.map((h) => h.name)}
            value={horses.find((h) => h.id === horseId)?.name}
            onChange={(n) => setHorseId(horses.find((h) => h.name === n)?.id)}
          />
        )}
        <DateField label="When" value={date} onChange={setDate} />
        <Section title="Please">
          <Toggle
            label="Full livery"
            hint="The yard does all of your horse's care for the day"
            value={fullLivery}
            onChange={setFullLivery}
          />
          <Toggle label="Keep in" value={keepIn} onChange={setKeepIn} />
          <Toggle
            label="Farrier"
            hint="The farrier is coming: please have your horse in and ready"
            value={farrier}
            onChange={setFarrier}
          />
          <Toggle label="Haynet in the morning" value={haynetAM} onChange={setHaynetAM} />
          <Toggle label="Haynet in the evening" value={haynetPM} onChange={setHaynetPM} />
          <Toggle label="Something else" value={otherOn} onChange={setOtherOn} />
          {otherOn && (
            <Field
              label="What else?"
              value={other}
              onChangeText={setOther}
              maxLength={80}
              placeholder="e.g. Rug change to the medium-weight"
              hint={`${other.length}/80`}
            />
          )}
        </Section>
        {ready && <Small style={{ marginBottom: space.md }}>{careLabel(req)}</Small>}
        <Button icon="send" label={editing ? 'Send the change' : 'Send to the yard'} onPress={send} disabled={!ready} />
      </Screen>
    </>
  );
}

export default only(['owner'], CareRequestScreen, 'requests');
