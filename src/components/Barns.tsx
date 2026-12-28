import React, { useState } from 'react';
import { View } from 'react-native';

import { useStore } from '@/data/store';
import { barnsOf, horseBarn, renameBarn, setStableCount, stablesInTheWay } from '@/data/util';
import { space } from '@/theme';

import { MoreMenu } from './MoreMenu';
import { Sheet } from './Sheet';
import { toast } from './Toast';
import { Button, Card, Field, FieldLabel, Row, Section, Small, Stepper, Strong, confirm, styles } from './ui';

/** The yard's barns and how many stables each has. Everything saves as it's changed. */
export function Barns() {
  const { db } = useStore();
  const [adding, setAdding] = useState(false);
  const barns = barnsOf(db);
  return (
    <>
      <Section
        title="Barns"
        note="Choose how many stables each has, and they’re numbered for you."
        action={{ label: 'Add barn', icon: 'plus', onPress: () => setAdding(true) }}
      >
        <Card style={{ paddingVertical: 4 }}>
          {barns.map((b, i) => (
            <BarnRow key={b} barn={b} last={i === barns.length - 1} />
          ))}
          {!barns.length && (
            <Small style={{ paddingVertical: space.lg, textAlign: 'center' }}>No barns yet. Add your first one.</Small>
          )}
        </Card>
      </Section>
      {adding && <AddBarn onClose={() => setAdding(false)} />}
    </>
  );
}

function BarnRow({ barn, last }: { barn: string; last: boolean }) {
  const { db, mutate } = useStore();
  const [renaming, setRenaming] = useState(false);
  const stables = db.stables.filter((s) => s.block === barn);
  const horses = db.horses.filter((h) => horseBarn(db, h) === barn).length;
  const empty = stables.filter((s) => !db.horses.some((h) => h.stableId === s.id)).length;

  const setCount = (n: number) => {
    const full = stablesInTheWay(db, barn, n);
    if (full.length)
      return toast(`${full.join(' and ')} ${full.length === 1 ? 'has a horse' : 'have horses'} in. Move them first`, {
        icon: 'alert-circle',
      });
    mutate((d) => setStableCount(d, barn, n));
  };

  const remove = () =>
    confirm(
      stables.length || horses
        ? `Remove ${barn}? Its ${stables.length} stable${stables.length === 1 ? '' : 's'} go too${horses ? ', and its horses will need a new home' : ''}.`
        : `Remove ${barn}?`,
      () =>
        mutate((d) => {
          const ids = d.stables.filter((s) => s.block === barn).map((s) => s.id);
          d.stables = d.stables.filter((s) => s.block !== barn);
          for (const h of d.horses) {
            if (h.barn === barn || (h.stableId && ids.includes(h.stableId))) {
              h.barn = undefined;
              h.stableId = undefined;
            }
          }
          d.yard.barns = barnsOf(d).filter((x) => x !== barn);
        }),
      'Remove barn',
    );

  return (
    <Row gap={10} style={[{ paddingVertical: 12 }, !last && styles.listDivider]}>
      <View style={{ flex: 1 }}>
        <Strong>{barn}</Strong>
        <Small>
          {[
            `${stables.length} stable${stables.length === 1 ? '' : 's'}`,
            horses > 0 && `${horses} horse${horses === 1 ? '' : 's'}`,
            horses > 0 && empty > 0 && `${empty} empty`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Small>
      </View>
      <Stepper label={`stables in ${barn}`} value={stables.length} max={200} onChange={setCount} />
      <MoreMenu
        title={barn}
        label={`More for ${barn}`}
        items={[
          { icon: 'edit-2', label: 'Rename', onPress: () => setRenaming(true) },
          { icon: 'trash-2', label: 'Remove barn', danger: true, onPress: remove },
        ]}
      />
      {renaming && <RenameBarn barn={barn} onClose={() => setRenaming(false)} />}
    </Row>
  );
}

function RenameBarn({ barn, onClose }: { barn: string; onClose: () => void }) {
  const { db, mutate } = useStore();
  const [name, setName] = useState(barn);
  const taken = name.trim() !== barn && barnsOf(db).includes(name.trim());
  const save = () => {
    if (!name.trim() || taken) return;
    mutate((d) => renameBarn(d, barn, name));
    onClose();
  };
  return (
    <Sheet
      onClose={onClose}
      title={`Rename ${barn}`}
      note="Its stables are renamed to match."
      footer={<Button label="Save" onPress={save} disabled={!name.trim() || taken} />}
    >
      <Field
        label="Barn name"
        value={name}
        onChangeText={setName}
        onSubmitEditing={save}
        autoFocus
        selectTextOnFocus
        problem={taken ? 'You already have a barn called that.' : undefined}
      />
    </Sheet>
  );
}

function AddBarn({ onClose }: { onClose: () => void }) {
  const { db, mutate } = useStore();
  const [name, setName] = useState('');
  const [count, setCount] = useState(10);
  const taken = barnsOf(db).includes(name.trim());
  const add = () => {
    const barn = name.trim();
    if (!barn || taken) return;
    mutate((d) => {
      d.yard.barns = [...barnsOf(d), barn];
      setStableCount(d, barn, count);
    });
    onClose();
    toast(`${barn} added, with ${count} stable${count === 1 ? '' : 's'}`);
  };
  return (
    <Sheet
      onClose={onClose}
      title="Add a barn"
      footer={<Button label="Add barn" onPress={add} disabled={!name.trim() || taken} />}
    >
      <Field
        label="Barn name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Top Barn, The Mews"
        autoFocus
        problem={taken ? 'You already have a barn called that.' : undefined}
      />
      <FieldLabel>How many stables?</FieldLabel>
      <Row style={{ marginBottom: space.sm }}>
        <Stepper label="stables" value={count} max={200} onChange={setCount} />
      </Row>
    </Sheet>
  );
}
