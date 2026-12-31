import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { only } from '@/components/guards';
import { Tip } from '@/components/help';
import { Amount, InvoicePill, type InvoiceState, invoiceState } from '@/components/invoices';
import { BalanceCard } from '@/components/shared';
import { toast } from '@/components/Toast';
import {
  Card,
  Empty,
  FilterChips,
  IconBadge,
  ListItem,
  LongList,
  Notice,
  PersonAvatar,
  Pill,
  Screen,
  SearchBox,
  Section,
  Tiles,
  confirm,
  matches,
} from '@/components/ui';
import { Narrow, useWide } from '@/components/useWide';
import { sendInvoice, sum, waitingToBill } from '@/data/billing';
import { inviteOwners } from '@/data/invites';
import { useMe, useStore } from '@/data/store';
import type { Invoice } from '@/data/types';
import { balance, formatDate, horseNames, invoiceOutstanding, invoiceTotal, money, personName, plural } from '@/data/util';
import { colors, space } from '@/theme';

type Show = 'unpaid' | 'overdue' | 'draft' | 'paid' | 'all';

function Billing() {
  const { db, mutate } = useStore();
  const me = useMe();
  const wide = useWide();
  const owners = db.users.filter((u) => u.role === 'owner');

  // Everyone with an account here, including people who have left with money still owed.
  const billed = [...new Set([...owners.map((o) => o.id), ...db.invoices.map((i) => i.ownerId)])];
  const accounts = billed
    .map((id) => ({ id, name: personName(db, id), owes: balance(db, id) }))
    .sort((a, b) => b.owes - a.owes || a.name.localeCompare(b.name));
  const total = accounts.reduce((s, a) => s + Math.max(0, a.owes), 0);

  const states = new Map(db.invoices.map((i) => [i.id, invoiceState(db, i)]));
  const overdue = db.invoices.filter((i) => states.get(i.id) === 'overdue');
  const late = overdue.reduce((s, i) => s + invoiceOutstanding(db, i), 0);
  const unpaid = db.invoices.filter((i) => inShow(states.get(i.id)!, 'unpaid')).length;
  const drafts = db.invoices.filter((i) => i.status === 'Draft');
  const claims = db.invoices.filter((i) => i.paidClaim && invoiceOutstanding(db, i) > 0.005);

  // Extras and lessons not yet on an invoice, by owner. New requests are under Waiting for you, on Today.
  const extras = billed
    .map((id) => {
      const lines = waitingToBill(db, id);
      const names = [
        ...new Set(
          lines.map((l) => {
            const r = db.serviceRequests.find((x) => x.id === l.from?.service);
            return r ? db.services.find((x) => x.id === r.serviceId)!.name : 'Lesson';
          }),
        ),
      ];
      return { id, name: personName(db, id), n: lines.length, total: sum(lines), names };
    })
    .filter((x) => x.n > 0);
  const auto = db.yard.autoInvoice;

  const toBill = extras.length > 0 && (
    <Section title="Extras to invoice" note="Done or accepted, and not on an invoice yet.">
      <LongList
        items={extras}
        row={(x, last) => (
          <ListItem
            last={last}
            title={x.name}
            subtitle={`${x.names.slice(0, 2).join(', ')}${x.names.length > 2 ? ` and ${x.names.length - 2} more` : ''}`}
            left={<IconBadge name="extras" size={40} />}
            right={<Amount value={x.total} />}
            onPress={() => router.push(`/invoice/new?ownerId=${x.id}`)}
          />
        )}
      />
    </Section>
  );
  const whoOwes = accounts.length > 0 && (
    <Section title="Who owes what">
      <LongList
        items={accounts}
        first={6}
        noun="accounts"
        row={(a, last) => (
          <ListItem
            last={last}
            title={a.name}
            subtitle={horseNames(db, a.id) || (owners.some((o) => o.id === a.id) ? 'No horses yet' : 'Left the yard')}
            left={<PersonAvatar name={a.name} size={40} />}
            right={
              a.owes > 0.005 ? (
                <Amount value={a.owes} color={colors.saddle} />
              ) : (
                <Pill tone="moss" label={a.owes < -0.005 ? 'In credit' : 'Settled'} />
              )
            }
            onPress={owners.some((o) => o.id === a.id) ? () => router.push(`/client/${a.id}`) : undefined}
          />
        )}
      />
    </Section>
  );

  return (
    <Screen roomy>
      <Tip screen="billing" />
      <BalanceCard
        amount={total}
        label="Owed to the yard"
        note={
          late > 0.005
            ? `${money(late)} of it is overdue, on ${plural(overdue.length, 'invoice')}`
            : unpaid
              ? `${plural(unpaid, 'unpaid invoice')}, none overdue`
              : 'Everyone is up to date'
        }
      />
      <View style={{ marginTop: space.lg, marginBottom: space.xl }}>
        <Tiles
          items={[
            { icon: 'layers', label: 'Invoice everyone', onPress: () => router.push('/invoice/run') },
            { icon: 'file-plus', label: 'New invoice', onPress: () => router.push('/invoice/new') },
            { icon: 'download', label: 'Export for accounts', onPress: () => router.push('/accounts') },
            { icon: 'bar-chart-2', label: 'Reports', onPress: () => router.push('/reports') },
          ]}
        />
      </View>

      {claims.length > 0 && (
        <Notice
          icon="check-circle"
          tone="moss"
          title={`${plural(claims.length, 'payment')} to check`}
          text={`${claims.map((i) => personName(db, i.ownerId).split(' ')[0]).join(', ')} ${claims.length === 1 ? 'says it’s paid' : 'say they’ve paid'}. Has it arrived?`}
          onPress={() => router.push('/attention')}
        />
      )}
      {drafts.length > 0 && (
        <Notice
          icon="edit-3"
          title={`${plural(drafts.length, 'draft invoice')} to send`}
          text={`${money(drafts.reduce((s, i) => s + invoiceTotal(i), 0))} in all. Owners don’t see drafts until you send them.`}
          action={drafts.length === 1 ? 'Send it' : `Send all ${drafts.length}`}
          onPress={() =>
            confirm(
              `Send ${plural(drafts.length, 'draft invoice')} now? ${drafts.length === 1 ? 'The owner gets' : 'Each owner gets'} a notification and can pay straight away.`,
              () => {
                mutate((d) => drafts.forEach((i) => sendInvoice(d, i.id, me.id)));
                toast(`${plural(drafts.length, 'invoice')} sent`);
              },
              drafts.length === 1 ? 'Send' : 'Send all',
            )
          }
        />
      )}

      {!db.invoices.length ? (
        <Card style={{ marginBottom: space.xl }}>
          {db.horses.some((h) => owners.some((o) => o.id === h.ownerId)) ? (
            <Empty
              icon="file-text"
              title="Your first invoices"
              text="One tap makes this month’s livery invoice for every owner. Check them, then send."
              action={{ label: 'Invoice everyone', icon: 'layers', onPress: () => router.push('/invoice/run') }}
            />
          ) : (
            <Empty
              icon="file-text"
              title="No invoices yet"
              text="Once your horse owners have joined, you can bill everyone’s livery in one go."
              action={{ label: 'Invite horse owners', icon: 'share', onPress: () => inviteOwners(db) }}
            />
          )}
        </Card>
      ) : null}

      <View style={wide ? { flexDirection: 'row', gap: 32, alignItems: 'flex-start' } : undefined}>
        <View style={wide ? { flex: 1 } : undefined}>
          {!wide && toBill}
          {db.invoices.length > 0 && <Invoices states={states} />}
        </View>
        <Narrow.Provider value={wide}>
          <View style={wide ? { width: 360 } : undefined}>
            {wide && toBill}
            {whoOwes}
            <Card list>
              <ListItem
                last
                title="Automatic monthly invoices"
                subtitle={
                  auto?.on
                    ? `On day ${auto.day} of each month, ${auto.send ? 'sent straight away' : 'saved as drafts to check'}`
                    : 'Off. Turn them on and billing runs itself.'
                }
                left={<IconBadge name="repeat" tone={auto?.on ? 'moss' : 'oat'} size={40} />}
                onPress={() => router.push('/invoice/auto')}
              />
            </Card>
          </View>
        </Narrow.Provider>
      </View>
    </Screen>
  );
}

