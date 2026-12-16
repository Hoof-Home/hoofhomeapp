import { Stack } from 'expo-router';
import React, { useState } from 'react';

import { Button, Chips, DateField, Field, Screen, Section, Small, Toggle } from '@/components/ui';
import { goBack } from '@/data/nav';
import { notifyNewRequest } from '@/data/notify';
import { useMe, useStore } from '@/data/store';
import type { CareRequest } from '@/data/types';
import { careLabel, today, uid } from '@/data/util';
import { space } from '@/theme';
import { only } from '@/components/guards';

/** Owners tell the yard about the day-to-day: keep in, a haynet morning or evening, or a short note. */
function CareRequestScreen() {
  const { db, mutate } = useStore();
  const me = useMe();
  const horses = db.horses.filter((h) => h.ownerId === me.id);
  const [horseId, setHorseId] = useState<string | undefined>(horses[0]?.id);
  const [date, setDate] = useState(today());
  const [fullLivery, setFullLivery] = useState(false);
  const [keepIn, setKeepIn] = useState(false);
  const [farrier, setFarrier] = useState(false);
  const [haynetAM, setHaynetAM] = useState(false);
  const [haynetPM, setHaynetPM] = useState(false);
  const [otherOn, setOtherOn] = useState(false);
  const [other, setOther] = useState('');

  const req = { fullLivery, keepIn, farrier, haynetAM, haynetPM, other: otherOn && other.trim() ? other.trim() : undefined };
  const ready = !!horseId && (fullLivery || keepIn || farrier || haynetAM || haynetPM || !!req.other);

  const send = () => {
    if (!ready || !horseId) return;
    const now = new Date().toISOString();
    mutate((d) => {
      const r: CareRequest = { id: uid('cr'), ownerId: me.id, horseId, date, ...req, at: now, status: 'Sent' };
      d.careRequests.push(r);
      notifyNewRequest(d, r);
    });
    goBack();
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Tell the yard' }} />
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
        <Button icon="send" label="Send to the yard" onPress={send} disabled={!ready} />
      </Screen>
    </>
  );
}

export default only(['owner'], CareRequestScreen, 'requests');
