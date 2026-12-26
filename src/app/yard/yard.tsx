import { router } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { FillStable, MoveHorse } from '@/components/MoveHorse';
import { Tip } from '@/components/help';
import { type Press, eased } from '@/components/press';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import {
  Button,
  Card,
  Empty,
  Field,
  Heading,
  HorseAvatar,
  Icon,
  IconButton,
  LinkText,
  ListItem,
  PersonAvatar,
  Pill,
  Row,
  Screen,
  SearchBox,
  Section,
  Segmented,
  Select,
  Small,
  Toggle,
  matches,
} from '@/components/ui';
import { useWide } from '@/components/useWide';
import { on } from '@/data/features';
import { inviteOwners } from '@/data/invites';
import { useMe, useStore } from '@/data/store';
import type { Horse, TurnoutTime } from '@/data/types';
import { balance, barnsOf, money, uid } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

type View_ = 'Stables' | 'Turnout' | 'Liveries';

/** The yard owner's and staff's view of the yard: who is in which stable, the turnout plan, and the liveries. */
export default function YardScreen() {
  const [tab, setTab] = useState<View_>('Stables');
  const [q, setQ] = useState('');
  const { db } = useStore();
  // Nothing to search through on a small yard.
  const many = db.horses.length > 6;
  return (
    <Screen roomy={tab === 'Stables'}>
      <Tip screen="yard" />
      <View style={{ maxWidth: 720 }}>
        <Segmented
          label="Yard views"
          value={tab}
          onChange={(t) => {
            setTab(t);
            setQ('');
          }}
          options={(['Stables', 'Turnout', 'Liveries'] as const).map((key) => ({ key, label: key }))}
          style={{ marginBottom: many ? space.md : space.lg }}
        />
        {many && (
          <SearchBox value={q} onChange={setQ} placeholder={tab === 'Liveries' ? 'Search horses or owners' : 'Search horses'} />
        )}
      </View>
      {tab === 'Stables' && <Stables q={q} />}
      {tab === 'Turnout' && <Turnout q={q} />}
      {tab === 'Liveries' && <Liveries q={q} />}
    </Screen>
  );
}

/* ---------- Stables ---------- */

function Stables({ q }: { q: string }) {
  const { db, me } = useStore();
  const wide = useWide();
  // Only the yard owner moves horses; staff can look.
  const canMove = me?.role === 'yard';
  const [moving, setMoving] = useState<string | undefined>();
  const [filling, setFilling] = useState<string | undefined>();
  const [adding, setAdding] = useState<string | undefined>();
  const blocks = barnsOf(db);
  const inStable = (id: string) => db.horses.find((h) => h.stableId === id);
  const empty = db.stables.filter((s) => !inStable(s.id)).length;
  const searching = !!q.trim();
  const hit = (h: Horse | undefined) => !!h && matches(q, h.name, h.stableName);
  const unstabled = db.horses.filter((h) => !h.stableId && !h.barn && (!searching || hit(h)));
  const found = db.horses.filter((h) => hit(h));
  const across = wide ? 4 : 2;
  return (
    <>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.lg }} gap={space.md}>
        <Small style={{ flex: 1 }}>
          {db.stables.length} {db.stables.length === 1 ? 'stable' : 'stables'}, {empty ? `${empty} empty` : 'all full'}.
          {canMove && ' Tap the arrows to move a horse.'}
        </Small>
        <LinkText icon="plus" label="Add stable" onPress={() => setAdding(blocks[0] ?? '')} />
      </Row>
      {searching && !found.length && <Small style={{ marginBottom: space.md }}>No horses match “{q.trim()}”.</Small>}
      {blocks.map((b) => {
        const stables = db.stables.filter((s) => s.block === b);
        const shown = stables.filter((s) => !searching || hit(inStable(s.id)));
        const loose = db.horses.filter((h) => !h.stableId && h.barn === b && (!searching || hit(h)));
        if (searching && !loose.length && !shown.length) return null;
        return (
          <Section
            key={b}
            title={b}
            note={stables.length ? `${stables.filter((s) => inStable(s.id)).length} of ${stables.length} full` : undefined}
          >
            {!stables.length && !loose.length && <Small>No stables or horses in this barn yet.</Small>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -4 }}>
              {shown.map((s) => {
                const h = inStable(s.id);
                return (
                  <View key={s.id} style={{ width: `${100 / across}%`, padding: 4 }}>
                    {h ? (
                      <StableTile name={s.name} horse={h} onMove={canMove ? () => setMoving(h.id) : undefined} />
                    ) : (
                      <EmptyStable name={s.name} onPress={canMove && db.horses.length ? () => setFilling(s.id) : undefined} />
                    )}
                  </View>
                );
              })}
            </View>
            {loose.length > 0 && (
              <Card style={{ paddingVertical: 4, marginTop: space.sm }}>
                {loose.map((h, i) => (
                  <Unstabled
                    key={h.id}
                    horse={h}
                    text="No stable yet"
                    last={i === loose.length - 1}
                    onMove={canMove ? () => setMoving(h.id) : undefined}
                  />
                ))}
              </Card>
            )}
          </Section>
        );
      })}
      {unstabled.length > 0 && (
        <Section title="No barn yet">
          <Card style={{ paddingVertical: 4 }}>
            {unstabled.map((h, i) => (
              <Unstabled
                key={h.id}
                horse={h}
                text={`${h.livery} livery`}
                last={i === unstabled.length - 1}
                onMove={canMove ? () => setMoving(h.id) : undefined}
              />
            ))}
          </Card>
        </Section>
      )}
      {canMove && (
        <Small>
          Need another barn? Add one in{' '}
          <Text
            accessibilityRole="link"
            onPress={() => router.push({ pathname: '/yard-settings', params: { tab: 'Barns' } })}
            style={{ fontFamily: fonts.sansBold, color: colors.saddle }}
          >
            Yard settings
          </Text>
          .
        </Small>
      )}
      <MoveHorse horseId={moving} onClose={() => setMoving(undefined)} />
      <FillStable stableId={filling} onClose={() => setFilling(undefined)} />
      <AddStable barn={adding} barns={blocks} onClose={() => setAdding(undefined)} />
    </>
  );
}