/** Every invoice, unpaid ones first, with filters and a search once there are a few. */
function Invoices({ states }: { states: Map<string, InvoiceState> }) {
  const { db } = useStore();
  const [q, setQ] = useState('');
  const is = (i: Invoice) => states.get(i.id)!;
  const count = (s: Show) => db.invoices.filter((i) => inShow(is(i), s)).length;
  const [chosen, setShow] = useState<Show>('unpaid');
  // Opens on what's owed; once that's all paid, on everything.
  const show: Show = count(chosen) || chosen === 'all' ? chosen : 'all';
  const list = db.invoices
    .filter((i) => inShow(is(i), show) && matches(q, i.number, personName(db, i.ownerId), horseNames(db, i.ownerId)))
    // What's owed: longest overdue first. Everything else: newest first.
    .sort((a, b) =>
      show === 'unpaid' || show === 'overdue'
        ? a.due.localeCompare(b.due)
        : b.issued.localeCompare(a.issued) || b.number.localeCompare(a.number),
    );
  const filters: { key: Show; label: string }[] = [
    { key: 'unpaid', label: 'Unpaid' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'draft', label: 'Drafts' },
    { key: 'paid', label: 'Paid' },
    { key: 'all', label: 'All' },
  ];
  return (
    <Section title="Invoices">
      <FilterChips
        label="Show invoices"
        value={show}
        onChange={setShow}
        options={filters.map((f) => ({ ...f, count: count(f.key) })).filter((f) => f.count > 0 || f.key === 'all')}
      />
      {/* Nobody needs to search through a handful. */}
      {(count(show) > 8 || !!q) && <SearchBox value={q} onChange={setQ} placeholder="Search by owner, horse or number" />}
      {list.length ? (
        <LongList
          key={show}
          items={list}
          noun="invoices"
          row={(inv, last) => <InvoiceRow inv={inv} status={is(inv)} last={last} />}
        />
      ) : (
        <Card>
          <Empty icon="search" text={`No invoices match “${q.trim()}”.`} />
        </Card>
      )}
    </Section>
  );
}

