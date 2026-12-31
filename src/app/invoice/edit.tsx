import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { only } from '@/components/guards';
import { Lines, TotalRow } from '@/components/invoices';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { Button, DateField, Empty, Field, Notice, Screen, Section } from '@/components/ui';
import { changeInvoice, shownLines, takenOff } from '@/data/billing';
import { goBack } from '@/data/nav';
import { useStore } from '@/data/store';
import { money, personName } from '@/data/util';
import { space } from '@/theme';

/** Puts an invoice right: its lines, when it's due and the note. The owner is told if it's already been sent. */
function EditInvoice() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, mutate } = useStore();
  const inv = db.invoices.find((i) => i.id === id);
  const [lines, setLines] = useState(() => (inv ? shownLines(inv) : []));
  const [due, setDue] = useState(inv?.due ?? '');
  const [note, setNote] = useState(inv?.note ?? '');
  const [asking, setAsking] = useState(false);
  if (!inv)
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Edit invoice' }} />
        <Empty icon="file-text" text="This invoice isn’t here any more." />
      </Screen>
    );
  const first = personName(db, inv.ownerId).split(' ')[0];
  const sent = inv.status === 'Sent';
  const off = takenOff(db, inv, lines);
  const changed =
    JSON.stringify(lines) !== JSON.stringify(shownLines(inv)) || due !== inv.due || note.trim() !== (inv.note ?? '');

  const save = (billLater: boolean) => {
    setAsking(false);
    mutate((d) => changeInvoice(d, inv.id, { lines, note, due }, billLater));
    goBack(`/invoice/${inv.id}`);
    toast(sent ? `Saved. ${first} has been told` : 'Saved');
  };

  return (
    <>
      <Stack.Screen options={{ title: `Edit ${inv.number}` }} />
      <Screen
        footer={
          <>
            <TotalRow lines={lines} label="New total" />
            <Button
              icon="check"
              label="Save changes"
              disabled={!lines.length || !changed}
              // An extra or a lesson taken off is money owed, so it's worth asking whether that was the point.
              onPress={() => (off.length ? setAsking(true) : save(false))}
            />
          </>
        }
      >
        {sent && (
          <Notice
            icon="bell"
            title={`${first} already has this one`}
            text="When you save, they’re told it’s changed and what the new total is."
          />
        )}
        <Section title="What it’s for" note="Tap a line to change it.">
          <Lines lines={lines} onChange={setLines} />
        </Section>
        <Section title="Date and note">
          <DateField label="To be paid by" value={due} onChange={setDue} />
          <Field label={`Note to ${first}`} optional multiline value={note} onChangeText={setNote} />
        </Section>
      </Screen>
      {asking && (
        <Sheet
          onClose={() => setAsking(false)}
          title={off.length === 1 ? 'Bill it another time?' : 'Bill them another time?'}
          note={`You’ve taken off ${off.map((x) => `${x.line.description}, ${money(x.line.qty * x.line.unitPrice)}`).join('; ')}.`}
        >
          <Button label={off.length === 1 ? 'Yes, bill it later' : 'Yes, bill them later'} onPress={() => save(true)} />
          <Button
            variant="secondary"
            label={off.length === 1 ? 'No, don’t charge for it' : 'No, don’t charge for them'}
            onPress={() => save(false)}
            style={{ marginTop: space.sm }}
          />
        </Sheet>
      )}
    </>
  );
}

export default only(['yard'], EditInvoice, 'billing');
