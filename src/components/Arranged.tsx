import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { useMe, useStore } from '@/data/store';
import type { LayoutScreen } from '@/data/types';
import { colors, fonts, space } from '@/theme';

import { type Press, eased } from './press';
import { Sheet } from './Sheet';
import { Button, IconButton, LinkText, Row, Screen, type Scroller, styles } from './ui';
import { Narrow, useWide } from './useWide';

export type ArrangedSection = {
  key: string;
  title: string;
  /** For the bar of sections on a long page, where a long title won't fit. */
  short?: string;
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

const isOn = (s: ArrangedSection) => s.node !== null && s.node !== false && s.node !== undefined;

/**
 * Sections someone can put in their own order: "Arrange sections" shows the list with up and down
 * arrows. The order is saved for that person, so each user sees the screen their way.
 */
export function Arranged({
  screen,
  sections,
  canArrange = true,
  onPlace,
}: {
  screen: LayoutScreen;
  sections: ArrangedSection[];
  canArrange?: boolean;
  /** Told how far down each section starts. */
  onPlace?: (key: string, y: number) => void;
}) {
  const { mutate } = useStore();
  const me = useMe();
  const wide = useWide();
  const [arranging, setArranging] = useState(false);
  const all = inOrder(sections, me.layout?.[screen]);
  const shown = all.filter(isOn);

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
  const draw = (list: ArrangedSection[]) =>
    list.map((s) =>
      onPlace ? (
        <View key={s.key} onLayout={(e) => onPlace(s.key, e.nativeEvent.layout.y)}>
          {s.node}
        </View>
      ) : (
        <React.Fragment key={s.key}>{s.node}</React.Fragment>
      ),
    );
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
                style={{ minHeight: 52, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line, justifyContent: 'space-between' }}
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

/**
 * A long page made of sections. On a phone a bar of their names sticks to the top as it scrolls: it shows where you are,
 * and a tap goes straight to a section. There's room for two columns on a wide screen, so there it isn't needed.
 */
export function SectionsScreen({
  hall,
  head,
  screen,
  sections,
  canArrange,
  onScroll: scrolled,
}: {
  /** The top of the page on the dark green, from edge to edge. */
  hall?: React.ReactNode;
  /** What comes before the sections. */
  head: React.ReactNode;
  screen: LayoutScreen;
  sections: ArrangedSection[];
  canArrange?: boolean;
  /** Told how far down the page is. */
  onScroll?: (y: number) => void;
}) {
  const me = useMe();
  const wide = useWide();
  const scroller = useRef<Scroller>(null);
  const chips = useRef<Scroller>(null);
  const places = useRef<Record<string, number>>({});
  const chipPlaces = useRef<Record<string, number>>({});
  const top = useRef(0); // where the sections start
  // Set while it scrolls to a section that was tapped, to leave the bar alone until it gets there.
  const going = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [at, setAt] = useState<string | undefined>();
  const body = <Arranged screen={screen} sections={sections} canArrange={canArrange} />;
  if (wide)
    return (
      <Screen roomy hall={hall} onScroll={scrolled}>
        {head}
        {body}
      </Screen>
    );

  const shown = inOrder(sections, me.layout?.[screen]).filter(isOn);
  const current = shown.some((s) => s.key === at) ? at : shown[0]?.key;
  const mark = (key: string) => {
    setAt(key);
    chips.current?.scrollTo({ x: Math.max(0, (chipPlaces.current[key] ?? 0) - 40), animated: true });
  };
  const goTo = (key: string) => {
    clearTimeout(going.current);
    going.current = setTimeout(() => (going.current = undefined), 700);
    mark(key);
    scroller.current?.scrollTo({ y: top.current + (places.current[key] ?? 0) - BAR - 8, animated: true });
  };
  const onScroll = (y: number) => {
    scrolled?.(y);
    if (going.current) return;
    const line = y - top.current + BAR + 40;
    let now = shown[0]?.key;
    for (const s of shown) if ((places.current[s.key] ?? Infinity) <= line) now = s.key;
    if (now && now !== current) mark(now);
  };

  return (
    <Screen
      hall={hall}
      head={head}
      scroller={scroller}
      onScroll={onScroll}
      onLayout={(y) => {
        top.current = y;
      }}
      bar={
        <ScrollView
          ref={chips}
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="tablist"
          accessibilityLabel="Go to a section"
          style={{ height: BAR, borderBottomWidth: 1, borderBottomColor: colors.line }}
          contentContainerStyle={{ paddingHorizontal: space.lg - 10 }}
        >
          {shown.map((s) => {
            const on = s.key === current;
            return (
              <Pressable
                key={s.key}
                onPress={() => goTo(s.key)}
                onLayout={(e) => {
                  chipPlaces.current[s.key] = e.nativeEvent.layout.x;
                }}
                accessibilityRole="tab"
                aria-selected={on}
                style={({ pressed }: Press) => [
                  {
                    justifyContent: 'center',
                    paddingHorizontal: 10,
                    borderBottomWidth: 2,
                    borderBottomColor: on ? colors.brass : 'transparent',
                  },
                  eased,
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Text
                  style={{
                    fontFamily: on ? fonts.sansBold : fonts.sansMedium,
                    fontSize: 13.5,
                    color: on ? colors.forest : colors.muted,
                  }}
                >
                  {s.short ?? s.title}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      }
    >
      <View style={{ height: space.lg }} />
      <Arranged
        screen={screen}
        sections={sections}
        canArrange={canArrange}
        onPlace={(key, y) => {
          places.current[key] = y;
        }}
      />
    </Screen>
  );
}

const BAR = 48;
