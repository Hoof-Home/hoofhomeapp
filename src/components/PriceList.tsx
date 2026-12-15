import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Button, Card, Field, IconButton, Row, Section, Select, Small, Toggle, confirm } from '@/components/ui';
import { useStore } from '@/data/store';
import type { LiveryType } from '@/data/types';
import { LESSON_LENGTHS, lessonCost, priceGroups, uid } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

const NEW_CATEGORY = 'New category…';

/** A price you can type straight into. Saves as you type. */
export function PriceInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  // Follow changes made elsewhere (e.g. a lesson price worked out from the 30-minute one), but not while typing.
  useEffect(() => {
    if (!focused && Number(text) !== value) setText(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, focused]);
  return (
    <Row gap={4}>
      <Text style={{ fontFamily: fonts.sansMedium, fontSize: 15, color: colors.muted }}>£</Text>
      <TextInput
        value={text}
        keyboardType="decimal-pad"
        accessibilityLabel="Price"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChangeText={(v) => {
          const clean = v.replace(/[^\d.]/g, '');
          setText(clean);
          onChange(Number(clean) || 0);
        }}
        style={{
          width: 78,
          paddingVertical: 8,
          paddingHorizontal: 10,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: colors.stone,
          backgroundColor: colors.white,
          fontFamily: fonts.sansBold,
          fontSize: 15,
          color: colors.ink,
          textAlign: 'right',
        }}
      />
    </Row>
  );
}

export function PriceRow({
  title,
  sub,
  price,
  onPrice,
  last,
  right,
  onSub,
}: {
  title: string;
  sub?: string;
  price: number;
  onPrice: (n: number) => void;
  last?: boolean;
  right?: React.ReactNode;
  onSub?: () => void;
}) {
  return (
    <Row
      style={{
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 0.5,
        borderBottomColor: colors.stone,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>{title}</Text>
        {!!sub &&
          (onSub ? (
            <Pressable onPress={onSub} hitSlop={6}>
              <Small style={{ color: colors.forestSoft, textDecorationLine: 'underline' }}>{sub}</Small>
            </Pressable>
          ) : (
            <Small>{sub}</Small>
          ))}
      </View>
      <PriceInput value={price} onChange={onPrice} />
      {right}
    </Row>
  );
}

/** Monthly price for each livery type, with how many horses are on it. Saves as you type. */
export function LiveryPrices() {
  const { db, mutate } = useStore();
  return (
    <>
      <Section title="Livery (per month)">
        <Card style={{ paddingVertical: 0 }}>
          {(Object.keys(db.yard.liveryPrices) as LiveryType[]).map((k, i, all) => (
            <PriceRow
              key={k}
              title={`${k} Livery`}
              sub={(() => {
                const n = db.horses.filter((h) => h.livery === k).length;
                return `${n} ${n === 1 ? 'horse' : 'horses'} on ${k} livery`;
              })()}
              price={db.yard.liveryPrices[k]}
              onPrice={(n) =>
                mutate((d) => {
                  d.yard.liveryPrices[k] = n;
                })
              }
              last={i === all.length - 1}
            />
          ))}
        </Card>
      </Section>
    </>
  );
}

/** Lesson prices for each length (30, 45 and 60 minutes). */
export function LessonPrice() {
  const { db, mutate } = useStore();
  return (
    <Section title="Lessons">
      <Card style={{ paddingVertical: 0 }}>
        {LESSON_LENGTHS.map((m, i) => (
          <PriceRow
            key={m}
            title={`${m}-minute lesson`}
            sub={
              m !== 30 && db.yard.lessonPrices?.[m] === undefined
                ? 'Worked out from the 30-minute price until you set it'
                : undefined
            }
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

/** Price list items by category, and a form to add more. Requestable items appear for owners to ask for. */
export function ServicePrices() {
  const { db, mutate } = useStore();
  const groups = priceGroups(db.services);
  const categories = groups.map(([c]) => c);
  const [item, setItem] = useState({ name: '', price: '', unit: 'each', requestable: true });
  const [category, setCategory] = useState<string | undefined>(categories[0] ?? NEW_CATEGORY);
  const [newCategory, setNewCategory] = useState('');
  const chosenCategory = category === NEW_CATEGORY ? newCategory.trim() : category;

  const setService = (id: string, patch: Partial<(typeof db.services)[number]>) =>
    mutate((d) => {
      const s = d.services.find((x) => x.id === id);
      if (s) Object.assign(s, patch);
    });

  return (
    <>
      {groups.map(([cat, items]) => (
        <Section key={cat} title={cat}>
          <Card style={{ paddingVertical: 0 }}>
            {items.map((s, i) => (
              <PriceRow
                key={s.id}
                title={s.name}
                sub={`${s.unit} · ${s.requestable === false ? 'invoice only' : 'owners can request'}`}
                onSub={() => setService(s.id, { requestable: s.requestable === false })}
                price={s.price}
                onPrice={(n) => setService(s.id, { price: n })}
                last={i === items.length - 1}
                right={
                  <IconButton
                    name="trash-2"
                    color={colors.faint}
                    onPress={() =>
                      confirm(`Remove ${s.name} from your prices?`, () =>
                        mutate((d) => {
                          d.services = d.services.filter((x) => x.id !== s.id);
                        }),
                      )
                    }
                  />
                }
              />
            ))}
          </Card>
        </Section>
      ))}

      <Section title="Add an item">
        <Card>
          <Field
            label="Item"
            value={item.name}
            onChangeText={(v) => setItem({ ...item, name: v })}
            placeholder="e.g. Blanket Clip, Mane pull, Hay bale"
          />
          <Row>
            <View style={{ flex: 1 }}>
              <Field
                label="Price (£)"
                keyboardType="decimal-pad"
                value={item.price}
                onChangeText={(v) => setItem({ ...item, price: v.replace(/[^\d.]/g, '') })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Per"
                value={item.unit}
                onChangeText={(v) => setItem({ ...item, unit: v })}
                placeholder="each / per day"
              />
            </View>
          </Row>
          <Select label="Category" options={[...categories, NEW_CATEGORY]} value={category} onChange={setCategory} />
          {category === NEW_CATEGORY && (
            <Field label="New category" value={newCategory} onChangeText={setNewCategory} placeholder="e.g. Schooling" />
          )}
          <Toggle
            label="Owners can request this"
            hint="Off for things you only charge for, like bedding."
            value={item.requestable}
            onChange={(v) => setItem({ ...item, requestable: v })}
          />
          <Button
            icon="plus"
            label="Add to price list"
            disabled={!item.name.trim() || !item.price || !chosenCategory}
            onPress={() => {
              mutate((d) => {
                d.services.push({
                  id: uid('sv'),
                  name: item.name.trim(),
                  price: Number(item.price),
                  unit: item.unit.trim() || 'each',
                  category: chosenCategory,
                  requestable: item.requestable,
                });
              });
              if (category === NEW_CATEGORY) setCategory(chosenCategory);
              setItem({ name: '', price: '', unit: 'each', requestable: true });
              setNewCategory('');
            }}
          />
        </Card>
      </Section>
    </>
  );
}
