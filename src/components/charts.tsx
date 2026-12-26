import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { colors, fonts, space, tabular } from '@/theme';

import { type Press, eased } from './press';
import { Icon, ListItem, Row, Small } from './ui';

// One colour, the yard's own, in two strengths: solid for what's there, pale for what's still to come. It's read as
// the page draws, because the yard can change it.
const PALE = 0.38;

/** A bar from the left: the solid part, then the pale part. `track` shows the empty rest of it, for a share of a whole. */
export function Bar({ value, rest = 0, of, track }: { value: number; rest?: number; of: number; track?: boolean }) {
  const share = (n: number) => (of > 0 ? Math.max(0, Math.min(1, n / of)) : 0);
  const part = (n: number, pale: boolean, first: boolean) =>
    n > 0 && (
      <View
        style={{
          width: `${share(n) * 100}%`,
          minWidth: 4,
          height: 8,
          backgroundColor: colors.forest,
          opacity: pale ? PALE : 1,
          // Square where it starts, round where it ends. With a track the whole thing is rounded.
          borderTopRightRadius: 4,
          borderBottomRightRadius: 4,
          borderTopLeftRadius: track && first ? 4 : 0,
          borderBottomLeftRadius: track && first ? 4 : 0,
          marginLeft: first ? 0 : 2,
          flexShrink: 1,
        }}
      />
    );
  return (
    <View
      aria-hidden
      style={{ flexDirection: 'row', height: 8, borderRadius: track ? 4 : 0, backgroundColor: track ? colors.oat : undefined }}
    >
      {part(value, false, true)}
      {part(rest, true, value <= 0)}
    </View>
  );
}

/** What the solid and pale parts of the bars mean. */
export function BarKey({ solid, pale }: { solid: string; pale: string }) {
  return (
    <Row gap={space.lg} style={{ paddingTop: 12, paddingBottom: 2 }}>
      {[solid, pale].map((label, i) => (
        <Row key={label} gap={6}>
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: colors.forest, opacity: i ? PALE : 1 }} />
          <Small>{label}</Small>
        </Row>
      ))}
    </Row>
  );
}

/**
 * One row of a bar chart: its name, its figure and its bar. The figure is always written out, so nothing depends on
 * reading a bar's length. Tapping it opens what's behind it, when there's something to show.
 */
export function BarRow({
  label,
  figure,
  value,
  rest,
  of,
  track,
  note,
  alert,
  last,
  open,
  onPress,
  children,
}: {
  label: string;
  figure: string;
  value: number;
  rest?: number;
  of: number;
  track?: boolean;
  note?: string;
  /** Something to put right, such as horses with no bedding set. */
  alert?: boolean;
  last?: boolean;
  open?: boolean;
  onPress?: () => void;
  children?: React.ReactNode;
}) {
  const inner = (
    <>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ flex: 1, fontFamily: fonts.sansMedium, fontSize: 15, color: alert ? colors.rose : colors.ink }}>
          {label}
        </Text>
        <Text style={[{ fontFamily: fonts.sansBold, fontSize: 15, color: alert ? colors.rose : colors.ink }, tabular]}>
          {figure}
        </Text>
        {onPress && <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.faint} />}
      </Row>
      <View style={{ marginTop: 8 }}>
        <Bar value={value} rest={rest} of={of} track={track} />
      </View>
      {!!note && <Small style={{ marginTop: 6 }}>{note}</Small>}
    </>
  );
  return (
    <View style={{ borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.oat }}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={[label, figure, note].filter(Boolean).join(', ')}
          aria-expanded={!!open}
          style={({ pressed, hovered }: Press) => [{ paddingVertical: 12 }, eased, (pressed || hovered) && { opacity: 0.7 }]}
        >
          {inner}
        </Pressable>
      ) : (
        <View style={{ paddingVertical: 12 }}>{inner}</View>
      )}
      {open && children}
    </View>
  );
}

/** What's behind a bar, listed under it. */
export function Behind({ items }: { items: { key: string; title: string; subtitle?: string; onPress: () => void }[] }) {
  return (
    <View style={{ borderLeftWidth: 2, borderLeftColor: colors.stone, paddingLeft: space.md, marginBottom: space.md }}>
      {items.map((x, i) => (
        <ListItem key={x.key} title={x.title} subtitle={x.subtitle} last={i === items.length - 1} onPress={x.onPress} />
      ))}
    </View>
  );
}
