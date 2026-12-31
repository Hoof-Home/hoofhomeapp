import { router } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { payByCard, useCards } from '@/data/cards';
import { on } from '@/data/features';
import { notifyPayment } from '@/data/notify';
import { thankForPayment } from '@/data/requests';
import { canCopy, copyText } from '@/data/share';
import { useStore } from '@/data/store';
import type { Invoice } from '@/data/types';
import { invoiceOutstanding, money, personName, today, uid } from '@/data/util';
import { colors, space } from '@/theme';

import { Sheet } from './Sheet';
import { toast } from './Toast';
import { Button, Chips, DateField, Empty, Field, Heading, IconButton, Row, Small, styles } from './ui';

const METHODS = ['Bank transfer', 'Card', 'Cash', 'Standing order'] as const;

/** Bank details an owner can copy one by one into their bank's app. */
function CopyRow({ label, value, copy = value, last }: { label: string; value: string; copy?: string; last?: boolean }) {
  return (
    <Row gap={space.sm} style={[{ minHeight: 54 }, !last && styles.listDivider]}>
      <View style={{ flex: 1 }}>
        <Small>{label}</Small>
        <Text selectable style={styles.strong}>
          {value}
        </Text>
      </View>
      {canCopy && (
        <IconButton
          name="copy"
          size={18}
          color={colors.saddle}
          label={`Copy ${label.toLowerCase()}`}
          onPress={() => copyText(copy, label)}
        />
      )}
    </Row>
  );
}

/** How a horse owner pays: the yard's card page, or a bank transfer with everything ready to copy. Then they say it's sent. */
export function PaySheet({ inv, onClose }: { inv: Invoice; onClose: () => void }) {
  const { db, mutate, backend } = useStore();
  const pay = db.yard.payment ?? {};
  const hasBank = !!(pay.sortCode && pay.accountNumber);
  // The sample yard shows what paying by card is like without a payment provider behind it.
  const pretend = backend === 'demo' && !pay.cardLink;
  // In the app, into the yard's own account with Stripe, if it takes cards that way. If not, its own link, if it has one.
  const inApp = !!useCards()?.ready;
  const hasCard = inApp || !!pay.cardLink || pretend;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [wentToCard, setWentToCard] = useState(false);
  const left = invoiceOutstanding(db, inv);
  const amount = money(left);

  const sent = (method: string) => {
    mutate((d) => {
      const x = d.invoices.find((y) => y.id === inv.id);
      if (!x) return;
      x.paidClaim = { at: today(), method };
      notifyPayment(d, x, 'claim', left, method);
    });
    onClose();
    toast(`${db.yard.name} will check it’s arrived`);
  };
  const goToStripe = async () => {
    setBusy(true);
    setProblem(undefined);
    const r = await payByCard(db.yard.id, inv.id);
    if (r.done) {
      onClose();
      return toast('That’s paid already. Thank you');
    }
    // Stripe's page is on its way. If it opens on top of this one, this has to be ready for when it's closed.
    if (!r.problem) return void setTimeout(() => setBusy(false), 5000);
    setBusy(false);
    setProblem(r.problem);
  };
  const byCard = () => {
    if (inApp) return void goToStripe();
    if (pay.cardLink) {
      Linking.openURL(pay.cardLink);
      setWentToCard(true);
      return;
    }
    mutate((d) => {
      const x = d.invoices.find((y) => y.id === inv.id);
      if (!x) return;
      d.payments.push({
        id: uid('pay'),
        ownerId: x.ownerId,
        amount: Math.round(left * 100) / 100,
        date: today(),
        method: 'Card',
        invoiceId: x.id,
      });
      x.paidClaim = undefined;
      notifyPayment(d, x, 'card', left, 'Card');
    });
    onClose();
    toast(`${amount} paid`);
  };

  if (wentToCard)
    return (
      <Sheet
        onClose={onClose}
        title="Did it go through?"
        note={`Once you’ve paid ${amount} on the card page, let ${db.yard.name} know.`}
        footer={
          <Row>
            <Button variant="secondary" label="Not yet" onPress={() => setWentToCard(false)} style={{ flex: 1 }} />
            <Button icon="check" label="Yes, it’s paid" onPress={() => sent('Card')} style={{ flex: 1.4 }} />
          </Row>
        }
      />
    );

  return (
    <Sheet
      onClose={onClose}
      title={`Pay ${amount}`}
      note={`Invoice ${inv.number}, ${db.yard.name}`}
      footer={
        hasBank ? (
          <Button
            variant={hasCard ? 'secondary' : 'primary'}
            icon="check"
            label="I’ve sent the transfer"
            onPress={() => sent('Bank transfer')}
          />
        ) : undefined
      }
    >
      {hasCard && (
        <>
          <Button icon="credit-card" label={`Pay ${amount} by card`} busy={busy} onPress={byCard} />
          {!!problem && <Small style={{ marginTop: space.sm, textAlign: 'center', color: colors.rose }}>{problem}</Small>}
          <Small style={{ marginTop: space.sm, textAlign: 'center' }}>
            {pretend
              ? 'This is the sample yard, so no money moves.'
              : inApp
                ? `Opens a secure Stripe page. ${db.yard.name} is told when it’s paid. This is being tried out: only pretend cards work, and no money moves.`
                : `Opens ${db.yard.name}’s secure Stripe page. Put ${inv.number} as the reference.`}
          </Small>
        </>
      )}
      {hasBank && (
        <View style={{ marginTop: hasCard ? space.xl : 0 }}>
          {hasCard && <Heading>Or by bank transfer</Heading>}
          {!!pay.accountName && <CopyRow label="Account name" value={pay.accountName} />}
          <CopyRow label="Sort code" value={pay.sortCode!} copy={pay.sortCode!.replace(/\D/g, '')} />
          <CopyRow label="Account number" value={pay.accountNumber!} />
          <CopyRow label="Reference" value={inv.number} />
          <CopyRow label="Amount" value={amount} copy={left.toFixed(2)} last />
        </View>
      )}
      {!hasBank && !hasCard && (
        <Empty
          icon="credit-card"
          title={`Ask ${db.yard.name} how to pay`}
          text="They haven’t put their bank details on yet."
          action={
            on(db, 'messages')
              ? {
                  label: 'Send a message',
                  onPress: () => {
                    onClose();
                    router.push(`/thread/${inv.ownerId}`);
                  },
                }
              : undefined
          }
        />
      )}
    </Sheet>
  );
}

