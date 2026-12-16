import { Tip } from '@/components/help';
import { router } from 'expo-router';
import { Text } from 'react-native';

import { BalanceCard, LedgerList } from '@/components/shared';
import { Body, Button, Card, Pill, Row, Screen, Section, Small, Spacer } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { requestStatusForOwner } from '@/data/requests';
import {
  PAPERWORK,
  balance,
  formatDate,
  invoiceOutstanding,
  invoicePaid,
  invoiceTotal,
  money,
  today,
  withQty,
} from '@/data/util';
import { colors, fonts, space } from '@/theme';
import { only } from '@/components/guards';
import { ClosingBanner, DownloadMyData, NoticeBanner } from '@/components/YardData';
import { canRequestServices } from '@/data/closing';
import { on } from '@/data/features';

function OwnerAccount() {
  const { db } = useStore();
  const me = useMe();
  const open = db.invoices
    .filter((i) => i.ownerId === me.id && i.status === 'Sent' && invoiceOutstanding(db, i) > 0)
    .sort((a, b) => (a.due < b.due ? -1 : 1));
  // The yard's paperwork: per horse (induction, contract) and the yard's own checklist for this owner, with the date each was ticked.
  const horses = db.horses.filter((h) => h.ownerId === me.id);
  const paperwork = horses.flatMap((h) =>
    PAPERWORK.map(([k, label]) => ({
      key: `${h.id}-${k}`,
      label: horses.length > 1 ? `${label} · ${h.name}` : label,
      at: h.paperwork?.[k]?.at,
    })),
  );
  // The yard's own checklist, less induction and contract, which are already listed per horse above.
  const checklist = (db.yard.checklist ?? [])
    .filter((c) => !paperwork.length || !/induction|contract/i.test(c.label))
    .map((c) => ({ key: c.id, label: c.label, at: me.checks?.[c.id]?.at }));
  const requests = db.serviceRequests.filter((r) => r.ownerId === me.id).sort((a, b) => (a.date < b.date ? 1 : -1));

  return (
    <Screen>
      <ClosingBanner />
      <NoticeBanner />
      <Tip screen="account" />
      <BalanceCard amount={balance(db, me.id)} label={`With ${db.yard.name}`} />
      <Spacer h={space.xl} />

      {open.length > 0 && (
        <Section title="To pay">
          {open.map((i) => (
            <Card key={i.id} onPress={() => router.push(`/invoice/${i.id}`)} style={{ marginBottom: space.sm }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>Invoice {i.number}</Text>
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>
                  {money(invoiceOutstanding(db, i))}
                </Text>
              </Row>
              <Small>
                Due {formatDate(i.due, { year: true })}
                {i.due < today() ? ' · overdue' : ''}
                {invoicePaid(db, i) > 0.005
                  ? ` · part paid, ${money(invoicePaid(db, i))} of ${money(invoiceTotal(i))} received`
                  : ''}
              </Small>
            </Card>
          ))}
        </Section>
      )}

      {(paperwork.length > 0 || checklist.length > 0) && (
        <Section title="Your paperwork">
          <Card style={{ paddingVertical: space.sm }}>
            {[...paperwork, ...checklist].map((p, i, all) => (
              <Row
                key={p.key}
                style={{
                  justifyContent: 'space-between',
                  paddingVertical: space.sm,
                  borderBottomWidth: i === all.length - 1 ? 0 : 0.5,
                  borderBottomColor: colors.stone,
                }}
              >
                <Body style={{ flex: 1, color: colors.ink }}>{p.label}</Body>
                {p.at ? (
                  <Pill tone="moss" icon="check" label={formatDate(p.at.slice(0, 10), { year: true })} />
                ) : (
                  <Pill tone="oat" label="Not yet" />
                )}
              </Row>
            ))}
          </Card>
          <Small style={{ marginTop: space.xs }}>Dates the yard ticked each one off.</Small>
        </Section>
      )}

      <Section title="Statement">
        <LedgerList db={db} ownerId={me.id} />
      </Section>

      {on(db, 'services') && (
        <Section
          title="Services you've requested"
          action={canRequestServices(me) ? { label: 'Request', onPress: () => router.push('/service-request') } : undefined}
        >
          {requests.length === 0 ? (
            <Body muted>Ask the yard for extras like rug changes, clipping or holding for the farrier.</Body>
          ) : (
            requests.map((r) => {
              const s = db.services.find((x) => x.id === r.serviceId);
              const h = db.horses.find((x) => x.id === r.horseId);
              return (
                <Card key={r.id} style={{ marginBottom: space.sm }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text style={{ fontFamily: fonts.sansMedium, fontSize: 15, color: colors.ink, flex: 1 }}>
                      {withQty(s?.name ?? '', r.quantity)} · {h?.name}
                    </Text>
                    <Pill
                      tone={
                        r.status === 'Requested'
                          ? 'saddle'
                          : r.status === 'Cancelled' || r.status === 'Not done'
                            ? 'rose'
                            : 'moss'
                      }
                      label={requestStatusForOwner(r.status)}
                    />
                  </Row>
                  <Small>
                    {formatDate(r.date)} ·{' '}
                    {s
                      ? `${money(s.price)} ${s.unit}${(r.quantity ?? 1) > 1 ? ` · ${money(s.price * r.quantity!)} in all` : ''}`
                      : ''}
                    {r.notes ? ` · ${r.notes}` : ''}
                    {r.status === 'Cancelled' && r.reason ? ` · Cancelled: ${r.reason}` : ''}
                  </Small>
                </Card>
              );
            })
          )}
        </Section>
      )}

      <Section title="Your data">
        <Small style={{ marginBottom: space.sm }}>
          You, your horses, their health records, your requests, invoices, payments and messages, in one CSV file.
        </Small>
        <Row>
          <DownloadMyData />
        </Row>
      </Section>

      <Button variant="secondary" icon="user" label="My profile" onPress={() => router.push('/profile')} />
    </Screen>
  );
}

export default only(['owner'], OwnerAccount, 'billing');
