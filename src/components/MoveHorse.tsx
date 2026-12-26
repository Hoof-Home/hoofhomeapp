import React, { useEffect, useState } from 'react';

import { Button, Empty, HorseAvatar, ListItem, SearchBox, Select, Small, matches } from '@/components/ui';
import { useStore } from '@/data/store';
import type { DB } from '@/data/types';
import { barnsOf, horseBarn } from '@/data/util';
import { colors, fonts } from '@/theme';

import { Sheet } from './Sheet';
import { toast } from './Toast';

const NONE = 'None';

/** Puts a horse in a stable (and its barn), or in a barn with no stable. A horse already in that stable swaps places. */
function place(d: DB, horseId: string, stableId: string | undefined, barn: string | undefined) {
  const h = d.horses.find((x) => x.id === horseId);
  if (!h) return;
  const other = stableId ? d.horses.find((x) => x.id !== h.id && x.stableId === stableId) : undefined;
  if (other) {
    // Swap: the other horse takes this horse's old stable (and barn).
    other.stableId = h.stableId;
    other.barn = h.stableId ? d.stables.find((s) => s.id === h.stableId)?.block : h.barn;
  }
  h.stableId = stableId;
  h.barn = stableId ? d.stables.find((s) => s.id === stableId)?.block : barn;
}

/**
 * Move a horse: choose its barn, stable and turnout field. Picking a stable another horse is in
 * swaps the two horses over.
 */
export function MoveHorse({ horseId, onClose }: { horseId?: string; onClose: () => void }) {
  const { db, mutate } = useStore();
  const horse = db.horses.find((h) => h.id === horseId);
  const [barn, setBarn] = useState<string | undefined>();
  const [stableId, setStableId] = useState<string | undefined>();
  const [paddockId, setPaddockId] = useState<string | undefined>();

  useEffect(() => {
    if (!horse) return;
    setBarn(horseBarn(db, horse));
    setStableId(horse.stableId);
    setPaddockId(horse.paddockId);
    // Only when a different horse is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [horseId]);

  if (!horse) return null;

  const stables = db.stables.filter((s) => !barn || s.block === barn);
  const occupant = (id: string) => db.horses.find((h) => h.id !== horse.id && h.stableId === id);
  const stableLabel = (id: string) => {
    const s = db.stables.find((x) => x.id === id);
    const o = occupant(id);
    return o ? `${s?.name} (swap with ${o.name})` : (s?.name ?? '');
  };
  const swapWith = stableId ? occupant(stableId) : undefined;

  const save = () => {
    mutate((d) => {
      place(d, horse.id, stableId, barn);
      const h = d.horses.find((x) => x.id === horse.id);
      if (h) h.paddockId = paddockId;
    });
    toast(swapWith ? `${horse.name} and ${swapWith.name} have swapped` : `${horse.name} moved`);
    onClose();
  };

  return (
    <Sheet
      onClose={onClose}
      title={`Move ${horse.name}`}
      footer={<Button label={swapWith ? `Swap with ${swapWith.name}` : 'Move'} onPress={save} />}
    >
      <Select
        label="Barn"
        options={[NONE, ...barnsOf(db)]}
        value={barn ?? NONE}
        onChange={(b) => {
          const next = b === NONE ? undefined : b;
          setBarn(next);
          const s = db.stables.find((x) => x.id === stableId);
          if (s && s.block !== next) setStableId(undefined);
        }}
      />
      <Select
        label="Stable"
        options={[NONE, ...stables.map((s) => stableLabel(s.id))]}
        value={stableId ? stableLabel(stableId) : NONE}
        onChange={(label) => {
          const s = stables.find((x) => stableLabel(x.id) === label);
          setStableId(s?.id);
          if (s) setBarn(s.block);
        }}
        hint={
          swapWith &&
          `${swapWith.name} will move to ${horse.name}’s current stable${
            horse.stableId ? ` (${db.stables.find((s) => s.id === horse.stableId)?.name})` : ' (none)'
          }.`
        }
      />
      <Select
        label="Turnout field"
        options={[NONE, ...db.paddocks.map((p) => p.name)]}
        value={db.paddocks.find((p) => p.id === paddockId)?.name ?? NONE}
        onChange={(name) => setPaddockId(db.paddocks.find((p) => p.name === name)?.id)}
      />
    </Sheet>
  );
}

/** An empty stable, tapped: pick the horse to put in it. Horses with no stable yet come first. */
export function FillStable({ stableId, onClose }: { stableId?: string; onClose: () => void }) {
  const { db, mutate } = useStore();
  const [q, setQ] = useState('');
  const stable = db.stables.find((s) => s.id === stableId);
  if (!stable) return null;
  const close = () => {
    setQ('');
    onClose();
  };
  const stableOf = (id?: string) => db.stables.find((s) => s.id === id)?.name;
  const horses = db.horses
    .filter((h) => matches(q, h.name, h.stableName))
    .sort((a, b) => Number(!!a.stableId) - Number(!!b.stableId) || a.name.localeCompare(b.name));
  return (
    <Sheet onClose={close} title={`Who’s going in ${stable.name}?`}>
      {db.horses.length > 8 && <SearchBox value={q} onChange={setQ} />}
      {!horses.length && (
        <Empty icon="heart" text={q ? `No horses match “${q.trim()}”.` : 'There are no horses on the yard yet.'} />
      )}
      {horses.map((h, i) => (
        <ListItem
          key={h.id}
          last={i === horses.length - 1}
          title={h.name}
          subtitle={h.stableId ? `Now in ${stableOf(h.stableId)}` : 'No stable yet'}
          left={<HorseAvatar name={h.name} colour={h.colour} photo={h.photo} size={38} />}
          right={!h.stableId ? <Small style={{ fontFamily: fonts.sansBold, color: colors.saddle }}>Put in</Small> : undefined}
          onPress={() => {
            mutate((d) => place(d, h.id, stable.id, stable.block));
            toast(`${h.name} is now in ${stable.name}`);
            close();
          }}
        />
      ))}
    </Sheet>
  );
}
