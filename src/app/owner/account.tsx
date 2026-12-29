import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { only } from '@/components/guards';
import { Tip } from '@/components/help';
import { NoticeBanner } from '@/components/RemovalNotice';
import { BalanceCard, LedgerList, requestStatus } from '@/components/shared';
import { Card, Empty, HorseAvatar, IconBadge, ListItem, LongList, Pill, Screen, Section, Strong } from '@/components/ui';
import { Narrow, useWide } from '@/components/useWide';
import { ClosingBanner } from '@/components/YardData';
import { canAskForExtras } from '@/data/closing';
import { on } from '@/data/features';
import { useMe, useStore } from '@/data/store';
import {
  PAPERWORK,
  balance,
  formatDate,
  invoiceOutstanding,
  invoicePaid,
  invoiceTotal,
  money,
  relativeDay,
  today,
  withQty,
} from '@/data/util';
import { space, tabular } from '@/theme';

/** What a horse owner owes, how to pay it, and everything that's gone before. */
function OwnerAccount() {
  const { db } = useStore();
  const me = useMe();
  const wide = useWide();
  const open = db.invoices
    .filter((i) => i.ownerId === me.id && i.status === 'Sent' && invoiceOutstanding(db, i) > 0.005)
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
  const forms = [...paperwork, ...checklist];
  const requests = db.serviceRequests.filter((r) => r.ownerId === me.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const next = open[0];
  const canAsk = canAskForExtras(me);

  const toPay = open.length > 0 && (
    <Section title="To pay" note="Open one to see how to pay.">
      <Card style={{ paddingVertical: 4 }}>
        {open.map((i, n) => {
          const paid = invoicePaid(db, i);
          const late = i.due < today();
          return (
            <ListItem
              key={i.id}
              last={n === open.length - 1}
              title={`Invoice ${i.number}`}
              subtitle={`${late ? 'Was due' : 'Due'} ${formatDate(i.due)}`}
              note={
                i.paidClaim
                  ? 'You’ve said it’s paid. The yard is checking.'
                  : paid > 0.005
                    ? `${money(paid)} of ${money(invoiceTotal(i))} paid`
                    : undefined
              }
              left={<IconBadge name="file-text" tone={late ? 'rose' : 'saddle'} size={42} />}
              right={
                <View style={{ alignItems: 'flex-end', gap: 3 }}>
                  <Strong style={tabular}>{money(invoiceOutstanding(db, i))}</Strong>
                  {late && !i.paidClaim && <Pill tone="rose" label="Overdue" />}
                </View>
              }
              onPress={() => router.push(`/invoice/${i.id}`)}
            />
          );
        })}
      </Card>
    </Section>
  );

  const extras = on(db, 'services') && (
    <Section
      title="Extras you’ve asked for"
      action={
        requests.length && canAsk
          ? { label: 'Ask for one', icon: 'plus', onPress: () => router.push('/service-request') }
          : undefined
      }
    >
      {requests.length === 0 ? (
        <Card>
          <Empty
            icon="shopping-bag"
            text={
              canAsk
                ? 'Rug changes, clipping, holding for the farrier: ask the yard and it goes on your next invoice.'
                : 'The yard has turned off extras until you leave.'
            }
            action={canAsk ? { label: 'Ask for an extra', onPress: () => router.push('/service-request') } : undefined}
          />
        </Card>
      ) : (
        <LongList
          items={requests}
          first={5}
          row={(r, last) => {
            const s = db.services.find((x) => x.id === r.serviceId);
            const h = db.horses.find((x) => x.id === r.horseId);
            const st = requestStatus(r.status, true);
            return (
              <ListItem
                last={last}
                title={withQty(s?.name ?? 'Extra service', r.quantity)}
                subtitle={[h?.name, relativeDay(r.date), s && money(s.price * (r.quantity ?? 1))].filter(Boolean).join(' · ')}
                left={h && <HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={40} />}
                right={<Pill tone={st.tone} label={st.label} />}
                onPress={() => router.push(`/request?id=${r.id}`)}
              />
            );
          }}
        />
      )}
    </Section>
  );

  const paper = forms.length > 0 && (
    <Section title="Your paperwork" note="Ticked off by the yard.">
      <Card style={{ paddingVertical: 4 }}>
        {forms.map((p, i) => (
          <ListItem
            key={p.key}
            last={i === forms.length - 1}
            title={p.label}
            subtitle={p.at ? `Done ${formatDate(p.at.slice(0, 10), { year: true, weekday: false })}` : 'Not yet'}
            left={<IconBadge name={p.at ? 'check' : 'clock'} tone={p.at ? 'moss' : 'oat'} size={36} />}
          />
        ))}
      </Card>
    </Section>
  );

  const statement = (
    <Section title="Statement">
      <LedgerList db={db} ownerId={me.id} />
    </Section>
  );

  return (
    <Screen roomy>
      <ClosingBanner />
      <NoticeBanner />
      <Tip screen="account" />
      <BalanceCard
        amount={balance(db, me.id)}
        label={`With ${db.yard.name}`}
        note={
          next && !next.paidClaim
            ? next.due < today()
              ? `${next.number} was due ${formatDate(next.due)}`
              : `Next payment due ${relativeDay(next.due).replace(/^T/, 't')}`
            : undefined
        }
      />
      <View style={{ height: space.xl }} />
      {wide ? (
        <View style={{ flexDirection: 'row', gap: 32, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            {toPay}
            {statement}
          </View>
          <Narrow.Provider value>
            <View style={{ width: 360 }}>
              {extras}
              {paper}
            </View>
          </Narrow.Provider>
        </View>
      ) : (
        <>
          {toPay}
          {statement}
          {extras}
          {paper}
        </>
      )}
    </Screen>
  );
}

export default only(['owner'], OwnerAccount, 'billing');
