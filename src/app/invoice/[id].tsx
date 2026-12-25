import { deleteDraft, notifyInvoiceChanged, sendInvoice } from '@/data/billing';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import {
  Body,
  Button,
  Card,
  Chips,
  DateField,
  Empty,
  Eyebrow,
  Field,
  KeyValue,
  Pill,
  Row,
  Screen,
  Section,
  Small,
  Spacer,
  Title,
  confirm,
} from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { goBack } from '@/data/nav';
import { notifyPayment } from '@/data/notify';
import { formatDate, invoiceOutstanding, invoicePaid, invoiceTotal, money, parseDate, personName, today, uid } from '@/data/util';
import { colors, fonts, space } from '@/theme';
import { only } from '@/components/guards';
import { InvoiceEditor } from '@/components/InvoiceEditor';

/** "Due in 5 days", "Due today", "3 days overdue". */
function dueText(due: string): string {
  const days = Math.round((parseDate(due).getTime() - parseDate(today()).getTime()) / 86400000);
  if (days === 0) return 'Due today';
  if (days > 0) return `Due in ${days} day${days === 1 ? '' : 's'}`;
  return `${-days} day${days === -1 ? '' : 's'} overdue`;
}

const METHODS = ['Bank transfer', 'Card', 'Cash', 'Standing order'] as const;

function InvoiceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, mutate, backend } = useStore();
  const me = useMe();
  const inv = db.invoices.find((i) => i.id === id);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<string>(inv?.paidClaim?.method ?? 'Bank transfer');
  const [paying, setPaying] = useState(false);
  const [openedCardLink, setOpenedCardLink] = useState(false);
  const [changingDue, setChangingDue] = useState(false);
  const [newDue, setNewDue] = useState(inv?.due ?? today());
  const [editing, setEditing] = useState(false);

  if (!inv)
    return (
      <Screen>
        <Empty text="Invoice not found." />
      </Screen>
    );
  // Horse owners only see their own invoices, once sent.
  if (me.role === 'owner' && (inv.ownerId !== me.id || inv.status === 'Draft'))
    return (
      <Screen>
        <Empty icon="lock" text="You can only see your own invoices." />
      </Screen>
    );
  const owner = db.users.find((u) => u.id === inv.ownerId);
  const total = invoiceTotal(inv);
  const paid = invoicePaid(db, inv);
  const outstanding = invoiceOutstanding(db, inv);
  const isYard = me.role === 'yard';
  const payments = db.payments.filter((p) => p.invoiceId === inv.id);

  const recordPayment = () => {
    const amt = Number(amount || outstanding);
    if (!amt) return;
    mutate((d) => {
      d.payments.push({
        id: uid('pay'),
        ownerId: inv.ownerId,
        amount: Math.round(amt * 100) / 100,
        date: today(),
        method,
        invoiceId: inv.id,
      });
      const x = d.invoices.find((y) => y.id === inv.id);
      if (x) x.paidClaim = undefined;
    });
    setAmount('');
  };

  const pay = db.yard.payment ?? {};
  const hasBank = !!(pay.sortCode && pay.accountNumber);

  const payByCardDemo = () =>
    confirm(
      `Pay ${money(outstanding)} by card? In this demo the payment is recorded straight away. Real card payments arrive once the app is connected to a payment provider.`,
      () => {
        mutate((d) => {
          d.payments.push({
            id: uid('pay'),
            ownerId: inv.ownerId,
            amount: Math.round(outstanding * 100) / 100,
            date: today(),
            method: 'Card',
            invoiceId: inv.id,
          });
          const x = d.invoices.find((y) => y.id === inv.id);
          if (x) {
            x.paidClaim = undefined;
            notifyPayment(d, x, 'card', outstanding, 'Card');
          }
        });
        setPaying(false);
      },
      `Pay ${money(outstanding)}`,
    );

  const claimPaid = (how: string) => {
    mutate((d) => {
      const x = d.invoices.find((y) => y.id === inv.id);
      if (x) {
        x.paidClaim = { at: today(), method: how };
        notifyPayment(d, x, 'claim', outstanding, how);
      }
    });
    setPaying(false);
    setOpenedCardLink(false);
  };

  return (
    <>
      <Stack.Screen options={{ title: `Invoice ${inv.number}` }} />
      <Screen>
        <Card>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View>
              <Eyebrow>{db.yard.name}</Eyebrow>
              <Small>{db.yard.address}</Small>
            </View>
            {inv.status === 'Draft' ? (
              <Pill label="Draft" />
            ) : outstanding > 0.005 ? (
              <Pill tone={inv.due < today() ? 'rose' : 'saddle'} label={inv.due < today() ? 'Overdue' : 'Unpaid'} />
            ) : (
              <Pill tone="moss" label="Paid" />
            )}
          </Row>
          <Spacer h={space.lg} />
          <Title>{money(total)}</Title>
          <Small>
            To {owner?.name ?? personName(db, inv.ownerId)} · issued {formatDate(inv.issued, { year: true })} · due{' '}
            {formatDate(inv.due, { year: true })}
          </Small>
          {!!inv.edited && <Small>Updated {formatDate(inv.edited, { year: true })}</Small>}
          {inv.status === 'Sent' && outstanding > 0.005 && (
            <Small style={{ color: inv.due < today() ? colors.rose : colors.muted, fontFamily: fonts.sansMedium }}>
              {dueText(inv.due)}
            </Small>
          )}
          {isYard && outstanding > 0.005 && (
            <>
              {changingDue ? (
                <View style={{ marginTop: space.md }}>
                  <DateField label="Payment due date" value={newDue} onChange={setNewDue} />
                  <Row>
                    <Button
                      small
                      icon="check"
                      label="Save due date"
                      onPress={() => {
                        mutate((d) => {
                          const x = d.invoices.find((y) => y.id === inv.id);
                          if (x) x.due = newDue;
                        });
                        setChangingDue(false);
                      }}
                    />
                    <Button small variant="ghost" label="Cancel" onPress={() => setChangingDue(false)} />
                  </Row>
                </View>
              ) : (
                <Pressable
                  onPress={() => {
                    setNewDue(inv.due);
                    setChangingDue(true);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                >
                  <Small style={{ color: colors.saddle, fontFamily: fonts.sansMedium, marginTop: 4 }}>Change due date</Small>
                </Pressable>
              )}
            </>
          )}
          <Spacer h={space.lg} />
          {inv.lines.map((l) => (
            <Row key={l.id} style={{ paddingVertical: 8, borderTopWidth: 0.5, borderTopColor: colors.stone }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.sansMedium, fontSize: 14, color: colors.ink }}>{l.description}</Text>
                {l.qty !== 1 && (
                  <Small>
                    {l.qty} × {money(l.unitPrice)}
                  </Small>
                )}
              </View>
              <Text style={{ fontFamily: fonts.sansMedium, fontSize: 14, color: colors.ink }}>{money(l.qty * l.unitPrice)}</Text>
            </Row>
          ))}
          <Row style={{ justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.ink }}>
            <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.ink }}>Total</Text>
            <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.ink }}>{money(total)}</Text>
          </Row>
          {paid > 0 && (
            <>
              <Row style={{ justifyContent: 'space-between', paddingTop: 6 }}>
                <Small>Paid</Small>
                <Small>− {money(paid)}</Small>
              </Row>
              <Row style={{ justifyContent: 'space-between', paddingTop: 6 }}>
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.saddle }}>Left to pay</Text>
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.saddle }}>{money(outstanding)}</Text>
              </Row>
            </>
          )}
          {!!inv.note && (
            <>
              <Spacer h={space.md} />
              <Body muted>{inv.note}</Body>
            </>
          )}
          {(hasBank || !!pay.cardLink) && (
            <View style={{ marginTop: space.lg, paddingTop: space.md, borderTopWidth: 0.5, borderTopColor: colors.stone }}>
              <Eyebrow>How to pay</Eyebrow>
              <Spacer h={6} />
              {hasBank && (
                <>
                  <KeyValue label="Account name" value={pay.accountName} />
                  <KeyValue label="Sort code" value={pay.sortCode} />
                  <KeyValue label="Account no." value={pay.accountNumber} />
                  <KeyValue label="Reference" value={inv.number} last={!pay.cardLink} />
                </>
              )}
              {!!pay.cardLink && <KeyValue label="Card" value="Pay online by card (Stripe)" last />}
            </View>
          )}
          {isYard && !hasBank && !pay.cardLink && (
            <Pressable onPress={() => router.push({ pathname: '/yard-settings', params: { tab: 'Payments' } })} style={{ marginTop: space.md }} accessibilityRole="button">
              <Small style={{ color: colors.saddle, fontFamily: fonts.sansMedium }}>
                Add your bank details in Settings to show them on every invoice
              </Small>
            </Pressable>
          )}
        </Card>
        <Spacer h={space.xl} />

        {isYard &&
          (editing ? (
            <InvoiceEditor
              inv={inv}
              sent={inv.status === 'Sent'}
              onCancel={() => setEditing(false)}
              onSave={(lines, note, due) => {
                mutate((d) => {
                  const x = d.invoices.find((y) => y.id === inv.id);
                  if (!x) return;
                  x.lines = lines;
                  x.note = note;
                  x.due = due;
                  if (x.status === 'Sent') {
                    x.edited = today();
                    notifyInvoiceChanged(d, x);
                  }
                });
                setEditing(false);
              }}
            />
          ) : (
            <View style={{ marginBottom: space.md }}>
              <Button variant="secondary" icon="edit-2" label="Edit invoice" onPress={() => setEditing(true)} />
            </View>
          ))}

        {payments.length > 0 && (
          <Section title="Payments">
            {payments.map((p) => (
              <Row key={p.id} style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                <Small>
                  {formatDate(p.date, { year: true })} · {p.method}
                </Small>
                <Text style={{ fontFamily: fonts.sansMedium, fontSize: 14, color: colors.forestSoft }}>{money(p.amount)}</Text>
              </Row>
            ))}
          </Section>
        )}

        {isYard && inv.status === 'Draft' && (
          <>
            <Button icon="send" label="Send to owner" onPress={() => mutate((d) => sendInvoice(d, inv.id, me.id))} />
            <Spacer h={space.md} />
            <Button
              variant="danger"
              label="Delete draft"
              onPress={() =>
                confirm('Delete this draft invoice?', () => {
                  mutate((d) => deleteDraft(d, inv.id));
                  goBack();
                })
              }
            />
          </>
        )}

        {isYard && inv.status === 'Sent' && outstanding > 0.005 && (
          <Section title="Record a payment">
            <Chips options={METHODS} value={METHODS.find((m) => m === method)} onChange={setMethod} />
            <Field
              label="Amount (£)"
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={(v) => setAmount(v.replace(/[^\d.]/g, ''))}
              placeholder={outstanding.toFixed(2)}
              hint="Leave blank to record the full amount."
            />
            <Button icon="check" label="Record payment" onPress={recordPayment} />
          </Section>
        )}

        {isYard && inv.paidClaim && outstanding > 0.005 && (
          <Card tone="saddle" style={{ marginBottom: space.lg }}>
            <Body>
              {owner?.name.split(' ')[0]} says they paid by {inv.paidClaim.method.toLowerCase()} on {formatDate(inv.paidClaim.at)}
              . Check it's arrived, then record it below.
            </Body>
          </Card>
        )}

        {!isYard && outstanding > 0.005 && !paying && (
          <>
            {inv.paidClaim ? (
              <Card tone="moss" style={{ marginBottom: space.md }}>
                <Body>
                  Payment sent by {inv.paidClaim.method.toLowerCase()} on {formatDate(inv.paidClaim.at)}. Your balance updates
                  once {db.yard.name} confirms it's arrived.
                </Body>
              </Card>
            ) : null}
            <Button
              icon="credit-card"
              variant={inv.paidClaim ? 'secondary' : 'primary'}
              label={inv.paidClaim ? 'Pay another way' : `Pay now · ${money(outstanding)}`}
              onPress={() => setPaying(true)}
            />
          </>
        )}

        {!isYard && outstanding > 0.005 && paying && (
          <Section title={`Pay ${money(outstanding)}`} action={{ label: 'Cancel', onPress: () => setPaying(false) }}>
            <Card style={{ marginBottom: space.md }}>
              <Eyebrow>By card</Eyebrow>
              <Spacer h={6} />
              {pay.cardLink ? (
                <>
                  <Small>
                    You'll pay securely on {db.yard.name}'s Stripe payment page. Use reference {inv.number}.
                  </Small>
                  <Spacer h={space.sm} />
                  <Button
                    icon="credit-card"
                    label="Pay by card"
                    onPress={() => {
                      Linking.openURL(pay.cardLink!);
                      setOpenedCardLink(true);
                    }}
                  />
                  {openedCardLink && (
                    <>
                      <Spacer h={space.sm} />
                      <Button variant="secondary" icon="check" label="I've paid by card" onPress={() => claimPaid('Card')} />
                    </>
                  )}
                </>
              ) : backend === 'demo' ? (
                <>
                  <Small>Pay straight away with a debit or credit card.</Small>
                  <Spacer h={space.sm} />
                  <Button icon="credit-card" label={`Pay ${money(outstanding)} by card`} onPress={payByCardDemo} />
                </>
              ) : (
                <Small>{db.yard.name} hasn't set up card payments yet. Pay by bank transfer, or ask the yard.</Small>
              )}
            </Card>
            {hasBank && (
              <Card>
                <Eyebrow>By bank transfer</Eyebrow>
                <Spacer h={6} />
                <KeyValue label="Account name" value={pay.accountName} />
                <KeyValue label="Sort code" value={pay.sortCode} />
                <KeyValue label="Account no." value={pay.accountNumber} />
                <KeyValue label="Reference" value={inv.number} />
                <KeyValue label="Amount" value={money(outstanding)} last />
                <Spacer h={space.sm} />
                <Button
                  variant="secondary"
                  icon="send"
                  label="I've sent the payment"
                  onPress={() => claimPaid('Bank transfer')}
                />
              </Card>
            )}
          </Section>
        )}
      </Screen>
    </>
  );
}

export default only(['yard', 'owner'], InvoiceDetail, 'billing');