/** The yard owner notes down money that's come in for an invoice. */
export function RecordPayment({ inv, onClose }: { inv: Invoice; onClose: () => void }) {
  const { db, mutate } = useStore();
  const left = invoiceOutstanding(db, inv);
  const [amount, setAmount] = useState(left.toFixed(2));
  const [method, setMethod] = useState<(typeof METHODS)[number]>(
    METHODS.find((m) => m === inv.paidClaim?.method) ?? 'Bank transfer',
  );
  const [date, setDate] = useState(today());
  const value = Math.round((Number(amount) || 0) * 100) / 100;
  const first = personName(db, inv.ownerId).split(' ')[0];

  const save = () => {
    const id = uid('pay');
    const claim = inv.paidClaim;
    mutate((d) => {
      d.payments.push({ id, ownerId: inv.ownerId, amount: value, date, method, invoiceId: inv.id });
      const x = d.invoices.find((y) => y.id === inv.id);
      if (!x) return;
      x.paidClaim = undefined;
      thankForPayment(d, x, id, value);
    });
    onClose();
    toast(`${money(value)} from ${first} recorded`, {
      undo: () =>
        mutate((d) => {
          d.payments = d.payments.filter((p) => p.id !== id);
          d.notifications = d.notifications.filter((n) => n.key !== `paid:${id}`);
          const x = d.invoices.find((y) => y.id === inv.id);
          if (x) x.paidClaim = claim;
        }),
    });
  };

  return (
    <Sheet
      onClose={onClose}
      title="Record a payment"
      note={`${money(left)} left to pay on ${inv.number}`}
      footer={
        <Button
          icon="check"
          label={value > 0 ? `Record ${money(value)}` : 'Record payment'}
          disabled={!(value > 0)}
          onPress={save}
        />
      }
    >
      <Field
        label="How much?"
        prefix="£"
        keyboardType="decimal-pad"
        value={amount}
        onChangeText={(v) => setAmount(v.replace(/[^\d.]/g, ''))}
        selectTextOnFocus
        hint={
          value > left + 0.005
            ? `${money(value - left)} more than the invoice. It goes towards ${first}’s balance.`
            : value > 0 && value < left - 0.005
              ? `Leaves ${money(left - value)} to pay.`
              : undefined
        }
      />
      <Chips label="How did they pay?" options={METHODS} value={method} onChange={setMethod} />
      <DateField label="When did it arrive?" value={date} onChange={setDate} />
    </Sheet>
  );
}