/** A stable with a horse in it: tap the horse for its page, or the arrows to move it. */
function StableTile({ name, horse: h, onMove }: { name: string; horse: Horse; onMove?: () => void }) {
  return (
    <View
      style={{
        flexGrow: 1,
        minHeight: 100,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: h.underVetCare ? '#E6C6BE' : '#EADFCF',
        backgroundColor: h.underVetCare ? colors.roseSoft : colors.paper,
      }}
    >
      <Pressable
        onPress={() => router.push(`/horse/${h.id}`)}
        accessibilityRole="link"
        accessibilityLabel={`${name}: ${h.name}, ${h.livery} livery${h.underVetCare ? ', under vet care' : ''}`}
        style={({ pressed, hovered }: Press) => [
          { flexGrow: 1, padding: space.md, borderRadius: radius.md },
          eased,
          hovered && { backgroundColor: 'rgba(122, 74, 52, 0.05)' },
          pressed && { opacity: 0.65 },
        ]}
      >
        <StableName>{name}</StableName>
        <Row style={{ marginTop: 10 }}>
          <HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={36} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.serif, fontSize: 17.5, lineHeight: 23, color: colors.ink }}>
              {h.name}
            </Text>
            <Small numberOfLines={1} style={h.underVetCare ? { color: colors.rose, fontFamily: fonts.sansMedium } : undefined}>
              {h.underVetCare ? 'Vet care' : `${h.livery} livery`}
            </Small>
          </View>
        </Row>
      </Pressable>
      {onMove && (
        <View style={{ position: 'absolute', top: 1, right: 1 }}>
          <IconButton name="move" size={17} color={colors.muted} label={`Move ${h.name}`} onPress={onMove} />
        </View>
      )}
    </View>
  );
}

/** A stable with no one in it. The yard owner taps it to choose who goes in. */
function EmptyStable({ name, onPress }: { name: string; onPress?: () => void }) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? `${name}, empty. Put a horse in` : `${name}, empty`}
      style={({ pressed, hovered }: Press) => [
        {
          flexGrow: 1,
          minHeight: 100,
          padding: space.md,
          borderRadius: radius.md,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: colors.taupe,
        },
        eased,
        hovered && onPress && { backgroundColor: colors.paper },
        pressed && { opacity: 0.6 },
      ]}
    >
      <StableName>{name}</StableName>
      <Row style={{ marginTop: 14 }} gap={6}>
        {onPress && <Icon name="plus" size={15} color={colors.saddle} />}
        <Small style={onPress ? { fontFamily: fonts.sansMedium, color: colors.saddle } : undefined}>
          {onPress ? 'Put a horse in' : 'Empty'}
        </Small>
      </Row>
    </Pressable>
  );
}

function StableName({ children }: { children: string }) {
  return (
    <Text
      numberOfLines={1}
      style={{
        fontFamily: fonts.sansBold,
        fontSize: 11,
        lineHeight: 15,
        letterSpacing: 1.4,
        textTransform: 'uppercase',
        color: colors.saddle,
        paddingRight: 28,
      }}
    >
      {children}
    </Text>
  );
}

