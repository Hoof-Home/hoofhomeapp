import React, { useState } from 'react';
import { View } from 'react-native';

import { liveryPrice, ownPrice } from '@/data/billing';
import { useStore } from '@/data/store';
import type { Horse, LiveryType, User } from '@/data/types';
import { money } from '@/data/util';
import { tabular } from '@/theme';

import { Sheet } from './Sheet';
import { toast } from './Toast';
import { Button, Chips, Field, ListItem, LongList, Section, Small, Strong, Toggle } from './ui';

/**
 * What each horse owner pays for livery, a row for each horse. Tap one to put them on a different price: one of the
 * yard's livery types, or a price of their own. For one owner, or everyone. Only for the yard owner.
 */
export function WhoPays({ owner }: { owner?: User }) {
  const { db } = useStore();
  const [changing, setChanging] = useState<string>();
  const rows = db.users
    .filter((u) => (owner ? u.id === owner.id : u.role === 'owner'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((u) => db.horses.filter((h) => h.ownerId === u.id).map((h) => ({ u, h })));
  if (!rows.length) return null;
  const now = rows.find((r) => r.h.id === changing);
  return (
    <Section title={owner ? 'Livery price' : 'Who pays what'} note="Tap to change what they pay each month.">
      <LongList
        items={rows}
        row={({ u, h }, last) => (
          <ListItem
            last={last}
            title={owner ? h.name : u.name}
            subtitle={owner ? `${h.livery} livery` : `${h.name} · ${h.livery} livery`}
            note={ownPrice(db, h) === undefined ? undefined : `Their own price, usually ${money(db.yard.liveryPrices[h.livery])}`}
            right={
              <View>
                <Strong style={tabular}>{money(liveryPrice(db, h))}</Strong>
              </View>
            }
            onPress={() => setChanging(h.id)}
          />
        )}
      />
      {now && <ChangePrice horse={now.h} owner={now.u} onClose={() => setChanging(undefined)} />}
    </Section>
  );
}

function ChangePrice({ horse, owner, onClose }: { horse: Horse; owner: User; onClose: () => void }) {
  const { db, mutate } = useStore();
  const was = ownPrice(db, horse);
  const [livery, setLivery] = useState<LiveryType>(horse.livery);
  const [own, setOwn] = useState(was !== undefined);
  const [typed, setTyped] = useState(was === undefined ? '' : String(was));
  const first = owner.name.split(' ')[0];
  const usual = db.yard.liveryPrices[livery];
  const kinds = Object.keys(db.yard.liveryPrices) as LiveryType[];
  const label = (k: LiveryType) => `${k} · ${money(db.yard.liveryPrices[k])}`;
  const price = Math.round(Number(typed) * 100) / 100;
  const ok = !own || (typed !== '' && Number.isFinite(price));

  const save = () => {
    if (!ok) return;
    mutate((d) => {
      const h = d.horses.find((x) => x.id === horse.id);
      const u = d.users.find((x) => x.id === owner.id);
      if (!h || !u) return;
      h.livery = livery;
      const prices = { ...u.ownPrices };
      if (own) prices[h.id] = { livery, price };
      else delete prices[h.id];
      u.ownPrices = Object.keys(prices).length ? prices : undefined;
    });
    onClose();
    toast(`${horse.name}: ${livery} livery, ${money(own ? price : usual)} a month`);
  };

  return (
    <Sheet
      onClose={onClose}
      title={`${horse.name}’s livery`}
      note={`What ${owner.name} pays each month.`}
      footer={<Button label="Save" onPress={save} disabled={!ok} />}
    >
      <Chips
        label="Livery"
        options={kinds.map(label)}
        value={label(livery)}
        onChange={(v) => setLivery(kinds.find((k) => label(k) === v) ?? livery)}
      />
      <Toggle
        label={`A different price for ${first}`}
        hint={`In place of the usual ${money(usual)}. Other owners don’t see it.`}
        value={own}
        onChange={setOwn}
      />
      {own && (
        <Field
          label="Price a month"
          prefix="£"
          keyboardType="decimal-pad"
          value={typed}
          onChangeText={(v) => setTyped(v.replace(/[^\d.]/g, ''))}
          problem={typed !== '' && !ok ? 'Check the price.' : undefined}
          autoFocus={was === undefined}
        />
      )}
      <Small>Invoices you’ve already made keep the price they were made with.</Small>
    </Sheet>
  );
}
