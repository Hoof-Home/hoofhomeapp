import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { dailyRate, daysInMonth, isSetupFee, liveryPrice, monthName, partMonth, shownLines, sum } from '@/data/billing';
import { useCards } from '@/data/cards';
import { useStore } from '@/data/store';
import type { DB, Horse, Invoice, InvoiceLine } from '@/data/types';
import {
  formatDate,
  invoiceOutstanding,
  invoicePaid,
  invoiceTotal,
  money,
  parseDate,
  personName,
  plural,
  priceGroups,
  today,
  uid,
} from '@/data/util';
import { colors, fonts, radius, space, tabular } from '@/theme';

import { type Press, eased } from './press';
import { Sheet } from './Sheet';
import { StoredImage } from './StoredImage';
import {
  Body,
  Button,
  Card,
  Columns,
  Eyebrow,
  Field,
  Figure,
  Heading,
  IconButton,
  KeyValue,
  LinkText,
  ListItem,
  Pill,
  Row,
  Segmented,
  Small,
  Stepper,
  Strong,
  Tick,
  styles,
} from './ui';

/* ---------- Where an invoice has got to ---------- */

export type InvoiceState = 'draft' | 'paid' | 'overdue' | 'part' | 'unpaid';

export function invoiceState(db: DB, inv: Invoice): InvoiceState {
  if (inv.status === 'Draft') return 'draft';
  const left = invoiceOutstanding(db, inv);
  if (left <= 0.005) return 'paid';
  if (inv.due < today()) return 'overdue';
  return left < invoiceTotal(inv) - 0.005 ? 'part' : 'unpaid';
}

const STATES: Record<InvoiceState, { label: string; tone: 'oat' | 'moss' | 'rose' | 'saddle' }> = {
  draft: { label: 'Draft', tone: 'oat' },
  paid: { label: 'Paid', tone: 'moss' },
  overdue: { label: 'Overdue', tone: 'rose' },
  part: { label: 'Part paid', tone: 'saddle' },
  unpaid: { label: 'Unpaid', tone: 'saddle' },
};

export function InvoicePill({ state, end }: { state: InvoiceState; end?: boolean }) {
  return <Pill {...STATES[state]} end={end} />;
}

/** "due today", "due in 5 days", "3 days late". */
export function dueWords(due: string): string {
  const days = Math.round((parseDate(due).getTime() - parseDate(today()).getTime()) / 86400000);
  if (days === 0) return 'due today';
  if (days === 1) return 'due tomorrow';
  return days > 0 ? `due in ${days} days` : `${plural(-days, 'day')} late`;
}

/** Money at the end of a row. The figures line up down the page. */
export function Amount({ value, color = colors.ink }: { value: number; color?: string }) {
  return <Strong style={[tabular, { color }]}>{money(value)}</Strong>;
}

/* ---------- The invoice itself ---------- */

