import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { Tip } from '@/components/help';
import { HorseRow } from '@/components/shared';
import { Button, Card, Empty, FilterChips, Screen, SearchBox, matches } from '@/components/ui';
import { inviteOwners } from '@/data/invites';
import { useMe, useStore } from '@/data/store';
import { barnsOf, horseBarn } from '@/data/util';
import { space } from '@/theme';

const ALL = 'all';
const VET = 'vet';
/** Barns are named by the yard, so their keys carry a mark that keeps a barn called "all" apart from All. */
const barnKey = (barn: string) => `barn:${barn}`;

/** Every horse on the yard, for the yard owner and staff: search by horse or owner, filter by barn. */
export default function AllHorses() {
  const { db } = useStore();
  const me = useMe();
  const [query, setQuery] = useState('');
  const { filter: asked, at } = useLocalSearchParams<{ filter?: string; at?: string }>();
  const [filter, setFilter] = useState<string>(asked === 'vet' ? VET : ALL);
  // The tab stays mounted, so opening it again from the Vet care box has to reset the filter.
  const [opened, setOpened] = useState(at);
  if (opened !== at) {
    setOpened(at);
    if (asked === 'vet') setFilter(VET);
  }

  const ownerName = (id: string) => db.users.find((u) => u.id === id)?.name ?? '';
  const inFilter = (key: string) =>
    db.horses.filter((h) => key === ALL || (key === VET ? h.underVetCare : barnKey(horseBarn(db, h) ?? '') === key));
  const horses = inFilter(filter)
    .filter((h) => matches(query, h.name, h.stableName, ownerName(h.ownerId)))
    .sort((a, b) => a.name.localeCompare(b.name));

  const yardOwner = me.role === 'yard';
  const add = () => router.push('/horse/edit');

  if (!db.horses.length)
    return (
      <Screen>
        <Tip screen="horses" />
        <Card>
          <Empty
            icon="heart"
            title="No horses yet"
            text={
              yardOwner
                ? 'Horse owners add their own when they join with your yard code. You can add the yard’s own horses yourself.'
                : 'They’ll show here as horse owners join the yard.'
            }
            action={yardOwner ? { label: 'Invite horse owners', icon: 'share', onPress: () => inviteOwners(db) } : undefined}
          />
          {yardOwner && <Button variant="ghost" icon="plus" label="Add a horse myself" onPress={add} />}
        </Card>
      </Screen>
    );

  return (
    <Screen>
      <Tip screen="horses" />
      <SearchBox value={query} onChange={setQuery} placeholder="Search horses or owners" />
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
      {horses.length ? (
        <Card style={{ paddingVertical: 4 }}>
          {horses.map((h, i) => (
            <HorseRow key={h.id} horse={h} db={db} last={i === horses.length - 1} />
          ))}
        </Card>
      ) : (
        <Card>
          <Empty
            icon={query ? 'search' : filter === VET ? 'check-circle' : 'heart'}
            text={
              query
                ? `No horses or owners match “${query.trim()}”.`
                : filter === VET
                  ? 'No horses are under vet care.'
                  : 'No horses here yet.'
            }
          />
        </Card>
      )}
      {yardOwner && <Button variant="secondary" icon="plus" label="Add a horse" onPress={add} style={{ marginTop: space.lg }} />}
    </Screen>
  );
}
