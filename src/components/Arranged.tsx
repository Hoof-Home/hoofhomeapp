import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { useMe, useStore } from '@/data/store';
import type { LayoutScreen } from '@/data/types';
import { colors, space } from '@/theme';

import { Sheet } from './Sheet';
import { Button, IconButton, LinkText, Row, styles } from './ui';
import { Narrow, useWide } from './useWide';

export type ArrangedSection = {
  key: string;
  title: string;
  node: React.ReactNode;
  /** Where it goes on a wide screen: across the top, or in the narrower column on the right. */
  place?: 'top' | 'side';
};

/** Puts sections in the person's saved order. Keys they haven't placed yet keep their usual spot at the end. */
export function inOrder<T extends { key: string }>(items: T[], saved?: string[]): T[] {
  if (!saved?.length) return items;
  const rank = (k: string) => {
    const i = saved.indexOf(k);
    return i === -1 ? saved.length + items.findIndex((x) => x.key === k) : i;
  };
  return [...items].sort((a, b) => rank(a.key) - rank(b.key));
}

/**
 * Sections someone can put in their own order: "Arrange sections" shows the list with up and down
 * arrows. The order is saved for that person, so each user sees the screen their way.
 */
export function Arranged({
  screen,
  sections,
  canArrange = true,
}: {
  screen: LayoutScreen;
  sections: ArrangedSection[];
  canArrange?: boolean;
}) {
  const { mutate } = useStore();
  const me = useMe();
  const wide = useWide();
  const [arranging, setArranging] = useState(false);
  const all = inOrder(sections, me.layout?.[screen]);
  const shown = all.filter((s) => s.node !== null && s.node !== false && s.node !== undefined);

  const save = (keys: string[] | undefined) =>
    mutate((d) => {
      const u = d.users.find((x) => x.id === me.id);
      if (!u) return;
      u.layout = { ...u.layout, [screen]: keys };
    });
  const move = (key: string, by: -1 | 1) => {
    const keys = shown.map((s) => s.key);
    const i = keys.indexOf(key);
    const j = i + by;
    if (j < 0 || j >= keys.length) return;
    [keys[i], keys[j]] = [keys[j], keys[i]];
    // Keep sections hidden right now (e.g. no documents yet) after the ones on show.
    save([...keys, ...all.map((s) => s.key).filter((k) => !keys.includes(k))]);
  };
  const draw = (list: ArrangedSection[]) => list.map((s) => <React.Fragment key={s.key}>{s.node}</React.Fragment>);
  const side = shown.filter((s) => s.place === 'side');

  return (
    <>
      {wide && side.length > 0 ? (
        <>
          {draw(shown.filter((s) => s.place === 'top'))}
          <Row gap={36} style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>{draw(shown.filter((s) => !s.place))}</View>
            <View style={{ width: 360 }}>
              <Narrow.Provider value>{draw(side)}</Narrow.Provider>
            </View>
          </Row>
        </>
      ) : (
        draw(shown)
      )}
      {canArrange && (
        <>
          <LinkText
            icon="list"
            label="Arrange sections"
            onPress={() => setArranging(true)}
            style={{ alignSelf: 'center', minHeight: 44 }}
          />
          <Sheet
            visible={arranging}
            onClose={() => setArranging(false)}
            title="Arrange sections"
            note="Put what you use most at the top. It only changes your view."
            footer={
              <Row gap={10}>
                <Button
                  variant="secondary"
                  label="Usual order"
                  onPress={() => save(undefined)}
                  style={{ flex: 1, paddingHorizontal: 12 }}
                />
                <Button label="Done" onPress={() => setArranging(false)} style={{ flex: 1, paddingHorizontal: 12 }} />
              </Row>
            }
          >
            {shown.map((s, i) => (
              <Row
                key={s.key}
                gap={2}
                style={{ minHeight: 52, borderTopWidth: i ? 1 : 0, borderTopColor: colors.oat, justifyContent: 'space-between' }}
              >
                <Text style={[styles.listTitle, { flex: 1, paddingRight: space.sm }]}>{s.title}</Text>
                <IconButton name="arrow-up" label={`Move ${s.title} up`} disabled={i === 0} onPress={() => move(s.key, -1)} />
                <IconButton
                  name="arrow-down"
                  label={`Move ${s.title} down`}
                  disabled={i === shown.length - 1}
                  onPress={() => move(s.key, 1)}
                />
              </Row>
            ))}
          </Sheet>
        </>
      )}
    </>
  );
}
