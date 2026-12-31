import React, { useEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { billableRequest, ownPrice } from '@/data/billing';
import { useStore } from '@/data/store';
import type { LiveryType, Service } from '@/data/types';
import { LESSON_LENGTHS, lessonCost, plural, priceGroups, uid } from '@/data/util';
import { colors, fonts, radius, space, tabular } from '@/theme';

import { MoreMenu } from './MoreMenu';
import { noOutline } from './press';
import { Sheet } from './Sheet';
import { toast } from './Toast';
import { Button, Card, Columns, Field, Row, Section, Select, Small, Toggle, confirm, styles } from './ui';

const NEW_CATEGORY = 'New category…';

/** 520 as "520", 52.5 as "52.50". */
const inPounds = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** A price you can type straight into. It saves when you pause or leave the box. Left empty, it goes back to what it was. */
export function PriceInput({
  value,
  onChange,
  label = 'Price',
}: {
  value: number;
  onChange: (n: number) => void;
  label?: string;
}) {
  const [typed, setTyped] = useState<string | undefined>(); // while they're in the box
  const [focused, setFocused] = useState(false);
  const save = () => {
    const price = Number(typed);
    if (typed && Number.isFinite(price) && price !== value) onChange(price);
  };
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });
  useEffect(() => {
    if (typed === undefined) return;
    const pause = setTimeout(() => latest.current(), 600);
    return () => clearTimeout(pause);
  }, [typed]);
  // The page can be left without the box losing focus first (Back on a phone, say).
  useEffect(() => () => latest.current(), []);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        width: 98,
        height: 44,
        paddingHorizontal: 11,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: focused ? colors.forest : colors.stone,
        backgroundColor: colors.white,
      }}
    >
      <Text style={{ fontFamily: fonts.sansMedium, fontSize: 16, color: colors.muted }}>£</Text>
      <TextInput
        value={typed ?? inPounds(value)}
        keyboardType="decimal-pad"
        accessibilityLabel={label}
        selectTextOnFocus
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          save();
          setTyped(undefined);
        }}
        onChangeText={(v) => setTyped(v.replace(/[^\d.]/g, ''))}
        style={[
          { flex: 1, minWidth: 0, padding: 0, fontFamily: fonts.sansBold, fontSize: 16, color: colors.ink, textAlign: 'right' },
          tabular,
          noOutline,
        ]}
      />
    </View>
  );
}

export function PriceRow({
  title,
  sub,
  price,
  onPrice,
  last,
  right,
}: {
  title: string;
  sub?: string;
  price: number;
  onPrice: (n: number) => void;
  last?: boolean;
  right?: React.ReactNode;
}) {
  return (
    <Row gap={10} style={[{ paddingVertical: 10, minHeight: 64 }, !last && styles.listDivider]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.listTitle}>{title}</Text>
        {!!sub && <Small>{sub}</Small>}
      </View>
      <PriceInput label={`Price of ${title}`} value={price} onChange={onPrice} />
      {right}
    </Row>
  );
}

/** Monthly price for each livery type, with how many horses are on it. */
export function LiveryPrices() {
  const { db, mutate } = useStore();
  const kinds = Object.keys(db.yard.liveryPrices) as LiveryType[];
  return (
    <Section title="Livery, per month">
      <Card list>
        {kinds.map((k, i) => {
          const on = db.horses.filter((h) => h.livery === k);
          const n = on.length;
          const own = on.filter((h) => ownPrice(db, h) !== undefined).length;
          return (
            <PriceRow
              key={k}
              title={`${k} livery`}
              sub={n ? `${plural(n, 'horse')}${own ? `, ${own} at a different price` : ''}` : undefined}
              price={db.yard.liveryPrices[k]}
              onPrice={(p) =>
                mutate((d) => {
                  d.yard.liveryPrices[k] = p;
                })
              }
              last={i === kinds.length - 1}
            />
          );
        })}
      </Card>
    </Section>
  );
}

/** Lesson prices for each length (30, 45 and 60 minutes). */
export function LessonPrice() {
  const { db, mutate } = useStore();
  return (
    <Section title="Lessons">
      <Card list>
        {LESSON_LENGTHS.map((m, i) => (
          <PriceRow
            key={m}
            title={`${m} minutes`}
            sub={m !== 30 && db.yard.lessonPrices?.[m] === undefined ? 'From the 30-minute price' : undefined}
            price={lessonCost(db.yard, m)}
            onPrice={(n) =>
              mutate((d) => {
                if (m === 30) d.yard.lessonPrice = n;
                else d.yard.lessonPrices = { ...d.yard.lessonPrices, [m]: n };
              })
            }
            last={i === LESSON_LENGTHS.length - 1}
          />
        ))}
      </Card>
    </Section>
  );
}

