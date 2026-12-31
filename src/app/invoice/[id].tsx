import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { PaymentToCheck } from '@/components/attention';
import { only } from '@/components/guards';
import { Amount, InvoicePaper, invoiceState } from '@/components/invoices';
import { MoreMenu } from '@/components/MoreMenu';
import { PaySheet, RecordPayment } from '@/components/payments';
import { useFileUri } from '@/components/StoredImage';
import { toast } from '@/components/Toast';
import {
  Button,
  Card,
  Empty,
  IconBadge,
  IconButton,
  ListItem,
  Notice,
  Row,
  Screen,
  Section,
  Small,
  Spacer,
  confirm,
} from '@/components/ui';
import { useCards } from '@/data/cards';
import { deleteDraft, sendInvoice } from '@/data/billing';
import { goBack } from '@/data/nav';
import { canPrint, printInvoice } from '@/data/printInvoice';
import { useMe, useStore } from '@/data/store';
import type { Invoice, Payment } from '@/data/types';
import { formatDate, invoiceOutstanding, invoiceTotal, money, personName } from '@/data/util';
import { colors, space } from '@/theme';

/** One invoice: the yard owner sends, changes and settles it; the horse owner reads and pays it. */
function InvoicePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useStore();
  const me = useMe();
  const inv = db.invoices.find((i) => i.id === id);
  // Horse owners only see their own invoices, once sent.
  const mine = me.role === 'yard' || (inv?.ownerId === me.id && inv.status === 'Sent');
  if (!inv || !mine)
    return (
      <>
        <Stack.Screen options={{ title: 'Invoice' }} />
        <Screen>
          <Empty icon="file-text" title="This invoice isn’t here" text="It may have been a draft that’s since been deleted." />
        </Screen>
      </>
    );
  return me.role === 'yard' ? <ForYard inv={inv} /> : <ForOwner inv={inv} />;
}

/** Opens the invoice as a page to print or save as a PDF. */
function usePrint(inv: Invoice) {
  const { db } = useStore();
  const logo = useFileUri(db.yard.brand?.logo);
  return () => printInvoice(db, inv, logo);
}

function ForYard({ inv }: { inv: Invoice }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const print = usePrint(inv);
  const [paying, setPaying] = useState(false);
  const state = invoiceState(db, inv);
  const draft = state === 'draft';
  const name = personName(db, inv.ownerId);
  const first = name.split(' ')[0];
  const here = db.users.some((u) => u.id === inv.ownerId);
  const pay = db.yard.payment;
  const cards = useCards();
  const open = !draft && state !== 'paid';
  const edit = () => router.push(`/invoice/edit?id=${inv.id}`);

  return (
    <>
      <Stack.Screen
        options={{
          title: `Invoice ${inv.number}`,
          headerRight: () => (
            <MoreMenu
              title={`Invoice ${inv.number}`}
              label="More for this invoice"
              items={[
                { icon: 'edit-2', label: 'Edit invoice', hint: 'Lines, due date and note', onPress: edit },
                canPrint && { icon: 'printer', label: 'Print or save as a PDF', onPress: print },
                here && { icon: 'user', label: `Go to ${first}’s page`, onPress: () => router.push(`/client/${inv.ownerId}`) },
                draft && {
                  icon: 'trash-2',
                  label: 'Delete this draft',
                  danger: true,
                  onPress: () =>
                    confirm(
                      `Delete draft ${inv.number}? ${first} hasn’t seen it, and any extras or lessons on it can be billed again.`,
                      () => {
                        mutate((d) => deleteDraft(d, inv.id));
                        goBack('/yard/billing');
                        toast('Draft deleted');
                      },
                    ),
                },
              ]}
            />
          ),
        }}
      />
      <Screen
        footer={
          draft ? (
            <Row>
              <Button variant="secondary" icon="edit-2" label="Edit" onPress={edit} />
              <Button
                icon="send"
                label={`Send to ${first}`}
                style={{ flex: 1 }}
                onPress={() => {
                  mutate((d) => sendInvoice(d, inv.id, me.id));
                  toast(`Sent to ${first}`);
                }}
              />
            </Row>
          ) : open ? (
            <Button icon="check" label="Record a payment" onPress={() => setPaying(true)} />
          ) : undefined
        }
      >
        {open && <PaymentToCheck inv={inv} />}
        {draft && <Notice icon="eye-off" title="Not sent yet" text={`${first} can’t see this until you send it.`} />}
        {!pay?.accountNumber && !pay?.cardLink && !cards?.ready && state !== 'paid' && (
          <Notice
            icon="credit-card"
            tone="rose"
            title="No way to pay on here yet"
            text="Add your bank details once and they go on every invoice."
            action="Add bank details"
            onPress={() => router.push({ pathname: '/yard-settings', params: { tab: 'Payments' } })}
          />
        )}
        <InvoicePaper inv={inv} />
        {state === 'overdue' && here && !inv.paidClaim && (
          <Small style={{ marginTop: space.md, textAlign: 'center' }}>
            {first} gets a polite reminder every week until it’s paid, so you don’t have to chase.
          </Small>
        )}
        <Payments inv={inv} canChange />
        <Spacer h={space.lg} />
      </Screen>
      {paying && <RecordPayment inv={inv} onClose={() => setPaying(false)} />}
    </>
  );
}

