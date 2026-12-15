import { Tip } from '@/components/help';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import {
  Button,
  Card,
  Chip,
  Field,
  HorseAvatar,
  Icon,
  ListItem,
  PersonAvatar,
  Pill,
  Row,
  Screen,
  Section,
  Small,
  Toggle,
  Select,
  SearchBox,
  matches,
} from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import type { Horse, TurnoutTime } from '@/data/types';
import { balance, barnsOf, money, turnoutLabel, uid } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';
import { on } from '@/data/features';
import { MoveHorse } from '@/components/MoveHorse';

type View_ = 'Stables' | 'Turnout' | 'Liveries';

/** The yard owner's and staff's view of the yard: who is in which stable, the turnout plan, and the liveries. */
export default function YardScreen() {
  const [tab, setTab] = useState<View_>('Stables');
  const [q, setQ] = useState('');
  return (
    <Screen>
      <Tip screen="yard" />
      <Row style={{ marginBottom: space.md }}>
        {(['Stables', 'Turnout', 'Liveries'] as const).map((t) => (
          <Chip key={t} label={t} active={tab === t} onPress={() => setTab(t)} />
        ))}
      </Row>
      <SearchBox value={q} onChange={setQ} placeholder={tab === 'Liveries' ? 'Search horses or owners' : 'Search horses'} />
      {tab === 'Stables' && <Stables q={q} />}
      {tab === 'Turnout' && <Turnout q={q} />}
      {tab === 'Liveries' && <Liveries q={q} />}
    </Screen>
  );
}