/** The price list by category, with a button to add more. Owners can ask for anything that isn't marked "invoice only". */
export function ServicePrices() {
  const { db, mutate } = useStore();
  const [adding, setAdding] = useState<string | undefined>();
  const groups = priceGroups(db.services);

  const setService = (id: string, patch: Partial<Service>) =>
    mutate((d) => {
      const s = d.services.find((x) => x.id === id);
      if (s) Object.assign(s, patch);
    });
  const remove = (s: Service) => {
    const at = db.services.findIndex((x) => x.id === s.id);
    // Without a price there's nothing to put on an invoice, so say if any are still to be charged.
    const owed = db.serviceRequests.filter((r) => r.serviceId === s.id && !r.invoiced && billableRequest(r)).length;
    confirm(
      `Remove ${s.name} from your prices?${owed ? ` ${plural(owed, 'request')} for it ${owed === 1 ? 'isn’t' : 'aren’t'} on an invoice yet, so invoice ${owed === 1 ? 'that' : 'those'} first.` : ''}`,
      () => {
        mutate((d) => {
          d.services = d.services.filter((x) => x.id !== s.id);
        });
        toast(`${s.name} removed`, {
          undo: () =>
            mutate((d) => {
              d.services.splice(at, 0, s);
            }),
        });
      },
      'Remove',
    );
  };

  return (
    <>
      {groups.map(([cat, items]) => (
        <Section key={cat} title={cat} action={{ label: 'Add', icon: 'plus', onPress: () => setAdding(cat) }}>
          <Card list>
            {items.map((s, i) => {
              const hidden = s.requestable === false;
              return (
                <PriceRow
                  key={s.id}
                  title={s.name}
                  sub={[s.unit !== 'each' && s.unit, hidden && 'Invoice only'].filter(Boolean).join(' · ') || undefined}
                  price={s.price}
                  onPrice={(n) => setService(s.id, { price: n })}
                  last={i === items.length - 1}
                  right={
                    <MoreMenu
                      title={s.name}
                      label={`More for ${s.name}`}
                      items={[
                        hidden
                          ? {
                              icon: 'eye',
                              label: 'Let owners ask for it',
                              hint: 'It’s invoice only at the moment',
                              onPress: () => setService(s.id, { requestable: true }),
                            }
                          : {
                              icon: 'eye-off',
                              label: 'Make it invoice only',
                              hint: 'Owners can ask for it at the moment',
                              onPress: () => setService(s.id, { requestable: false }),
                            },
                        { icon: 'trash-2', label: 'Remove', danger: true, onPress: () => remove(s) },
                      ]}
                    />
                  }
                />
              );
            })}
          </Card>
        </Section>
      ))}
      <Button
        variant="secondary"
        icon="plus"
        label="Add something else"
        onPress={() => setAdding(NEW_CATEGORY)}
        style={{ marginBottom: space.lg }}
      />
      {adding !== undefined && <AddItem category={adding} onClose={() => setAdding(undefined)} />}
    </>
  );
}

function AddItem({ category: first, onClose }: { category: string; onClose: () => void }) {
  const { db, mutate } = useStore();
  const categories = priceGroups(db.services).map(([c]) => c);
  const [item, setItem] = useState({ name: '', price: '', unit: '', requestable: true });
  const [category, setCategory] = useState(first);
  const [newCategory, setNewCategory] = useState('');
  const chosen = category === NEW_CATEGORY ? newCategory.trim() : category;
  const ready = !!item.name.trim() && !!Number(item.price) && !!chosen;
  const add = () => {
    if (!ready) return;
    mutate((d) => {
      d.services.push({
        id: uid('sv'),
        name: item.name.trim(),
        price: Number(item.price),
        unit: item.unit.trim() || 'each',
        category: chosen,
        requestable: item.requestable,
      });
    });
    onClose();
    toast(`${item.name.trim()} added to your prices`);
  };
  return (
    <Sheet onClose={onClose} title="Add to your prices" footer={<Button label="Add it" onPress={add} disabled={!ready} />}>
      <Field
        label="What is it?"
        value={item.name}
        onChangeText={(v) => setItem({ ...item, name: v })}
        placeholder="e.g. Mane pull, Bale of hay"
        autoFocus
      />
      <Columns min={120}>
        <Field
          label="Price"
          prefix="£"
          keyboardType="decimal-pad"
          value={item.price}
          onChangeText={(v) => setItem({ ...item, price: v.replace(/[^\d.]/g, '') })}
        />
        <Field
          label="Per"
          optional
          value={item.unit}
          onChangeText={(v) => setItem({ ...item, unit: v })}
          placeholder="e.g. per day"
        />
      </Columns>
      <Select label="Category" options={[...categories, NEW_CATEGORY]} value={category} onChange={setCategory} />
      {category === NEW_CATEGORY && (
        <Field label="New category" value={newCategory} onChangeText={setNewCategory} placeholder="e.g. Schooling" />
      )}
      <View style={{ height: space.xs }} />
      <Toggle
        label="Owners can ask for this"
        hint="Turn it off for things you only charge for."
        value={item.requestable}
        onChange={(v) => setItem({ ...item, requestable: v })}
      />
    </Sheet>
  );
}
