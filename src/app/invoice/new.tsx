import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { Body, Button, Card, Chips, DateField, Field, IconButton, Row, Screen, Section, Small, Spacer } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import type { InvoiceLine } from '@/data/types';
import { addDays, formatDate, lessonCost, lessonLabel, money, priceGroups, today, uid, withQty } from '@/data/util';
import { colors, fonts, space } from '@/theme';
import { only } from '@/components/guards';
import { on } from '@/data/features';
import { liveryFeeAfterDiscount, LIVERY_FEE_PERCENT_OFF, setupFeeLines } from '@/data/plan';
import {
  billSetupFee,
  billableRequest,
  setupFeeDue,
  dailyRate,
  daysInMonth,
  liveryLine,
  monthName,
  monthOf,
  nextNumber,
  notifyInvoice,
  partMonth,
} from '@/data/billing';

/** Yard owner raises an invoice: pick the owner, add lines (or pull in requested services), then send. */
function NewInvoice() {
  const params = useLocalSearchParams<{ ownerId?: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const owners = db.users.filter((u) => u.role === 'owner');
  const [ownerId, setOwnerId] = useState<string | undefined>(params.ownerId ?? owners[0]?.id);
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [pulled, setPulled] = useState<string[]>([]);
  const [pulledLessons, setPulledLessons] = useState<string[]>([]);
  const [issued, setIssued] = useState(today());
  const [due, setDue] = useState(addDays(today(), 14));
  const [note, setNote] = useState('');
  const [desc, setDesc] = useState('');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  // Part-month livery: which horse is open, and how many days to charge.
  const [partFor, setPartFor] = useState<string | undefined>();
  const [partDays, setPartDays] = useState('');
  const [partDaily, setPartDaily] = useState('');
  // The line ids of the Hoof & Home set-up fee and its discount, once added.
  const [feeLines, setFeeLines] = useState<string[]>([]);
  const billMonth = monthOf(issued);
  const monthDays = daysInMonth(billMonth);

  const owner = db.users.find((u) => u.id === ownerId);
  const horses = db.horses.filter((h) => h.ownerId === ownerId);
  const pending = (on(db, 'services') ? db.serviceRequests : []).filter(
    (r) => r.ownerId === ownerId && !r.invoiced && billableRequest(r) && !pulled.includes(r.id),
  );
  const unbilledLessons = (on(db, 'lessons') ? db.lessons : [])
    .filter((l) => l.booking && l.booking.ownerId === ownerId && !l.booking.invoiced && !pulledLessons.includes(l.id))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const feeDue = owner ? setupFeeDue(db, owner) : undefined;
  const feeAdded = !!feeLines[0] && lines.some((l) => l.id === feeLines[0]);
  const total = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);

  const addLine = (description: string, q: number, unitPrice: number) =>
    setLines((ls) => [...ls, { id: uid('l'), description, qty: q, unitPrice }]);

  const save = (send: boolean) => {
    if (!ownerId || !lines.length) return;
    const id = uid('i');
    const number = nextNumber(db.invoices.map((i) => i.number));
    mutate((d) => {
      d.invoices.push({
        id,
        number,
        ownerId,
        issued,
        due,
        lines,
        status: send ? 'Sent' : 'Draft',
        note: note.trim() || undefined,
        sources: { services: pulled, lessons: pulledLessons, setupFee: feeAdded || undefined },
      });
      if (feeAdded) billSetupFee(d, ownerId, id);
      for (const r of d.serviceRequests) if (pulled.includes(r.id)) r.invoiced = true;
      for (const l of d.lessons) if (l.booking && pulledLessons.includes(l.id)) l.booking.invoiced = true;
      const inv = d.invoices.find((x) => x.id === id);
      if (send && inv) notifyInvoice(d, inv, me.id);
    });
    router.replace(`/invoice/${id}`);
  };

  return (
    <>
      <Stack.Screen options={{ title: 'New invoice' }} />
      <Screen>
        <Chips
          label="Bill to"
          options={owners.map((o) => o.name)}
          value={owner?.name}
          onChange={(n) => {
            setOwnerId(owners.find((o) => o.name === n)?.id);
            setLines([]);
            setPulled([]);
          }}
        />

        <Section title="Lines">
          {lines.length === 0 ? (
            <Body muted>Add livery, services or anything else below.</Body>
          ) : (
            <Card style={{ paddingVertical: 4 }}>
              {lines.map((l) => (
                <Row key={l.id} style={{ paddingVertical: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: fonts.sansMedium, fontSize: 14, color: colors.ink }}>{l.description}</Text>
                    <Small>
                      {l.qty} × {money(l.unitPrice)}
                    </Small>
                  </View>
                  <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.ink }}>
                    {money(l.qty * l.unitPrice)}
                  </Text>
                  <IconButton
                    name="x"
                    color={colors.faint}
                    onPress={() =>
                      setLines((ls) => ls.filter((x) => x.id !== l.id && !(feeLines.includes(l.id) && feeLines.includes(x.id))))
                    }
                  />
                </Row>
              ))}
              <Row
                style={{
                  justifyContent: 'space-between',
                  borderTopWidth: 0.5,
                  borderTopColor: colors.stone,
                  paddingVertical: 10,
                }}
              >
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>Total</Text>
                <Text style={{ fontFamily: fonts.serif, fontSize: 22, color: colors.forest }}>{money(total)}</Text>
              </Row>
            </Card>
          )}
        </Section>

        {feeDue && !feeAdded && (
          <Section title="Hoof & Home set-up fee">
            <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
              <Small style={{ flex: 1 }}>
                This is {owner?.name}’s first invoice, so the one-off Hoof & Home setup fee goes on it
                {LIVERY_FEE_PERCENT_OFF > 0 ? ` (${LIVERY_FEE_PERCENT_OFF}% off for now)` : ''}.
              </Small>
              <Button
                small
                variant="secondary"
                icon="plus"
                label={LIVERY_FEE_PERCENT_OFF >= 100 ? 'Add (free)' : money(liveryFeeAfterDiscount(feeDue.amount))}
                onPress={() => {
                  const added = setupFeeLines(feeDue.amount).map((l) => ({ id: uid('l'), ...l }));
                  setLines((ls) => [...ls, ...added]);
                  setFeeLines(added.map((l) => l.id));
                }}
              />
            </Row>
          </Section>
        )}

        {pending.length > 0 && (
          <Section title="Requested services not yet billed">
            {pending.map((r) => {
              const s = db.services.find((x) => x.id === r.serviceId);
              const h = db.horses.find((x) => x.id === r.horseId);
              return (
                <Row key={r.id} style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
                  <Small style={{ flex: 1 }}>
                    {withQty(s?.name ?? '', r.quantity)} · {h?.name} · {formatDate(r.date)}
                  </Small>
                  <Button
                    small
                    variant="secondary"
                    icon="plus"
                    label={s ? money(s.price * (r.quantity ?? 1)) : 'Add'}
                    onPress={() => {
                      if (s)
                        addLine(`${s.name} — ${h?.name} (${formatDate(r.date, { weekday: false })})`, r.quantity ?? 1, s.price);
                      setPulled((p) => [...p, r.id]);
                    }}
                  />
                </Row>
              );
            })}
          </Section>
        )}

        {unbilledLessons.length > 0 && (
          <Section title="Lessons not yet billed">
            {unbilledLessons.map((l) => {
              const h = db.horses.find((x) => x.id === l.booking?.horseId);
              const label = `Lesson${h ? ` — ${h.name}` : ''} (${formatDate(l.date, { weekday: false })}, ${lessonLabel(l.time, l.minutes)})`;
              return (
                <Row key={l.id} style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
                  <Small style={{ flex: 1 }}>
                    Lesson{h ? ` · ${h.name}` : ''} · {formatDate(l.date)} · {lessonLabel(l.time, l.minutes)}
                  </Small>
                  <Button
                    small
                    variant="secondary"
                    icon="plus"
                    label={money(lessonCost(db.yard, l.minutes))}
                    onPress={() => {
                      addLine(label, 1, lessonCost(db.yard, l.minutes));
                      setPulledLessons((p) => [...p, l.id]);
                    }}
                  />
                </Row>
              );
            })}
          </Section>
        )}

        <Section title="Quick add" action={{ label: 'Edit prices', onPress: () => router.push('/pricing') }}>
          <Small style={{ marginBottom: space.sm }}>Livery</Small>
          <Row style={{ flexWrap: 'wrap', marginBottom: space.md }}>
            {horses.map((h) => (
              <React.Fragment key={h.id}>
                <Button
                  small
                  variant="secondary"
                  icon="home"
                  label={`${h.livery} livery — ${h.name} · ${money(db.yard.liveryPrices[h.livery])}`}
                  onPress={() => setLines((ls) => [...ls, liveryLine(db, h, billMonth)])}
                />
                <Button
                  small
                  variant="ghost"
                  label={`Part month — ${h.name}`}
                  onPress={() => {
                    setPartFor(partFor === h.id ? undefined : h.id);
                    setPartDays('');
                  }}
                />
              </React.Fragment>
            ))}
          </Row>
          {(() => {
            const h = horses.find((x) => x.id === partFor);
            if (!h) return null;
            const days = Math.floor(Number(partDays));
            const ok = days > 0 && days < monthDays;
            const monthly = db.yard.liveryPrices[h.livery];
            const usual = dailyRate(monthly, billMonth);
            const daily = Number(partDaily.replace(/[^\d.]/g, ''));
            const ownRate = partDaily.trim() !== '' && daily > 0;
            return (
              <Card tone="moss" style={{ marginBottom: space.md }}>
                <Small style={{ marginBottom: space.sm }}>
                  {h.name}'s {h.livery.toLowerCase()} livery is {money(monthly)} a month. {monthName(billMonth)} has {monthDays}{' '}
                  days. For a horse that arrived or left part way through, enter the days to charge. The price is worked out from
                  the monthly fee, or you can set your own daily charge.
                </Small>
                <Field
                  label="Days to charge"
                  keyboardType="number-pad"
                  value={partDays}
                  onChangeText={setPartDays}
                  placeholder={`1 to ${monthDays - 1}`}
                />
                <Field
                  label="Daily charge (optional)"
                  keyboardType="decimal-pad"
                  value={partDaily}
                  onChangeText={setPartDaily}
                  placeholder={`${money(usual)} from the monthly fee`}
                />
                {ok && (
                  <Body style={{ marginBottom: space.sm }}>
                    {ownRate
                      ? `${days} days at ${money(daily)} a day = ${money(days * daily)}`
                      : `${days} of ${monthDays} days = ${money(partMonth(monthly, days, billMonth))}`}
                  </Body>
                )}
                <Button
                  small
                  label="Add part month"
                  disabled={!ok}
                  onPress={() => {
                    if (!ok) return;
                    setLines((ls) => [...ls, liveryLine(db, h, billMonth, days, ownRate ? daily : undefined)]);
                    setPartFor(undefined);
                    setPartDays('');
                    setPartDaily('');
                  }}
                />
              </Card>
            );
          })()}
          {priceGroups(db.services).map(([cat, items]) => (
            <View key={cat} style={{ marginBottom: space.md }}>
              <Small style={{ marginBottom: space.sm }}>{cat}</Small>
              <Row style={{ flexWrap: 'wrap' }}>
                {items.map((s) => (
                  <Button
                    key={s.id}
                    small
                    variant="secondary"
                    label={`${s.name} · ${money(s.price)}`}
                    onPress={() => addLine(s.name, 1, s.price)}
                  />
                ))}
              </Row>
            </View>
          ))}
        </Section>

        <Section title="Custom line">
          <Field label="Description" value={desc} onChangeText={setDesc} placeholder="e.g. Full livery — Bramble (Jan)" />
          <Row>
            <View style={{ width: 90 }}>
              <Field label="Qty" keyboardType="number-pad" value={qty} onChangeText={(v) => setQty(v.replace(/[^\d.]/g, ''))} />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Price each (£)"
                keyboardType="decimal-pad"
                value={price}
                onChangeText={(v) => setPrice(v.replace(/[^\d.]/g, ''))}
              />
            </View>
          </Row>
          <Button
            small
            variant="secondary"
            icon="plus"
            label="Add line"
            disabled={!desc.trim() || !price}
            onPress={() => {
              addLine(desc.trim(), Number(qty) || 1, Number(price) || 0);
              setDesc('');
              setPrice('');
              setQty('1');
            }}
          />
        </Section>

        <DateField label="Issued" value={issued} onChange={setIssued} />
        <DateField label="Due" value={due} onChange={setDue} />
        <Field
          label="Note to owner (optional)"
          multiline
          value={note}
          onChangeText={setNote}
          placeholder="e.g. Bank details: Willowbrook Farm, 00-00-00 12345678"
        />

        <Button
          label={`Send invoice${total ? ` · ${money(total)}` : ''}`}
          icon="send"
          onPress={() => save(true)}
          disabled={!lines.length}
        />
        <Spacer h={space.sm} />
        <Button variant="secondary" label="Save as draft" onPress={() => save(false)} disabled={!lines.length} />
      </Screen>
    </>
  );
}

export default only(['yard'], NewInvoice, 'billing');
