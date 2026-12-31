import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { only } from '@/components/guards';
import { BillRow, InvoicePaper, LineSheet, Lines, type Part, PartMonth, TotalRow, partWords } from '@/components/invoices';
import { toast } from '@/components/Toast';
import {
  Button,
  Card,
  DateField,
  Empty,
  Eyebrow,
  Field,
  LinkText,
  ListItem,
  LongList,
  Notice,
  PersonAvatar,
  Row,
  Screen,
  SearchBox,
  Section,
  Segmented,
  matches,
} from '@/components/ui';
import { Narrow, useWide } from '@/components/useWide';
import {
  addInvoice,
  billableRequest,
  billedFor,
  feeShares,
  lastMonth,
  lessonLine,
  liveryBilled,
  liveryLine,
  monthName,
  monthOf,
  nextMonth,
  nextNumber,
  SHARE_LINE,
  serviceLine,
  sum,
  waitingToBill,
} from '@/data/billing';
import { useCards } from '@/data/cards';
import { on } from '@/data/features';
import { inviteOwners } from '@/data/invites';
import { useMe, useStore } from '@/data/store';
import type { InvoiceLine, User } from '@/data/types';
import { addDays, formatDate, horseNames, lessonLabel, money, today, uid, withQty } from '@/data/util';
import { space } from '@/theme';

/** One invoice for one horse owner: pick them, check what's ticked, send. */
function NewInvoice() {
  const params = useLocalSearchParams<{ ownerId?: string }>();
  const { db } = useStore();
  const owners = db.users.filter((u) => u.role === 'owner').sort((a, b) => a.name.localeCompare(b.name));
  const [ownerId, setOwnerId] = useState(params.ownerId);
  const owner = owners.find((o) => o.id === ownerId);
  return (
    <>
      <Stack.Screen options={{ title: 'New invoice' }} />
      {owner ? (
        // A fresh start for each person, so nothing picked for one can end up on another's invoice.
        <Compose key={owner.id} owner={owner} onSwap={owners.length > 1 ? () => setOwnerId(undefined) : undefined} />
      ) : (
        <WhoFor owners={owners} onPick={setOwnerId} />
      )}
    </>
  );
}

function WhoFor({ owners, onPick }: { owners: User[]; onPick: (id: string) => void }) {
  const { db } = useStore();
  const [q, setQ] = useState('');
  const shown = owners.filter((o) => matches(q, o.name, horseNames(db, o.id)));
  if (!owners.length)
    return (
      <Screen>
        <Empty
          icon="users"
          title="No horse owners yet"
          text="Once they’ve joined you can invoice them here."
          action={{ label: 'Invite horse owners', icon: 'share', onPress: () => inviteOwners(db) }}
        />
      </Screen>
    );
  return (
    <Screen>
      <Section title="Who’s it for?">
        {owners.length > 8 && <SearchBox value={q} onChange={setQ} placeholder="Search by name or horse" />}
        {shown.length ? (
          <LongList
            items={shown}
            first={12}
            noun="people"
            row={(o, last) => {
              const extras = waitingToBill(db, o.id);
              return (
                <ListItem
                  last={last}
                  title={o.name}
                  subtitle={horseNames(db, o.id) || 'No horses yet'}
                  note={extras.length ? `${money(sum(extras))} not invoiced yet` : undefined}
                  left={<PersonAvatar name={o.name} />}
                  onPress={() => onPick(o.id)}
                />
              );
            }}
          />
        ) : (
          <Card>
            <Empty icon="search" text={`Nobody matches “${q.trim()}”.`} />
          </Card>
        )}
      </Section>
    </Screen>
  );
}

/** Something that could go on the invoice, and whether it does unless the yard owner says otherwise. */
type Offer = { key: string; title: string; sub: string; lines: InvoiceLine[]; suggested: boolean };