/** A horse that isn't in a stable. The yard owner taps to choose one; staff go to its page. */
function Unstabled({ horse: h, text, last, onMove }: { horse: Horse; text: string; last: boolean; onMove?: () => void }) {
  return (
    <ListItem
      last={last}
      title={h.name}
      subtitle={text}
      left={<HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={38} />}
      onPress={() => router.push(`/horse/${h.id}`)}
      side={onMove && <Button small variant="secondary" label="Choose stable" onPress={onMove} />}
    />
  );
}

function AddStable({ barn, barns, onClose }: { barn?: string; barns: string[]; onClose: () => void }) {
  const { mutate } = useStore();
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState<string | undefined>();
  if (barn === undefined) return null;
  const block = chosen ?? barn;
  const close = () => {
    setName('');
    setChosen(undefined);
    onClose();
  };
  const add = () => {
    if (!name.trim()) return;
    mutate((d) => {
      d.stables.push({ id: uid('s'), name: name.trim(), block: block || 'Main yard' });
    });
    toast(`${name.trim()} added`);
    close();
  };
  return (
    <Sheet onClose={close} title="Add a stable" footer={<Button label="Add stable" disabled={!name.trim()} onPress={add} />}>
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Stable 6" onSubmitEditing={add} />
      {barns.length > 1 && <Select label="Barn" options={barns} value={block} onChange={setChosen} />}
    </Sheet>
  );
}

/* ---------- Turnout ---------- */

/** Winter runs November to March; the rest of the year uses the summer routine. */
const seasonNow = (): 'Winter' | 'Summer' => {
  const m = new Date().getMonth() + 1;
  return m >= 11 || m <= 3 ? 'Winter' : 'Summer';
};
const TIME_ORDER: Record<string, number> = { Day: 0, 'Day & night': 1, Night: 2, 'Kept in': 3 };

/** The turnout plan: each field with the horses that go in it and when, for winter or summer; and anyone without a field. */
function Turnout({ q }: { q: string }) {
  const { db, mutate } = useStore();
  const me = useMe();
  const yardOwner = me.role === 'yard';
  // Staff could already rest fields and add them; that stays.
  const yardSide = yardOwner || me.role === 'staff';
  const [season, setSeason] = useState<'Winter' | 'Summer'>(seasonNow());
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<string | undefined>();
  const [name, setName] = useState('');
  const timeOf = (h: Horse): TurnoutTime | undefined => (season === 'Winter' ? h.turnoutWinter : h.turnoutSummer);
  const shown = db.horses.filter((h) => matches(q, h.name, h.stableName));
  const byTime = (a: Horse, b: Horse) =>
    (TIME_ORDER[timeOf(a) ?? ''] ?? 9) - (TIME_ORDER[timeOf(b) ?? ''] ?? 9) || a.name.localeCompare(b.name);
  const noField = shown.filter((h) => !db.paddocks.some((p) => p.id === h.paddockId)).sort(byTime);
  const keptIn = shown.filter((h) => timeOf(h) === 'Kept in').length;
  const closeAdd = () => {
    setName('');
    setAdding(false);
  };
  const add = () => {
    if (!name.trim()) return;
    mutate((d) => {
      d.paddocks.push({ id: uid('p'), name: name.trim(), notes: '', resting: false });
    });
    toast(`${name.trim()} added`);
    closeAdd();
  };

  const horseRow = (h: Horse, last: boolean) => {
    const t = timeOf(h);
    const stable = db.stables.find((s) => s.id === h.stableId)?.name;
    return (
      <ListItem
        key={h.id}
        last={last}
        title={h.name}
        subtitle={[stable, h.underVetCare ? 'Under vet care' : ''].filter(Boolean).join(' · ') || undefined}
        left={<HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={36} />}
        right={<Pill tone={t === 'Kept in' ? 'saddle' : t ? 'moss' : 'oat'} label={t ?? 'Not set'} />}
        onPress={() => router.push(`/horse/${h.id}`)}
        side={
          yardOwner && (
            <IconButton name="move" size={17} color={colors.muted} label={`Move ${h.name}`} onPress={() => setMoving(h.id)} />
          )
        }
      />
    );
  };

  return (
    <>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.md }} gap={space.md}>
        <Segmented
          label="Season"
          value={season}
          onChange={setSeason}
          options={[
            { key: 'Winter', label: 'Winter' },
            { key: 'Summer', label: 'Summer' },
          ]}
          style={{ width: 190, marginBottom: 0 }}
        />
        {yardSide && <LinkText icon="plus" label="Add field" onPress={() => setAdding(true)} />}
      </Row>
      <Small style={{ marginBottom: space.lg }}>
        {season === seasonNow() ? `The ${season.toLowerCase()} routine, running now.` : `The ${season.toLowerCase()} routine.`}
        {keptIn ? ` ${keptIn} kept in.` : ''}
        {yardOwner ? ' Change a horse’s times on its page.' : ''}
      </Small>
      {!db.paddocks.length && (
        <Card style={{ marginBottom: space.md }}>
          <Empty
            icon="sun"
            text="Add your fields to plan who goes where."
            action={yardSide ? { label: 'Add a field', icon: 'plus', onPress: () => setAdding(true) } : undefined}
          />
        </Card>
      )}
      {db.paddocks.map((p) => {
        const horses = shown.filter((h) => h.paddockId === p.id).sort(byTime);
        if (q.trim() && !horses.length) return null;
        const out = horses.filter((h) => timeOf(h) && timeOf(h) !== 'Kept in').length;
        return (
          <Card key={p.id} style={{ marginBottom: space.md, paddingBottom: 4 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Heading style={{ flex: 1 }}>{p.name}</Heading>
              {p.resting ? <Pill tone="saddle" label="Resting" /> : <Pill tone="moss" label={`${out} out`} />}
            </Row>
            {!!p.notes && <Small style={{ marginTop: 2 }}>{p.notes}</Small>}
            {p.resting && horses.length > 0 && (
              <Small style={{ marginTop: 2, color: colors.rose }}>Resting: these horses need another field for now.</Small>
            )}
            <View style={{ marginTop: 6 }}>
              {horses.map((h, i) => horseRow(h, i === horses.length - 1))}
              {!horses.length && <Small style={{ paddingVertical: 6 }}>No horses in this field.</Small>}
            </View>
            {yardSide && (
              <View style={{ marginTop: 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.oat }}>
                <Toggle
                  label="Resting this field"
                  value={p.resting}
                  onChange={(v) =>
                    mutate((d) => {
                      const x = d.paddocks.find((y) => y.id === p.id);
                      if (x) x.resting = v;
                    })
                  }
                />
              </View>
            )}
          </Card>
        );
      })}
      {noField.length > 0 && (
        <Section title="No field yet" style={{ marginTop: space.lg }}>
          <Card style={{ paddingVertical: 4 }}>{noField.map((h, i) => horseRow(h, i === noField.length - 1))}</Card>
        </Section>
      )}
      {!!q.trim() && !shown.length && <Small>No horses match “{q.trim()}”.</Small>}
      <MoveHorse horseId={moving} onClose={() => setMoving(undefined)} />
      <Sheet
        visible={adding}
        onClose={closeAdd}
        title="Add a field"
        footer={<Button label="Add field" disabled={!name.trim()} onPress={add} />}
      >
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Bottom paddock" onSubmitEditing={add} />
      </Sheet>
    </>
  );
}

