import React, { useState } from 'react';
import { Text, View } from 'react-native';

import type { Invoice, InvoiceLine } from '@/data/types';
import { money, uid } from '@/data/util';
import { colors, fonts, space } from '@/theme';

import { Button, Card, DateField, Field, IconButton, Row, Small } from './ui';

type Draft = { id: string; description: string; qty: string; price: string };

const toDraft = (l: InvoiceLine): Draft => ({
  id: l.id,
  description: l.description,
  qty: String(l.qty),
  price: l.unitPrice.toFixed(2),
});
const num = (v: string) => Number(v.replace(/[^\d.]/g, ''));

/** Change an invoice's lines, due date and note, to put right a mistake. Lines left without a description or price are dropped. */
export function InvoiceEditor({
  inv,
  sent,
  onSave,
  onCancel,
}: {
  inv: Invoice;
  sent: boolean;
  onSave: (lines: InvoiceLine[], note: string | undefined, due: string) => void;
  onCancel: () => void;
}) {
  const [lines, setLines] = useState<Draft[]>(inv.lines.map(toDraft));
  const [note, setNote] = useState(inv.note ?? '');
  const [due, setDue] = useState(inv.due);
  const set = (id: string, patch: Partial<Draft>) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const clean: InvoiceLine[] = lines
    .filter((l) => l.description.trim() && num(l.qty) > 0)
    .map((l) => ({
      id: l.id,
      description: l.description.trim(),
      qty: num(l.qty),
      unitPrice: Math.round(num(l.price) * 100) / 100,
    }));
  const total = clean.reduce((s, l) => s + l.qty * l.unitPrice, 0);

  return (
    <Card style={{ marginBottom: space.xl }}>
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink, marginBottom: space.sm }}>Edit invoice</Text>
      {sent && (
        <Small style={{ marginBottom: space.md }}>
          This invoice has been sent. When you save, the owner is told it has changed and sees the new total.
        </Small>
      )}
      {lines.map((l, i) => (
        <View
          key={l.id}
          style={{
            paddingTop: i ? space.sm : 0,
            borderTopWidth: i ? 0.5 : 0,
            borderTopColor: colors.stone,
            marginBottom: space.sm,
          }}
        >
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Field
                label={`Line ${i + 1}`}
                accessibilityLabel={`Description, line ${i + 1}`}
                value={l.description}
                onChangeText={(v) => set(l.id, { description: v })}
              />
            </View>
            <View style={{ marginTop: 26 }}>
              <IconButton
                name="trash-2"
                color={colors.rose}
                label={`Remove line ${i + 1}`}
                onPress={() => setLines((ls) => ls.filter((x) => x.id !== l.id))}
              />
            </View>
          </Row>
          <Row>
            <View style={{ flex: 1 }}>
              <Field
                label="Qty"
                accessibilityLabel={`Quantity, line ${i + 1}`}
                keyboardType="decimal-pad"
                value={l.qty}
                onChangeText={(v) => set(l.id, { qty: v })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Price (£)"
                accessibilityLabel={`Price, line ${i + 1}`}
                keyboardType="decimal-pad"
                value={l.price}
                onChangeText={(v) => set(l.id, { price: v })}
              />
            </View>
          </Row>
        </View>
      ))}
      <Button
        small
        variant="secondary"
        icon="plus"
        label="Add a line"
        onPress={() => setLines((ls) => [...ls, { id: uid('l'), description: '', qty: '1', price: '' }])}
      />
      <DateField label="Payment due date" value={due} onChange={setDue} />
      <Field label="Note to the owner" multiline value={note} onChangeText={setNote} style={{ minHeight: 60 }} />
      <Row style={{ justifyContent: 'space-between', marginBottom: space.md }}>
        <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.ink }}>New total</Text>
        <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.ink }}>{money(total)}</Text>
      </Row>
      <Row>
        <Button
          icon="check"
          label="Save changes"
          disabled={!clean.length}
          onPress={() => onSave(clean, note.trim() || undefined, due)}
        />
        <Button variant="ghost" label="Cancel" onPress={onCancel} />
      </Row>
    </Card>
  );
}
