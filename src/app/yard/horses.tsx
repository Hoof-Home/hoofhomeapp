import { Tip } from '@/components/help';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';

import { HorseCard } from '@/components/shared';
import { Chips, Empty, Screen, SearchBox, Small, matches } from '@/components/ui';
import { useStore } from '@/data/store';
import { barnsOf, horseBarn } from '@/data/util';
import { space } from '@/theme';

const ALL = 'All';
const VET = 'Vet care';

/** Every horse on the yard, for the yard owner and staff: search by horse or owner, filter by barn. */
export default function AllHorses() {
  const { db } = useStore();
  const [query, setQuery] = useState('');
  const { filter: asked, at } = useLocalSearchParams<{ filter?: string; at?: string }>();
  const [filter, setFilter] = useState(asked === 'vet' ? VET : ALL);
  // The tab stays mounted, so opening it again from the Vet care box has to reset the filter.
  useEffect(() => {
    if (asked === 'vet') setFilter(VET);
  }, [asked, at]);
  const q = query.trim().toLowerCase();
  const ownerName = (id: string) => db.users.find((u) => u.id === id)?.name ?? '';
  const horses = db.horses
    .filter((h) => filter === ALL || (filter === VET ? h.underVetCare : horseBarn(db, h) === filter))
    .filter((h) => matches(q, h.name, h.stableName, ownerName(h.ownerId)))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Screen>
      <Tip screen="horses" />
      <SearchBox value={query} onChange={setQuery} placeholder="Search horses or owners" />
      <Chips options={[ALL, ...barnsOf(db), VET]} value={filter} onChange={setFilter} />
      <Small style={{ marginBottom: space.md }}>
        {horses.length} of {db.horses.length} {db.horses.length === 1 ? 'horse' : 'horses'}
      </Small>
      {horses.length === 0 && <Empty icon="search" text="No horses match." />}
      {horses.map((h) => (
        <HorseCard key={h.id} horse={h} db={db} showOwner />
      ))}
    </Screen>
  );
}