/** Unpaid takes in everything with money still to come: late, or paid in part. */
const inShow = (s: InvoiceState, show: Show) =>
  show === 'all' || s === show || (show === 'unpaid' && (s === 'overdue' || s === 'part'));

function InvoiceRow({ inv, status, last }: { inv: Invoice; status: InvoiceState; last: boolean }) {
  const { db } = useStore();
  const total = invoiceTotal(inv);
  const left = invoiceOutstanding(db, inv);
  const part = (status === 'part' || status === 'overdue') && left < total - 0.005;
  return (
    <ListItem
      last={last}
      title={personName(db, inv.ownerId)}
      subtitle={[
        inv.number,
        status === 'draft'
          ? `made ${formatDate(inv.issued, { weekday: false })}`
          : status === 'paid'
            ? formatDate(inv.issued, { year: true, weekday: false })
            : `due ${formatDate(inv.due, { weekday: false })}`,
        part && `${money(left)} left`,
      ]
        .filter(Boolean)
        .join(' · ')}
      onPress={() => router.push(`/invoice/${inv.id}`)}
      right={
        <View style={{ alignItems: 'flex-end', gap: 3 }}>
          <Amount value={total} />
          <InvoicePill state={status} end />
        </View>
      }
    />
  );
}

export default only(['yard'], Billing, 'billing');