/* ---------- Liveries ---------- */

function Liveries({ q }: { q: string }) {
  const { db, me } = useStore();
  // Staff see who owns which horse and how to reach them, but not accounts.
  const staff = me?.role === 'staff';
  const money_ = !staff && on(db, 'billing');
  const all = db.users.filter((u) => u.role === 'owner');
  const owners = all
    .filter((o) => matches(q, o.name, ...db.horses.filter((h) => h.ownerId === o.id).map((h) => h.name)))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!all.length)
    return (
      <Card>
        <Empty
          icon="users"
          title="No liveries yet"
          text={
            staff
              ? 'Horse owners show here once they join the yard.'
              : 'Send your horse owners an invite and they’ll show here when they join.'
          }
          action={staff ? undefined : { label: 'Invite horse owners', icon: 'share', onPress: () => inviteOwners(db) }}
        />
      </Card>
    );
  return (
    <>
      {owners.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {owners.map((o, i) => {
            const bal = money_ ? balance(db, o.id) : 0;
            return (
              <ListItem
                key={o.id}
                last={i === owners.length - 1}
                title={o.name}
                subtitle={
                  db.horses
                    .filter((h) => h.ownerId === o.id)
                    .map((h) => h.name)
                    .join(', ') || 'No horses yet'
                }
                note={bal > 0.005 ? `${money(bal)} to pay` : undefined}
                left={<PersonAvatar name={o.name} size={42} />}
                onPress={() => router.push(`/client/${o.id}`)}
                side={
                  !!o.phone && (
                    <IconButton
                      name="phone"
                      label={`Call ${o.name}`}
                      onPress={() => Linking.openURL(`tel:${o.phone.replace(/[^\d+]/g, '')}`)}
                    />
                  )
                }
              />
            );
          })}
        </Card>
      )}
      {!!q.trim() && !owners.length && <Small>No horses or owners match “{q.trim()}”.</Small>}
      {!staff && (
        <Button
          variant="secondary"
          icon="share"
          label="Invite horse owners"
          onPress={() => inviteOwners(db)}
          style={{ marginTop: space.lg }}
        />
      )}
    </>
  );
}