function ForOwner({ inv }: { inv: Invoice }) {
  const { db } = useStore();
  const { card } = useLocalSearchParams<{ card?: string }>();
  const print = usePrint(inv);
  const [paying, setPaying] = useState(false);
  const left = invoiceOutstanding(db, inv);
  const claim = left > 0.005 ? inv.paidClaim : undefined;
  // Back from paying on Stripe's page. That isn't proof, so it's the server that says when it's paid, usually in seconds.
  const arriving = card === 'paid' && left > 0.005;
  return (
    <>
      <Stack.Screen
        options={{
          title: `Invoice ${inv.number}`,
          headerRight: canPrint
            ? () => <IconButton name="printer" color={colors.forest} label="Print or save as a PDF" onPress={print} />
            : undefined,
        }}
      />
      <Screen
        footer={
          left > 0.005 && !claim && !arriving ? (
            <Button icon="credit-card" label={`Pay ${money(left)}`} onPress={() => setPaying(true)} />
          ) : undefined
        }
      >
        {arriving && (
          <Notice
            icon="clock"
            tone="moss"
            title="Your payment is going through"
            text="This page says when it’s paid, usually in a few seconds. You don’t need to pay again."
          />
        )}
        {claim && !arriving && (
          <Notice
            icon="clock"
            tone="moss"
            title="Thanks, the yard is checking"
            text={`You said you paid by ${claim.method.toLowerCase()} on ${formatDate(claim.at)}. You’ll hear when ${db.yard.name} has it.`}
          />
        )}
        <InvoicePaper inv={inv} />
        <Payments inv={inv} />
        {claim && (
          <View style={{ marginTop: space.lg }}>
            <Button variant="ghost" label="See how to pay again" onPress={() => setPaying(true)} />
          </View>
        )}
        <Spacer h={space.lg} />
      </Screen>
      {paying && <PaySheet inv={inv} onClose={() => setPaying(false)} />}
    </>
  );
}

/** What's been paid towards it. The yard owner can take off one that was put on by mistake. */
function Payments({ inv, canChange }: { inv: Invoice; canChange?: boolean }) {
  const { db, mutate } = useStore();
  const list = db.payments.filter((p) => p.invoiceId === inv.id).sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) return null;
  const remove = (p: Payment) =>
    confirm(
      `Take off this ${money(p.amount)} payment? The invoice goes back to ${money(Math.min(invoiceTotal(inv), invoiceOutstanding(db, inv) + p.amount))} left to pay.`,
      () => {
        mutate((d) => {
          d.payments = d.payments.filter((x) => x.id !== p.id);
        });
        toast('Payment taken off', { undo: () => mutate((d) => void d.payments.push(p)) });
      },
      'Take it off',
    );
  return (
    <Section title={list.length > 1 ? 'Payments' : 'Payment'} style={{ marginTop: space.xl }}>
      <Card style={{ paddingVertical: 4 }}>
        {list.map((p, i) => (
          <ListItem
            key={p.id}
            last={i === list.length - 1}
            title={p.method}
            subtitle={formatDate(p.date, { year: true })}
            left={<IconBadge name={p.amount < 0 ? 'corner-up-left' : 'check'} size={36} />}
            right={<Amount value={p.amount} />}
            side={
              canChange && !p.stripe ? (
                <MoreMenu
                  title={`${money(p.amount)}, ${formatDate(p.date)}`}
                  label={`More for the ${money(p.amount)} payment`}
                  items={[
                    {
                      icon: 'trash-2',
                      label: 'Take this payment off',
                      hint: 'If it was put on by mistake',
                      danger: true,
                      onPress: () => remove(p),
                    },
                  ]}
                />
              ) : undefined
            }
          />
        ))}
      </Card>
    </Section>
  );
}

export default only(['yard', 'owner'], InvoicePage, 'billing');
