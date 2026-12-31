import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { Tip } from '@/components/help';
import { Owners } from '@/components/Owners';
import { HorseRow } from '@/components/shared';
import { MoveBar, type Moving, Stables } from '@/components/Stables';
import { Turnout } from '@/components/Turnout';
import { Button, Card, Empty, FilterChips, Screen, SearchBox, Segmented, matches } from '@/components/ui';
import { inviteOwners } from '@/data/invites';
import { useMe, useStore } from '@/data/store';
import { barnsOf, horseBarn } from '@/data/util';
import { space } from '@/theme';

const VIEWS = [
  { key: 'horses', label: 'Horses' },
  { key: 'stables', label: 'Stables' },
  { key: 'turnout', label: 'Turnout' },
  { key: 'owners', label: 'Owners' },
] as const;
type View_ = (typeof VIEWS)[number]['key'];

/** Not worth searching or sorting through fewer than this. */
const MANY = 9;

/**
 * Every horse on the yard, four ways: a list, whose stable is whose, which field they go in, and their owners. Links open one
 * with ?view=, and a new `at` each time, as this page stays open behind the others.
 */
export default function HorsesScreen() {
  const { db } = useStore();
  const me = useMe();
  const { view: asked, filter, at } = useLocalSearchParams<{ view?: string; filter?: string; at?: string }>();
  const wanted = VIEWS.find((v) => v.key === asked)?.key ?? (filter ? 'horses' : undefined);
  const [view, setView] = useState<View_>(wanted ?? 'horses');
  const link = `${asked} ${filter} ${at}`;
  const [opened, setOpened] = useState(link);
  const [q, setQ] = useState('');
  const [moving, setMoving] = useState<Moving>();
  const show = (v: View_) => {
    setView(v);
    setQ('');
    setMoving(undefined);
  };
  if (opened !== link) {
    setOpened(link);
    if (wanted) show(wanted);
  }

  if (!db.horses.length && !db.users.some((u) => u.role === 'owner') && view === 'horses' && !db.stables.length)
    return (
      <Screen>
        <NoHorses />
      </Screen>
    );
  const many = db.horses.length >= MANY;
  return (
    <Screen
      roomy={view === 'stables'}
      footer={
        view === 'stables' && moving !== undefined ? <MoveBar moving={moving} onCancel={() => setMoving(undefined)} /> : undefined
      }
    >
      <Tip screen={me.role === 'owner' ? 'horses' : view === 'horses' ? 'horses' : 'yard'} />
      <Segmented label="Views" value={view} onChange={show} options={VIEWS} style={{ marginBottom: space.lg }} />
      <View style={{ maxWidth: 760 }}>
        {many && (
          <SearchBox
            value={q}
            onChange={setQ}
            placeholder={view === 'horses' || view === 'owners' ? 'Search horses or owners' : 'Search horses'}
          />
        )}
      </View>
      {view === 'horses' && <AllHorses q={q} vet={filter === 'vet' ? link : undefined} many={many} />}
      {view === 'stables' && <Stables q={q} moving={moving} setMoving={setMoving} />}
      {view === 'turnout' && <Turnout q={q} />}
      {view === 'owners' && <Owners q={q} />}
    </Screen>
  );
}

const ALL = 'all';
const VET = 'vet';
/** Barns are named by the yard, so their keys carry a mark that keeps a barn called "all" apart from All. */
const barnKey = (barn: string) => `barn:${barn}`;

/** The list, by name. A yard with a good few horses can narrow it to a barn, or to those under vet care. */
function AllHorses({ q, vet, many }: { q: string; vet?: string; many: boolean }) {
  const { db } = useStore();
  const me = useMe();
  const [filter, setFilter] = useState<string>(vet ? VET : ALL);
  const [opened, setOpened] = useState(vet);
  if (opened !== vet) {
    setOpened(vet);
    if (vet) setFilter(VET);
  }
  const ownerName = (id: string) => db.users.find((u) => u.id === id)?.name ?? '';
  const inFilter = (key: string) =>
    db.horses.filter((h) => key === ALL || (key === VET ? h.underVetCare : barnKey(horseBarn(db, h) ?? '') === key));
  const horses = inFilter(filter)
    .filter((h) => matches(q, h.name, h.stableName, ownerName(h.ownerId)))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!db.horses.length) return <NoHorses />;
  return (
    <>
      {(many || filter !== ALL) && (
        <FilterChips
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { key: ALL, label: 'All', count: db.horses.length },
            { key: VET, label: 'Vet care', count: inFilter(VET).length },
            ...barnsOf(db).map((b) => ({ key: barnKey(b), label: b, count: inFilter(barnKey(b)).length })),
          ]}
        />
      )}
      {horses.length ? (
        // The line under the views does for the top of a list that comes straight after it.
        <Card list style={!many && { borderTopWidth: 0, marginTop: -space.sm }}>
          {horses.map((h, i) => (
            <HorseRow key={h.id} horse={h} db={db} last={i === horses.length - 1} />
          ))}
        </Card>
      ) : (
        <Empty
          icon={q ? 'search' : filter === VET ? 'check-circle' : 'horse'}
          text={
            q
              ? `No horses or owners match “${q.trim()}”.`
              : filter === VET
                ? 'No horses are under vet care.'
                : 'No horses here yet.'
          }
        />
      )}
      {me.role === 'yard' && (
        <Button
          variant="secondary"
          icon="plus"
          label="Add a horse"
          onPress={() => router.push('/horse/edit')}
          style={{ marginTop: space.xl }}
        />
      )}
    </>
  );
}

/** A new yard: its horse owners bring their own horses, so inviting them comes first. */
function NoHorses() {
  const { db } = useStore();
  const me = useMe();
  const yardOwner = me.role === 'yard';
  return (
    <>
      <Empty
        icon="horse"
        title="No horses yet"
        text={
          yardOwner
            ? 'Horse owners add their own when they join with your yard code. You can add the yard’s own horses yourself.'
            : 'They’ll show here as horse owners join the yard.'
        }
        action={yardOwner ? { label: 'Invite horse owners', icon: 'send', onPress: () => inviteOwners(db) } : undefined}
      />
      {yardOwner && (
        <Button variant="ghost" icon="plus" label="Add a horse myself" onPress={() => router.push('/horse/edit')} />
      )}
    </>
  );
}
