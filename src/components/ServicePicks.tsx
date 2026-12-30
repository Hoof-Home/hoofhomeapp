import React from 'react';
import { Pressable, Text, View } from 'react-native';

import type { Service } from '@/data/types';
import { money, priceGroups, takesQuantity } from '@/data/util';
import { colors, space, tabular } from '@/theme';

import { type Press, eased } from './press';
import { Card, IconButton, Row, Section, Small, Strong, Tick, styles } from './ui';

/** What's been ticked on the price list: each service's id, and how many. */
export type Picks = Record<string, number>;

/** What the ticked services come to, for one horse. */
export const picksTotal = (services: Service[], picks: Picks) => services.reduce((n, s) => n + s.price * (picks[s.id] ?? 0), 0);

/** How many to keep with a request: nothing for just the one. */
export const howMany = (n: number) => (n > 1 ? n : undefined);

/** The price list as tick boxes, under its categories, with how many of the things that come by the bag or bale. */
export function ServicePicks({
  services,
  picks,
  setPicks,
  single,
  countAll,
  hidePrices,
}: {
  services: Service[];
  picks: Picks;
  setPicks: React.Dispatch<React.SetStateAction<Picks>>;
  /** Only one can be ticked. */
  single?: boolean;
  /** Everything can be more than one, e.g. a week of rug changes. */
  countAll?: boolean;
  hidePrices?: boolean;
}) {
  const toggle = (id: string) =>
    setPicks((p) => {
      if (id in p) {
        const { [id]: _, ...rest } = p;
        return rest;
      }
      return single ? { [id]: 1 } : { ...p, [id]: 1 };
    });
  const setQty = (id: string, n: number) => setPicks((p) => ({ ...p, [id]: Math.min(99, Math.max(1, n)) }));

  return priceGroups(services).map(([category, items]) => (
    <Section key={category} title={category}>
      <Card style={{ paddingVertical: 4 }}>
        {items.map((s, i) => {
          const on = s.id in picks;
          const counted = on && (countAll || takesQuantity(s));
          return (
            <View key={s.id} style={i ? { borderTopWidth: 1, borderTopColor: colors.oat } : undefined}>
              <Pressable
                onPress={() => toggle(s.id)}
                accessibilityRole={single ? 'radio' : 'checkbox'}
                aria-checked={on}
                accessibilityLabel={hidePrices ? s.name : `${s.name}, ${money(s.price)} ${s.unit}`}
                style={({ pressed, hovered }: Press) => [
                  styles.listItem,
                  eased,
                  hovered && { backgroundColor: 'rgba(122, 74, 52, 0.05)' },
                  pressed && { backgroundColor: 'rgba(122, 74, 52, 0.09)' },
                ]}
              >
                <Tick on={on} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.listTitle}>{s.name}</Text>
                  {s.unit !== 'each' && <Small>{s.unit}</Small>}
                </View>
                {!hidePrices && <Strong style={tabular}>{money(s.price)}</Strong>}
              </Pressable>
              {counted && (
                <Row style={{ paddingBottom: space.sm, paddingLeft: 36 }} gap={2}>
                  <Small style={{ flex: 1 }}>How many?</Small>
                  <IconButton
                    name="minus-circle"
                    label={`One less: ${s.name}`}
                    disabled={picks[s.id] <= 1}
                    onPress={() => setQty(s.id, picks[s.id] - 1)}
                  />
                  <Strong style={[tabular, { minWidth: 28, textAlign: 'center', fontSize: 17 }]}>{picks[s.id]}</Strong>
                  <IconButton name="plus-circle" label={`One more: ${s.name}`} onPress={() => setQty(s.id, picks[s.id] + 1)} />
                </Row>
              )}
            </View>
          );
        })}
      </Card>
    </Section>
  ));
}
