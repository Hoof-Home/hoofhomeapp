import { Tip } from '@/components/help';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { BalanceCard } from '@/components/shared';
import { Button, Card, Empty, ListItem, PersonAvatar, Pill, Row, Screen, Section, Small, Spacer, confirm } from '@/components/ui';
import { sendInvoice } from '@/data/billing';
import { useMe, useStore } from '@/data/store';
import { balance, formatDate, personName, invoiceOutstanding, invoiceTotal, money, today, withQty } from '@/data/util';
import { colors, fonts, space } from '@/theme';
import { only } from '@/components/guards';

function Billing() {
  const { db, mutate } = useStore();
  const me = useMe();
  const owners = db.users.filter((u) => u.role === 'owner');
  // Everyone with an account here, including people who have left with money still owed.
  const billed = new Set([...owners.map((o) => o.id), ...db.invoices.map((i) => i.ownerId)]);
  const total = [...billed].reduce((s, id) => s + Math.max(0, balance(db, id)), 0);
  const drafts = db.invoices.filter((i) => i.status === 'Draft');
  const requests = db.serviceRequests.filter((r) => !r.invoiced).sort((a, b) => (a.date < b.date ? -1 : 1));
  const invoices = [...db.invoices].sort((a, b) => (a.issued < b.issued ? 1 : -1)).slice(0, 10);

  const setStatus = (id: string, status: 'Confirmed' | 'Done') =>
    mutate((d) => {
      const r = d.serviceRequests.find((x) => x.id === id);
      if (r) r.status = status;
    });

  return (
    <Screen>
      <Tip screen="billing" />
      <BalanceCard amount={total} label="Owed to the yard" />
      <Spacer h={space.md} />
      <Button icon="layers" label="Invoice everyone" onPress={() => router.push('/invoice/run')} />
      <Spacer h={space.sm} />
      <Button variant="secondary" icon="file-plus" label="New single invoice" onPress={() => router.push('/invoice/new')} />
      <Spacer h={space.sm} />
      <Button variant="secondary" icon="book-open" label="Export for accounts" onPress={() => router.push('/accounts')} />
      <Spacer h={space.sm} />
      <Small style={{ textAlign: 'center' }}>
        {db.yard.autoInvoice?.on
          ? `Automatic invoices: day ${db.yard.autoInvoice.day} of each month, ${db.yard.autoInvoice.send ? 'sent straight away' : 'saved as drafts for you'}.`
          : 'Automatic monthly invoices are off. Turn them on under Invoice everyone.'}
      </Small>
      {drafts.length > 0 && (
        <>
          <Spacer h={space.lg} />
          <Card tone="saddle">
            <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>
              {drafts.length} draft invoice{drafts.length === 1 ? '' : 's'} to send
            </Text>
            <Small style={{ marginTop: 4, marginBottom: space.md }}>
              {money(drafts.reduce((s, i) => s + invoiceTotal(i), 0))} in all. Tap one in the list below to check it, or send them
              all now. Owners get a notification.
            </Small>
            <Button
              small
              icon="send"
              label={`Send all ${drafts.length}`}
              onPress={() =>
                confirm(
                  `Send ${drafts.length} draft invoice${drafts.length === 1 ? '' : 's'} to owners now?`,
                  () => mutate((d) => drafts.forEach((i) => sendInvoice(d, i.id, me.id))),
                  'Send all',
                )
              }
            />
          </Card>
        </>
      )}
      <Spacer h={space.xl} />

      <Section title="Running tally by owner">
        <Card style={{ paddingVertical: 0 }}>
          {owners.map((o, i) => {
            const bal = balance(db, o.id);
            return (
              <ListItem
                key={o.id}
                last={i === owners.length - 1}
                title={o.name}
                subtitle={db.horses
                  .filter((h) => h.ownerId === o.id)
                  .map((h) => h.name)
                  .join(', ')}
                left={<PersonAvatar name={o.name} size={36} />}
                onPress={() => router.push(`/client/${o.id}`)}
                right={
                  <Text
                    style={{ fontFamily: fonts.sansBold, fontSize: 15, color: bal > 0.005 ? colors.saddle : colors.forestSoft }}
                  >
                    {money(bal)}
                  </Text>
                }
              />
            );
          })}
        </Card>
      </Section>

      <Section title="Services to bill">
        {requests.length === 0 ? (
          <Empty icon="check" text="No extra services waiting to be invoiced." />
        ) : (
          requests.map((r) => {
            const s = db.services.find((x) => x.id === r.serviceId);
            const h = db.horses.find((x) => x.id === r.horseId);
            const o = db.users.find((x) => x.id === r.ownerId);
            return (
              <Card key={r.id} style={{ marginBottom: space.sm }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: fonts.sansBold, fontSize: 14, color: colors.ink, flex: 1 }}>
                    {withQty(s?.name ?? '', r.quantity)} · {h?.name}
                  </Text>
                  <Pill tone={r.status === 'Requested' ? 'saddle' : r.status === 'Done' ? 'forest' : 'moss'} label={r.status} />
                </Row>
                <Small>
                  {o?.name} · {formatDate(r.date)} · {s ? money(s.price * (r.quantity ?? 1)) : ''}
                  {r.notes ? ` · ${r.notes}` : ''}
                </Small>
                <Row style={{ marginTop: space.md, flexWrap: 'wrap' }}>
                  {r.status === 'Requested' && <Button small label="Confirm" onPress={() => setStatus(r.id, 'Confirmed')} />}
                  {r.status !== 'Done' && (
                    <Button small variant="secondary" label="Mark done" onPress={() => setStatus(r.id, 'Done')} />
                  )}
                  <Button
                    small
                    variant="secondary"
                    icon="file-plus"
                    label="Invoice"
                    onPress={() => router.push(`/invoice/new?ownerId=${r.ownerId}`)}
                  />
                </Row>
              </Card>
            );
          })
        )}
      </Section>

      <Section title="Recent invoices">
        <Card style={{ paddingVertical: 0 }}>
          {invoices.map((inv, i) => {
            const o = db.users.find((x) => x.id === inv.ownerId);
            const out = invoiceOutstanding(db, inv);
            return (
              <ListItem
                key={inv.id}
                last={i === invoices.length - 1}
                title={`${inv.number} · ${o?.name ?? personName(db, inv.ownerId)}`}
                subtitle={
                  inv.status === 'Sent' && out > 0.005 && out < invoiceTotal(inv) - 0.005
                    ? `${formatDate(inv.issued, { year: true })} · ${money(invoiceTotal(inv))} · part paid, ${money(out)} left`
                    : inv.status === 'Sent' && out > 0.005
                      ? `${formatDate(inv.issued, { year: true })} · ${money(invoiceTotal(inv))} · due ${formatDate(inv.due)}`
                      : `${formatDate(inv.issued, { year: true })} · ${money(invoiceTotal(inv))}`
                }
                onPress={() => router.push(`/invoice/${inv.id}`)}
                right={
                  <View>
                    {inv.status === 'Draft' ? (
                      <Pill label="Draft" />
                    ) : out > 0.005 ? (
                      <Pill
                        tone={inv.due < today() ? 'rose' : 'saddle'}
                        label={
                          out < invoiceTotal(inv) - 0.005
                            ? `Part paid · ${money(out)} left`
                            : inv.due < today()
                              ? 'Overdue'
                              : 'Unpaid'
                        }
                      />
                    ) : (
                      <Pill tone="moss" label="Paid" />
                    )}
                  </View>
                }
              />
            );
          })}
        </Card>
      </Section>
    </Screen>
  );
}

export default only(['yard'], Billing, 'billing');