/** An invoice as the horse owner gets it: who it's from, what it's for, what's left to pay and how to pay it. */
export function InvoicePaper({ inv }: { inv: Invoice }) {
  const { db } = useStore();
  const pay = db.yard.payment ?? {};
  const byCard = !!useCards()?.ready || !!pay.cardLink;
  const logo = db.yard.brand?.logo;
  const state = invoiceState(db, inv);
  const total = invoiceTotal(inv);
  const paid = invoicePaid(db, inv);
  const left = invoiceOutstanding(db, inv);
  const open = state !== 'paid';
  const settled = db.payments.filter((p) => p.invoiceId === inv.id).sort((a, b) => b.date.localeCompare(a.date))[0];
  const line = { paddingVertical: 11, alignItems: 'flex-start' } as const;
  return (
    <Card style={{ paddingHorizontal: 20, paddingVertical: 22 }}>
      <Row style={{ alignItems: 'flex-start' }} gap={space.md}>
        {!!logo && <StoredImage uri={logo} resizeMode="contain" style={{ width: 44, height: 44, borderRadius: 8 }} />}
        <View style={{ flex: 1 }}>
          <Strong>{db.yard.name}</Strong>
          {!!db.yard.address && <Small>{db.yard.address}</Small>}
        </View>
        <InvoicePill state={state} />
      </Row>

      <View style={{ marginTop: 22, marginBottom: 18 }}>
        <Figure size={36}>{money(open ? left : total)}</Figure>
        <Small style={state === 'overdue' ? { color: colors.rose, fontFamily: fonts.sansBold } : undefined}>
          {state === 'paid'
            ? settled
              ? `Paid on ${formatDate(settled.date, { year: true })}`
              : 'Nothing to pay'
            : `${paid > 0.005 ? `Left to pay of ${money(total)}, ` : ''}${dueWords(inv.due)}`.replace(/^./, (c) =>
                c.toUpperCase(),
              )}
        </Small>
      </View>

      <View style={{ borderTopWidth: 1, borderTopColor: colors.oat }}>
        <KeyValue label="To" value={personName(db, inv.ownerId)} />
        <KeyValue label="Invoice" value={inv.number} />
        <KeyValue
          label={inv.status === 'Draft' ? 'Dated' : 'Sent'}
          value={`${formatDate(inv.issued, { year: true })}${inv.edited ? `, updated ${formatDate(inv.edited)}` : ''}`}
        />
        <KeyValue label="To be paid by" value={formatDate(inv.due, { year: true })} last />
      </View>

      <View style={{ marginTop: 14, borderTopWidth: 1.5, borderTopColor: colors.stone }}>
        {shownLines(inv).map((l) => (
          <Row key={l.id} style={[line, styles.listDivider]} gap={space.md}>
            <View style={{ flex: 1 }}>
              <Text style={styles.listTitle}>{l.description}</Text>
              {l.qty !== 1 && (
                <Small>
                  {l.qty} × {money(l.unitPrice)}
                </Small>
              )}
            </View>
            <Text style={[styles.listTitle, tabular]}>{money(l.qty * l.unitPrice)}</Text>
          </Row>
        ))}
        <Row style={{ justifyContent: 'space-between', paddingTop: 13 }}>
          <Strong>Total</Strong>
          <Amount value={total} />
        </Row>
        {paid > 0.005 && (
          <>
            <Row style={{ justifyContent: 'space-between', paddingTop: 6 }}>
              <Body muted>Paid</Body>
              <Body muted style={tabular}>
                {money(-paid)}
              </Body>
            </Row>
            {left > 0.005 && (
              <Row style={{ justifyContent: 'space-between', paddingTop: 6 }}>
                <Strong style={{ color: colors.saddle }}>Left to pay</Strong>
                <Amount value={left} color={colors.saddle} />
              </Row>
            )}
          </>
        )}
      </View>

      {!!inv.note && (
        <View style={{ marginTop: 18, padding: 14, borderRadius: radius.sm, backgroundColor: colors.linen }}>
          <Body>{inv.note}</Body>
        </View>
      )}

      {open && !!(pay.sortCode && pay.accountNumber) && (
        <View style={{ marginTop: 22 }}>
          <Eyebrow>How to pay</Eyebrow>
          <View style={{ marginTop: 4 }}>
            {!!pay.accountName && <KeyValue label="Account name" value={pay.accountName} />}
            <KeyValue label="Sort code" value={pay.sortCode} />
            <KeyValue label="Account number" value={pay.accountNumber} />
            <KeyValue label="Reference" value={inv.number} last={!byCard} />
            {byCard && <KeyValue label="Or by card" value="Online, from the Pay button in the app" last />}
          </View>
        </View>
      )}
    </Card>
  );
}

/* ---------- Choosing what goes on it ---------- */