function Stables({ q }: { q: string }) {
  const { db, me, mutate } = useStore();
  // Only the yard owner moves horses; staff can look.
  const canMove = me?.role === 'yard';
  const [moving, setMoving] = useState<string | undefined>();
  const blocks = barnsOf(db);
  const [name, setName] = useState('');
  const [newBarn, setNewBarn] = useState<string | undefined>(blocks[0]);
  const empty = db.stables.filter((s) => !db.horses.some((h) => h.stableId === s.id)).length;
  const searching = !!q.trim();
  const hit = (h: Horse | undefined) => !!h && matches(q, h.name, h.stableName);
  const unstabled = db.horses.filter((h) => !h.stableId && !h.barn && (!searching || hit(h)));
  const found = db.horses.filter((h) => hit(h));
  return (
    <>
      <Small style={{ marginBottom: space.md }}>
        {blocks.length} barns · {db.stables.length} stables · {empty} empty. Tap a horse to open their profile, or the arrows to
        move it; choose a horse's barn and stable from its edit screen. Add or remove barns in Yard settings.
      </Small>
      {searching && !found.length && <Small style={{ marginBottom: space.md }}>No horses match “{q.trim()}”.</Small>}
      {blocks.map((b) => {
        const loose = db.horses.filter((h) => !h.stableId && h.barn === b && (!searching || hit(h)));
        if (
          searching &&
          !loose.length &&
          !db.stables.some((s) => s.block === b && hit(db.horses.find((x) => x.stableId === s.id)))
        )
          return null;
        return (
          <Section key={b} title={b}>
            {!db.stables.some((s) => s.block === b) && !loose.length && <Small>No stables or horses in this barn yet.</Small>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {db.stables
                .filter((s) => s.block === b && (!searching || hit(db.horses.find((x) => x.stableId === s.id))))
                .map((s) => {
                  const h = db.horses.find((x) => x.stableId === s.id);
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => h && router.push(`/horse/${h.id}`)}
                      style={{
                        width: '48%',
                        minHeight: 92,
                        padding: space.md,
                        borderRadius: radius.md,
                        borderWidth: h ? 0.5 : 1,
                        borderStyle: h ? 'solid' : 'dashed',
                        borderColor: h?.underVetCare ? colors.rose : colors.stone,
                        backgroundColor: h ? (h.underVetCare ? colors.roseSoft : colors.paper) : 'transparent',
                      }}
                    >
                      <Row style={{ justifyContent: 'space-between' }}>
                        <Text style={{ fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 1.6, color: colors.saddle }}>
                          {s.name.toUpperCase()}
                        </Text>
                        {h && canMove && (
                          <Pressable onPress={() => setMoving(h.id)} hitSlop={10} accessibilityLabel={`Move ${h.name}`}>
                            <Icon name="move" size={14} color={colors.forestSoft} />
                          </Pressable>
                        )}
                      </Row>
                      {h ? (
                        <Row style={{ marginTop: space.sm }}>
                          <HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={34} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontFamily: fonts.serif, fontSize: 18, color: colors.ink }}>{h.name}</Text>
                            <Small>
                              {h.livery}
                              {h.underVetCare ? ' · vet care' : ''}
                            </Small>
                          </View>
                        </Row>
                      ) : (
                        <Small style={{ marginTop: space.sm }}>Empty</Small>
                      )}
                    </Pressable>
                  );
                })}
            </View>
            {loose.length > 0 && (
              <Card style={{ paddingVertical: 0, marginTop: space.sm }}>
                {loose.map((h, i) => (
                  <ListItem
                    key={h.id}
                    last={i === loose.length - 1}
                    title={h.name}
                    subtitle={`In ${b} · no stable yet${canMove ? ' · tap to move' : ''}`}
                    left={<HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={34} />}
                    onPress={() => (canMove ? setMoving(h.id) : router.push(`/horse/${h.id}`))}
                  />
                ))}
              </Card>
            )}
          </Section>
        );
      })}
      {unstabled.length > 0 && (
        <Section title="No barn yet">
          <Card style={{ paddingVertical: 0 }}>
            {unstabled.map((h, i) => (
              <ListItem
                key={h.id}
                last={i === unstabled.length - 1}
                title={h.name}
                subtitle={`${h.livery} livery${canMove ? ' · tap to choose a barn and stable' : ''}`}
                left={<HorseAvatar name={h.name} colour={h.colour} size={34} />}
                onPress={() => (canMove ? setMoving(h.id) : router.push(`/horse/${h.id}`))}
              />
            ))}
          </Card>
        </Section>
      )}
      <MoveHorse horseId={moving} onClose={() => setMoving(undefined)} />
      <Section title="Add a stable">
        {blocks.length > 0 && <Select label="Barn" options={blocks} value={newBarn} onChange={setNewBarn} />}
        <Row>
          <View style={{ flex: 1 }}>
            <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Stable 6" />
          </View>
          <Button
            small
            label="Add"
            icon="plus"
            disabled={!name.trim()}
            onPress={() => {
              mutate((d) => {
                d.stables.push({ id: uid('s'), name: name.trim(), block: newBarn ?? blocks[0] ?? 'Main yard' });
              });
              setName('');
            }}
          />
        </Row>
      </Section>
    </>
  );
}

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
  const [name, setName] = useState('');
  const timeOf = (h: Horse): TurnoutTime | undefined => (season === 'Winter' ? h.turnoutWinter : h.turnoutSummer);
  const shown = db.horses.filter((h) => matches(q, h.name, h.stableName));
  const byTime = (a: Horse, b: Horse) =>
    (TIME_ORDER[timeOf(a) ?? ''] ?? 9) - (TIME_ORDER[timeOf(b) ?? ''] ?? 9) || a.name.localeCompare(b.name);
  const noField = shown.filter((h) => !db.paddocks.some((p) => p.id === h.paddockId)).sort(byTime);
  const keptIn = shown.filter((h) => timeOf(h) === 'Kept in').length;

  const horseRow = (h: Horse, last: boolean) => {
    const t = timeOf(h);
    const stable = db.stables.find((s) => s.id === h.stableId)?.name;
    return (
      <ListItem
        key={h.id}
        last={last}
        title={h.name}
        subtitle={[stable, h.underVetCare ? 'Under vet care' : ''].filter(Boolean).join(' · ') || undefined}
        left={<HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={34} />}
        right={<Pill tone={t === 'Kept in' ? 'saddle' : t ? 'moss' : 'oat'} label={t ?? 'Not set'} />}
        onPress={() => router.push(`/horse/${h.id}`)}
      />
    );
  };

  return (
    <>
      <Row style={{ marginBottom: space.sm }}>
        {(['Winter', 'Summer'] as const).map((s) => (
          <Chip key={s} label={`${s} turnout`} active={season === s} onPress={() => setSeason(s)} />
        ))}
      </Row>
      <Small style={{ marginBottom: space.md }}>
        Which horses go in each field, and when, for {season.toLowerCase()}
        {season === seasonNow() ? ' (now)' : ''}.{keptIn ? ` ${keptIn} kept in.` : ''}
        {yardOwner ? " Set a horse's field and routine on its edit screen." : ''}
      </Small>
      {db.paddocks.map((p) => {
        const horses = shown.filter((h) => h.paddockId === p.id).sort(byTime);
        if (q.trim() && !horses.length) return null;
        const out = horses.filter((h) => timeOf(h) && timeOf(h) !== 'Kept in').length;
        return (
          <Card key={p.id} style={{ marginBottom: space.md }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row>
                <Icon name="sun" color={colors.saddle} />
                <Text style={{ fontFamily: fonts.serif, fontSize: 20, color: colors.ink }}>{p.name}</Text>
              </Row>
              {p.resting ? <Pill tone="saddle" label="Resting" /> : <Pill tone="moss" label={`${out} out`} />}
            </Row>
            {!!p.notes && <Small style={{ marginTop: 4 }}>{p.notes}</Small>}
            {p.resting && horses.length > 0 && (
              <Small style={{ marginTop: 4, color: colors.rose }}>Resting: these horses need another field for now.</Small>
            )}
            <View style={{ marginTop: space.sm }}>
              {horses.map((h, i) => horseRow(h, i === horses.length - 1))}
              {!horses.length && <Small>No horses in this field.</Small>}
            </View>
            {yardSide && (
              <View style={{ marginTop: space.md }}>
                <Toggle
                  label="Resting"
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
        <Section title="No field yet">
          <Card style={{ paddingVertical: 0 }}>{noField.map((h, i) => horseRow(h, i === noField.length - 1))}</Card>
        </Section>
      )}
      {q.trim() && !shown.length && <Small>No horses match “{q.trim()}”.</Small>}
      {yardSide && (
        <Section title="Add a field">
          <Row>
            <View style={{ flex: 1 }}>
              <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Bottom paddock" />
            </View>
            <Button
              small
              label="Add"
              icon="plus"
              disabled={!name.trim()}
              onPress={() => {
                mutate((d) => {
                  d.paddocks.push({ id: uid('p'), name: name.trim(), notes: '', resting: false });
                });
                setName('');
              }}
            />
          </Row>
        </Section>
      )}
    </>
  );
}

function Liveries({ q }: { q: string }) {
  const { db, me } = useStore();
  // Staff see who owns which horse and how to reach them, but not accounts.
  const staff = me?.role === 'staff';
  const owners = db.users
    .filter((u) => u.role === 'owner')
    .filter((o) => matches(q, o.name, ...db.horses.filter((h) => h.ownerId === o.id).map((h) => h.name)));
  return (
    <>
      {owners.map((o) => {
        const horses = db.horses.filter((h) => h.ownerId === o.id);
        const bal = balance(db, o.id);
        return (
          <Card key={o.id} onPress={() => router.push(`/client/${o.id}`)} style={{ marginBottom: space.md }}>
            <Row gap={space.md}>
              <PersonAvatar name={o.name} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>{o.name}</Text>
                <Small>{horses.map((h) => h.name).join(', ') || 'No horses'}</Small>
                {!!o.phone && <Small>{o.phone}</Small>}
              </View>
              {staff || !on(db, 'billing') ? (
                <Icon name="chevron-right" color={colors.faint} />
              ) : bal > 0.005 ? (
                <Pill tone="saddle" label={`${money(bal)} due`} />
              ) : (
                <Pill tone="moss" label="Settled" />
              )}
            </Row>
          </Card>
        );
      })}
      {q.trim() && !owners.length && <Small>No horses or owners match “{q.trim()}”.</Small>}
      {!staff && <Small style={{ textAlign: 'center' }}>New liveries join with your yard code, from Settings → Users.</Small>}
    </>
  );
}
