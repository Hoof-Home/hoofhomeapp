import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { only } from '@/components/guards';
import { HorsePicker } from '@/components/shared';
import { toast } from '@/components/Toast';
import { Button, ChoiceTiles, DateField, Field, type IconName, Screen, Section, Small, Spacer } from '@/components/ui';
import { goBack } from '@/data/nav';
import { notifyNewRequest, notifyRequestChanged } from '@/data/notify';
import { useMe, useStore } from '@/data/store';
import type { CareRequest } from '@/data/types';
import { careLabel, relativeDay, today, uid } from '@/data/util';
import { space } from '@/theme';

type Ask = 'keepIn' | 'haynetAM' | 'haynetPM' | 'farrier' | 'fullLivery' | 'other';
const ASKS: { key: Ask; icon: IconName; label: string; hint: string }[] = [
  { key: 'keepIn', icon: 'home', label: 'Keep in', hint: 'No turnout that day' },
  { key: 'haynetAM', icon: 'sunrise', label: 'Morning haynet', hint: 'First thing' },
  { key: 'haynetPM', icon: 'sunset', label: 'Evening haynet', hint: 'At evening stables' },
  { key: 'farrier', icon: 'tool', label: 'Farrier’s coming', hint: 'In and ready, please' },
  { key: 'fullLivery', icon: 'star', label: 'Full livery', hint: 'All care for the day' },
  { key: 'other', icon: 'edit-3', label: 'Something else', hint: 'Tell the yard what' },
];

/** Owners tell the yard about the day-to-day: keep in, a haynet morning or evening, or a short note. */
function CareRequestScreen() {
  const { db, mutate } = useStore();
  const me = useMe();
  const { id, horse } = useLocalSearchParams<{ id?: string; horse?: string }>();
  // Changing a request they sent, while the yard hasn't done it yet.
  const editing = id ? db.careRequests.find((r) => r.id === id && r.ownerId === me.id) : undefined;
  const horses = db.horses.filter((h) => h.ownerId === me.id);
  const [horseId, setHorseId] = useState<string | undefined>(
    editing?.horseId ?? horses.find((h) => h.id === horse)?.id ?? horses[0]?.id,
  );
  const [date, setDate] = useState(editing?.date ?? today());
  const [asks, setAsks] = useState<Ask[]>(editing ? ASKS.map((a) => a.key).filter((k) => !!editing[k]) : []);
  const [other, setOther] = useState(editing?.other ?? '');

  const has = (k: Ask) => asks.includes(k);
  const req = {
    fullLivery: has('fullLivery'),
    keepIn: has('keepIn'),
    farrier: has('farrier'),
    haynetAM: has('haynetAM'),
    haynetPM: has('haynetPM'),
    other: has('other') && other.trim() ? other.trim() : undefined,
  };
  const label = careLabel(req);
  const ready = !!horseId && !!label;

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
    toast(editing ? 'Change sent to the yard' : 'Sent. You’ll hear when the yard accepts it');
  };

  const name = horses.find((h) => h.id === horseId)?.name;
  return (
    <>
      <Stack.Screen options={{ title: editing ? 'Change request' : 'Tell the yard' }} />
      <Screen
        footer={
          <>
            {ready && (
              <Small style={{ textAlign: 'center', marginBottom: space.sm }}>
                {name},{' '}
                {relativeDay(date) === 'Today' || relativeDay(date) === 'Tomorrow'
                  ? relativeDay(date).toLowerCase()
                  : relativeDay(date)}
                : {label}
              </Small>
            )}
            <Button icon="send" label={editing ? 'Send the change' : 'Send to the yard'} onPress={send} disabled={!ready} />
          </>
        }
      >
        <HorsePicker horses={horses} value={horseId} onChange={setHorseId} />
        <DateField label="When?" value={date} onChange={setDate} />
        <Section title="What would you like?" note="Pick as many as you need.">
          <ChoiceTiles
            label="What would you like?"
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
                autoFocus={!editing}
                placeholder="e.g. Swap to the medium-weight rug"
                hint={`${other.length}/80`}
              />
            </>
          )}
        </Section>
      </Screen>
    </>
  );
}

export default only(['owner'], CareRequestScreen, 'requests');