/** Something that can go on an invoice, with a tick for whether it does. A link of its own goes underneath, never inside. */
export function BillRow({
  on,
  onChange,
  title,
  sub,
  amount,
  link,
  last,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  title: string;
  sub?: string;
  amount: number;
  link?: { label: string; onPress: () => void };
  last?: boolean;
}) {
  return (
    <View style={!last && styles.listDivider}>
      <Pressable
        onPress={() => onChange(!on)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        aria-checked={on}
        accessibilityLabel={[title, sub, money(amount)].filter(Boolean).join(', ')}
        style={({ pressed }: Press) => [
          { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: 10 },
          eased,
          pressed && { opacity: 0.6 },
        ]}
      >
        <Tick on={on} />
        <View style={{ flex: 1 }}>
          <Text style={styles.listTitle}>{title}</Text>
          {!!sub && <Small>{sub}</Small>}
        </View>
        <Amount value={amount} color={on ? colors.ink : colors.muted} />
      </Pressable>
      {link && (
        <View style={{ marginLeft: 36, marginTop: -8, marginBottom: 8, alignItems: 'flex-start' }}>
          <LinkText label={link.label} onPress={link.onPress} />
        </View>
      )}
    </View>
  );
}

/** Some of a month: how many days to charge and, if it isn't a share of the monthly price, how much a day. No days: no charge. */
export type Part = { days: number; daily?: number };

/** "18 of 31 days", "18 days at £15.00 a day". */
export const partWords = (p: Part, month: string) =>
  !p.days
    ? 'Not charged this month'
    : p.daily
      ? `${plural(p.days, 'day')} at ${money(p.daily)} a day`
      : `${p.days} of ${daysInMonth(month)} days`;

/** For a horse that came or went part way through the month. */
export function PartMonth({
  horse,
  month,
  value,
  onSave,
  onClose,
  canSkip,
}: {
  horse: Horse;
  month: string;
  value?: Part;
  /** The whole month when there's nothing to save. */
  onSave: (p: Part | undefined) => void;
  onClose: () => void;
  /** Offers to leave the horse off for the month. */
  canSkip?: boolean;
}) {
  const { db } = useStore();
  const [days, setDays] = useState(value?.days ? String(value.days) : '');
  const [rate, setRate] = useState(value?.daily ? value.daily.toFixed(2) : '');
  const monthly = liveryPrice(db, horse);
  const all = daysInMonth(month);
  const name = monthName(month).split(' ')[0];
  const n = Math.floor(Number(days));
  const ok = n > 0 && n < all;
  const daily = Number(rate) > 0 ? Number(rate) : undefined;
  const cost = daily ? n * daily : partMonth(monthly, n, month);
  const save = (p: Part | undefined) => {
    onSave(p);
    onClose();
  };
  return (
    <Sheet
      onClose={onClose}
      title={`${horse.name}: part of ${name}`}
      note={`For a horse that came or left part way through. ${horse.livery} livery is ${money(monthly)} a month.`}
      footer={
        <Button
          label={ok ? `Charge ${plural(n, 'day')} · ${money(cost)}` : 'Charge part of the month'}
          disabled={!ok}
          onPress={() => save({ days: n, daily })}
        />
      }
    >
      <Columns min={130}>
        <Field
          label="Days to charge"
          keyboardType="number-pad"
          value={days}
          onChangeText={(v) => setDays(v.replace(/\D/g, ''))}
          placeholder={`1 to ${all - 1}`}
          problem={days && !ok ? `${name} has ${all} days` : undefined}
          autoFocus
        />
        <Field
          label="Price a day"
          prefix="£"
          keyboardType="decimal-pad"
          value={rate}
          onChangeText={(v) => setRate(v.replace(/[^\d.]/g, ''))}
          placeholder={dailyRate(monthly, month).toFixed(2)}
        />
      </Columns>
      <Small style={{ marginTop: -6 }}>
        {ok
          ? `That’s ${all - n + 1} to ${all} ${name} if ${horse.name} has just come, or 1 to ${n} ${name} if they’ve left.`
          : 'Leave the price as it is to charge a fair share of the month.'}
      </Small>
      {(!!value || canSkip) && (
        <Row gap={space.xl} style={{ marginTop: space.lg, flexWrap: 'wrap' }}>
          {!!value && <LinkText label="Charge the whole month" onPress={() => save(undefined)} />}
          {canSkip && value?.days !== 0 && <LinkText label="Don’t charge this month" onPress={() => save({ days: 0 })} />}
        </Row>
      )}
    </Sheet>
  );
}

/** One line typed in by hand: what it's for, how many and how much. Or money off. */
export function LineSheet({
  line,
  title = line ? 'Change this line' : 'Something else',
  onSave,
  onClose,
}: {
  title?: string;
  /** The one being changed; none for a new one. */
  line?: InvoiceLine;
  onSave: (l: InvoiceLine) => void;
  onClose: () => void;
}) {
  const [what, setWhat] = useState(line?.description ?? '');
  const [qty, setQty] = useState(String(line?.qty ?? 1));
  const [price, setPrice] = useState(line?.unitPrice ? Math.abs(line.unitPrice).toFixed(2) : '');
  const [kind, setKind] = useState<'charge' | 'off'>(line && line.unitPrice < 0 ? 'off' : 'charge');
  const each = Math.round((Number(price) || 0) * 100) / 100;
  const n = Number(qty) || 0;
  const unitPrice = kind === 'off' ? -each : each;
  const ready = !!what.trim() && n > 0 && price !== '';
  const number = (v: string) => v.replace(/[^\d.]/g, '');
  return (
    <Sheet
      onClose={onClose}
      title={title}
      footer={
        <Button
          label={`${line ? 'Save' : 'Add it'}${ready ? ` · ${money(n * unitPrice)}` : ''}`}
          disabled={!ready}
          onPress={() => {
            onSave({ id: line?.id ?? uid('l'), description: what.trim(), qty: n, unitPrice, from: line?.from });
            onClose();
          }}
        />
      }
    >
      <Segmented
        label="Charge or money off"
        options={[
          { key: 'charge', label: 'Charge' },
          { key: 'off', label: 'Money off' },
        ]}
        value={kind}
        onChange={setKind}
      />
      <Field
        label="What’s it for?"
        value={what}
        onChangeText={setWhat}
        placeholder={kind === 'off' ? 'e.g. Away for a week' : 'e.g. Rug wash'}
        autoFocus={!line}
      />
      <Columns min={120}>
        <Field
          label="How many"
          keyboardType="decimal-pad"
          value={qty}
          onChangeText={(v) => setQty(number(v))}
          selectTextOnFocus
        />
        <Field
          label={n === 1 ? (kind === 'off' ? 'Amount off' : 'Price') : 'Price each'}
          prefix="£"
          keyboardType="decimal-pad"
          value={price}
          onChangeText={(v) => setPrice(number(v))}
          placeholder="0.00"
        />
      </Columns>
    </Sheet>
  );
}

/** The yard's price list, with how many of each to put on the invoice. */
function FromPrices({
  lines,
  onChange,
  onClose,
}: {
  lines: InvoiceLine[];
  onChange: (l: InvoiceLine[]) => void;
  onClose: () => void;
}) {
  const { db } = useStore();
  const count = lines.reduce((n, l) => n + (l.from?.price ? l.qty : 0), 0);
  const set = (id: string, name: string, price: number, qty: number) => {
    const has = lines.find((l) => l.from?.price === id);
    if (has) onChange(qty ? lines.map((l) => (l === has ? { ...l, qty } : l)) : lines.filter((l) => l !== has));
    else if (qty) onChange([...lines, { id: uid('l'), description: name, qty, unitPrice: price, from: { price: id } }]);
  };
  return (
    <Sheet
      onClose={onClose}
      title="From your prices"
      footer={<Button label={count ? `Add ${plural(count, 'item')}` : 'Done'} onPress={onClose} />}
    >
      {priceGroups(db.services).map(([category, items]) => (
        <View key={category} style={{ marginBottom: space.lg }}>
          <Heading style={{ fontSize: 17 }}>{category}</Heading>
          {items.map((s, i) => (
            <Row
              key={s.id}
              gap={space.md}
              style={[{ minHeight: 60, paddingVertical: 8 }, i < items.length - 1 && styles.listDivider]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.listTitle}>{s.name}</Text>
                <Small>
                  {money(s.price)}
                  {s.unit && s.unit !== 'each' ? ` ${s.unit}` : ''}
                </Small>
              </View>
              <Stepper
                label={s.name}
                value={lines.find((l) => l.from?.price === s.id)?.qty ?? 0}
                onChange={(n) => set(s.id, s.name, s.price, n)}
              />
            </Row>
          ))}
        </View>
      ))}
    </Sheet>
  );
}

/** Lines the yard owner puts on themselves: from the price list or typed in. Tap one to change it. */
export function Lines({ lines, onChange }: { lines: InvoiceLine[]; onChange: (l: InvoiceLine[]) => void }) {
  const { db } = useStore();
  const [open, setOpen] = useState<'prices' | 'new' | InvoiceLine>();
  const close = () => setOpen(undefined);
  // An old set-up fee and the same amount off come off together.
  const takeOff = (l: InvoiceLine) => onChange(lines.filter((x) => (isSetupFee(l) ? !isSetupFee(x) : x.id !== l.id)));
  return (
    <>
      {lines.length > 0 && (
        <Card list style={{ marginBottom: space.md }}>
          {lines.map((l, i) => (
            <ListItem
              key={l.id}
              last={i === lines.length - 1}
              title={l.description}
              subtitle={l.qty !== 1 ? `${l.qty} × ${money(l.unitPrice)}` : undefined}
              right={<Amount value={l.qty * l.unitPrice} />}
              onPress={() => setOpen(l)}
              side={
                <IconButton
                  name="x"
                  size={18}
                  color={colors.muted}
                  label={`Take off ${l.description}`}
                  onPress={() => takeOff(l)}
                />
              }
            />
          ))}
        </Card>
      )}
      <Row style={{ flexWrap: 'wrap' }}>
        {db.services.length > 0 && (
          <Button small variant="secondary" icon="tag" label="From your prices" onPress={() => setOpen('prices')} />
        )}
        <Button small variant="secondary" icon="plus" label="Something else" onPress={() => setOpen('new')} />
      </Row>
      {open === 'prices' && <FromPrices lines={lines} onChange={onChange} onClose={close} />}
      {!!open && open !== 'prices' && (
        <LineSheet
          line={open === 'new' ? undefined : open}
          onClose={close}
          onSave={(l) => onChange(open === 'new' ? [...lines, l] : lines.map((x) => (x.id === l.id ? l : x)))}
        />
      )}
    </>
  );
}

/** What it all comes to, above the buttons. */
export function TotalRow({ lines, label = 'Total' }: { lines: { qty: number; unitPrice: number }[]; label?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
      <Strong>{label}</Strong>
      <Figure size={22}>{money(sum(lines))}</Figure>
    </Row>
  );
}