function Compose({ owner, onSwap }: { owner: User; onSwap?: () => void }) {
  const { db, mutate } = useStore();
  const cards = useCards();
  const me = useMe();
  const wide = useWide();
  const t = today();
  const horses = db.horses.filter((h) => h.ownerId === owner.id);
  const first = owner.name.split(' ')[0];
  const auto = db.yard.autoInvoice;

  const [issued, setIssued] = useState(t);
  const [dueDate, setDueDate] = useState<string>();
  const due = dueDate ?? addDays(issued, auto?.dueDays ?? 14);
  // Always this month to begin with, even once its livery has been billed. Next month's is there to choose, but doesn't put
  // itself on, or it would go out with somebody's one-off charge.
  const thisMonth = monthOf(t);
  const [month, setMonth] = useState(thisMonth);
  const [parts, setParts] = useState<Record<string, Part>>({});
  const [partFor, setPartFor] = useState<string>();
  // Only what's been changed from the suggestions, by key.
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<InvoiceLine[]>([]);
  const [pricing, setPricing] = useState<InvoiceLine>();
  const [note, setNote] = useState('');

  // The automatic run will bill livery by itself, so it isn't suggested here unless that's been and gone without this horse.
  const runWillDoIt = !!auto?.on && !billedFor(db, month).has(owner.id);
  const livery: (Offer & { horseId: string; billed: boolean })[] = horses.map((h) => {
    const part = parts[h.id];
    const already = liveryBilled(db, h, month);
    return {
      key: `livery:${h.id}:${month}`,
      horseId: h.id,
      title: h.name,
      sub: already
        ? `Already on ${already.number}`
        : `${h.livery} livery, ${part ? partWords(part, month) : monthName(month).split(' ')[0]}`,
      lines: [liveryLine(db, h, month, part?.days, part?.daily)],
      suggested: !already && !runWillDoIt,
      billed: !!already,
    };
  });
  const requests = (on(db, 'services') ? db.serviceRequests : []).filter(
    (r) => r.ownerId === owner.id && !r.invoiced && billableRequest(r),
  );
  const extras: Offer[] = requests.flatMap((r) => {
    const line = serviceLine(db, r);
    const h = db.horses.find((x) => x.id === r.horseId);
    if (!line) return [];
    return {
      key: `service:${r.id}`,
      title: withQty(db.services.find((s) => s.id === r.serviceId)!.name, r.quantity),
      sub: [h?.name, formatDate(r.date), r.status === 'Done' ? 'done' : 'accepted'].filter(Boolean).join(' · '),
      lines: [line],
      suggested: true,
    };
  });
  // Asked for, then taken off the price list: they still need charging for, so the price is typed in.
  const priceless = requests.filter((r) => !serviceLine(db, r) && !added.some((l) => l.from?.service === r.id));
  const lessons: Offer[] = (on(db, 'lessons') ? db.lessons : [])
    .filter((l) => l.booking?.ownerId === owner.id && !l.booking.invoiced)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .map((l) => ({
      key: `lesson:${l.id}`,
      title: `Lesson, ${l.minutes ?? 30} min`,
      sub: [
        db.horses.find((h) => h.id === l.booking?.horseId)?.name,
        `${formatDate(l.date)}, ${lessonLabel(l.time, l.minutes)}`,
        l.date > t && 'still to come',
      ]
        .filter(Boolean)
        .join(' · '),
      lines: [lessonLine(db, l)],
      suggested: l.date <= t,
    }));
  const ticked = (o: Offer) => ticks[o.key] ?? o.suggested;
  const tick = (o: Offer) => (v: boolean) => setTicks((s) => ({ ...s, [o.key]: v }));
  // Their share of what the yard pays Hoof & Home, if it's passed on. It only goes with a month's livery.
  const share: Offer[] = livery.some(ticked)
    ? feeShares(
        db,
        month,
      )(owner).map((line) => ({
        key: `share:${month}`,
        title: SHARE_LINE,
        sub: `Their share for ${monthName(month).split(' ')[0]}`,
        lines: [line],
        suggested: true,
      }))
    : [];
  const linesOf = (offers: Offer[]) => offers.filter(ticked).flatMap((o) => o.lines);
  const lines = [...linesOf([...livery, ...extras, ...lessons]), ...added, ...linesOf(share)];
  const total = sum(lines);
  const months = [lastMonth(thisMonth), thisMonth, nextMonth(thisMonth)];

  const save = (send: boolean) => {
    if (!lines.length) return;
    const id = uid('i');
    mutate((d) => void addInvoice(d, { id, ownerId: owner.id, lines, issued, due, note, send }, me.id));
    router.replace(`/invoice/${id}`);
    toast(send ? `Sent to ${first}` : 'Draft saved. Only you can see it');
  };

  const buttons = (
    <Row>
      <Button variant="secondary" label="Save draft" onPress={() => save(false)} disabled={!lines.length} />
      <Button
        icon="send"
        label={lines.length ? `Send · ${money(total)}` : 'Send'}
        onPress={() => save(true)}
        disabled={!lines.length}
        style={{ flex: 1 }}
      />
    </Row>
  );
  const part = horses.find((h) => h.id === partFor);

  const form = (
    <>
      <Card style={{ paddingVertical: 4, marginBottom: space.xl }}>
        <ListItem
          last
          title={owner.name}
          subtitle={horseNames(db, owner.id) || 'No horses yet'}
          left={<PersonAvatar name={owner.name} />}
          side={onSwap ? <LinkText label="Change" onPress={onSwap} style={{ paddingLeft: space.sm }} /> : undefined}
        />
      </Card>

      {livery.length > 0 && (
        <Section title="Livery">
          <Segmented
            label="Which month’s livery"
            options={months.map((m) => ({ key: m, label: monthName(m).split(' ')[0] }))}
            value={month}
            onChange={setMonth}
            style={{ marginBottom: space.md }}
          />
          <Card style={{ paddingVertical: 4 }}>
            {livery.map((o, i) => (
              <BillRow
                key={o.key}
                on={ticked(o)}
                onChange={tick(o)}
                title={o.title}
                sub={o.sub}
                amount={sum(o.lines)}
                last={i === livery.length - 1 && !share.length}
                link={
                  ticked(o)
                    ? {
                        label: parts[o.horseId] ? 'Change the days' : 'Part of the month?',
                        onPress: () => setPartFor(o.horseId),
                      }
                    : undefined
                }
              />
            ))}
            {share.map((o) => (
              <BillRow key={o.key} on={ticked(o)} onChange={tick(o)} title={o.title} sub={o.sub} amount={sum(o.lines)} last />
            ))}
          </Card>
        </Section>
      )}

      {(extras.length > 0 || lessons.length > 0 || priceless.length > 0) && (
        <Section
          title={lessons.length ? 'Extras and lessons' : 'Extras'}
          note="Not on an invoice yet. Untick any to leave for another time."
        >
          <Card style={{ paddingVertical: 4 }}>
            {[...extras, ...lessons].map((o, i, all) => (
              <BillRow
                key={o.key}
                on={ticked(o)}
                onChange={tick(o)}
                title={o.title}
                sub={o.sub}
                amount={sum(o.lines)}
                last={i === all.length - 1 && !priceless.length}
              />
            ))}
            {priceless.map((r, i) => {
              const h = db.horses.find((x) => x.id === r.horseId);
              return (
                <ListItem
                  key={r.id}
                  last={i === priceless.length - 1}
                  title="Something no longer on your price list"
                  subtitle={[h?.name, formatDate(r.date), r.notes].filter(Boolean).join(' · ')}
                  note="Tap to say what it was and the price"
                  onPress={() =>
                    setPricing({
                      id: uid('l'),
                      description: h ? `${h.name} (${formatDate(r.date, { weekday: false })})` : '',
                      qty: r.quantity ?? 1,
                      unitPrice: 0,
                      from: { service: r.id },
                    })
                  }
                />
              );
            })}
          </Card>
        </Section>
      )}

      <Section title="Anything else">
        <Lines lines={added} onChange={setAdded} />
      </Section>

      <Section title="Dates">
        <View style={wide ? { flexDirection: 'row', gap: space.lg } : undefined}>
          <View style={wide && { flex: 1 }}>
            <DateField label="Invoice date" value={issued} onChange={setIssued} />
          </View>
          <View style={wide && { flex: 1 }}>
            <DateField label="To be paid by" value={due} onChange={setDueDate} />
          </View>
        </View>
        <Field
          label={`Note to ${first}`}
          optional
          multiline
          value={note}
          onChangeText={setNote}
          placeholder="e.g. Thanks for bringing Pip’s rugs in"
        />
      </Section>
      {!db.yard.payment?.accountNumber && !db.yard.payment?.cardLink && !cards?.ready && (
        <Notice
          icon="credit-card"
          tone="rose"
          title={`${first} won’t know how to pay`}
          text="Add your bank details once and they go on every invoice."
          onPress={() => router.push({ pathname: '/yard-settings', params: { tab: 'Payments' } })}
        />
      )}
    </>
  );

  return (
    <>
      <Screen roomy footer={wide ? undefined : buttons}>
        {wide ? (
          <View style={{ flexDirection: 'row', gap: 32, alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>{form}</View>
            <Narrow.Provider value>
              <View style={{ width: 400 }}>
                <Eyebrow style={{ marginBottom: space.sm }}>What {first} gets</Eyebrow>
                <InvoicePaper
                  inv={{
                    id: 'new',
                    number: nextNumber(db.invoices.map((i) => i.number)),
                    ownerId: owner.id,
                    issued,
                    due,
                    lines,
                    note: note.trim() || undefined,
                    status: 'Draft',
                  }}
                />
                <View style={{ height: space.lg }} />
                {buttons}
              </View>
            </Narrow.Provider>
          </View>
        ) : (
          <>
            {form}
            {lines.length > 0 && <TotalRow lines={lines} />}
          </>
        )}
      </Screen>
      {part && (
        <PartMonth
          key={part.id}
          horse={part}
          month={month}
          value={parts[part.id]}
          onClose={() => setPartFor(undefined)}
          onSave={(p) =>
            setParts((s) => {
              const next = { ...s };
              if (p) next[part.id] = p;
              else delete next[part.id];
              return next;
            })
          }
        />
      )}
      {pricing && (
        <LineSheet
          title="What was it?"
          line={pricing}
          onClose={() => setPricing(undefined)}
          onSave={(l) => setAdded((a) => [...a, l])}
        />
      )}
    </>
  );
}

export default only(['yard'], NewInvoice, 'billing');
