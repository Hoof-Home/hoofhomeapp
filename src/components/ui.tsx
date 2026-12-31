import React from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { addDays, formatDate, MONTHS_LONG, parseDate, relativeDay, toISODate, today } from '@/data/util';
import { coatColour, colors, fonts, lining, radius, shadow, space, tabular } from '@/theme';
import { StoredImage } from '@/components/StoredImage';

import { Icon, type IconName } from './Icon';
import { HORSE } from './icons';
import { useKeepClear } from './keepClear';
import { type Press, eased, noOutline, pressedStyle } from './press';
import { Sheet } from './Sheet';
import { useRoomy, useWide } from './useWide';

export { Icon, type IconName } from './Icon';

/** What scrolls a page, for moving it from outside. */
export type Scroller = React.ComponentRef<typeof ScrollView>;

/* ---------- Layout ---------- */

/** The width pages settle at: a comfortable reading column, or roomier for pages that use more than one column. */
export function useColumn(roomy = false): ViewStyle {
  const wide = useWide();
  return { width: '100%', maxWidth: wide && roomy ? 1080 : 760, alignSelf: wide ? 'flex-start' : 'center' };
}

export function Screen({
  children,
  scroll = true,
  padded = true,
  edges = [],
  roomy,
  footer,
  head,
  bar,
  hall,
  scroller,
  onScroll,
  onLayout,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: ('top' | 'bottom')[];
  /** Uses more of a wide screen, for pages laid out in columns. */
  roomy?: boolean;
  /** Stays in view at the bottom while the page scrolls: the Save button on a long form. */
  footer?: React.ReactNode;
  /** With `bar`: what's above it, which scrolls away. */
  head?: React.ReactNode;
  /** Sticks to the top once the page has scrolled past `head`: the sections of a long page. */
  bar?: React.ReactNode;
  /** The dark green top of the home pages (Hall.tsx), which runs from edge to edge and scrolls away with the page. */
  hall?: React.ReactNode;
  scroller?: React.Ref<Scroller>;
  onScroll?: (y: number) => void;
  /** Where the main part of the page starts, down from the top of what scrolls. */
  onLayout?: (y: number) => void;
}) {
  const wide = useWide();
  const column = useColumn(roomy);
  const side = wide ? 40 : space.lg;
  const inner: ViewStyle | undefined = padded
    ? {
        paddingHorizontal: side,
        paddingTop: hall ? 0 : edges.includes('top') ? (wide ? 36 : space.md) : space.sm,
        paddingBottom: space.lg,
      }
    : undefined;
  return (
    // Behind the clock and battery it stays dark green, so they can be read once the hall has scrolled away.
    <SafeAreaView style={[styles.screen, !!hall && { backgroundColor: colors.forest }]} edges={edges}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView
            ref={scroller}
            style={{ backgroundColor: colors.linen }}
            contentContainerStyle={[inner, styles.scrollEnd]}
            keyboardShouldPersistTaps="handled"
            stickyHeaderIndices={bar ? [hall ? 2 : 1] : undefined}
            onScroll={onScroll && ((e) => onScroll(e.nativeEvent.contentOffset.y))}
            scrollEventThrottle={onScroll ? 32 : undefined}
          >
            {!!hall && (
              <View style={{ marginHorizontal: -side, marginBottom: bar ? 0 : wide ? space.xxl : space.xl }}>
                {/* Pulling the page down on an iPhone shows more of the green above it, not cream. */}
                <View
                  style={{ position: 'absolute', top: -800, height: 801, left: 0, right: 0, backgroundColor: colors.forest }}
                />
                {hall}
              </View>
            )}
            {(!!head || !!bar) && <View style={column}>{head}</View>}
            {!!bar && <View style={{ marginHorizontal: -side, backgroundColor: colors.linen }}>{bar}</View>}
            <View style={column} onLayout={onLayout && ((e) => onLayout(e.nativeEvent.layout.y))}>
              {children}
            </View>
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, inner]}>
            <View style={[column, { flex: 1 }]}>{children}</View>
          </View>
        )}
        {footer && (
          <Fixed style={[styles.footer, { paddingHorizontal: side }]}>
            <View style={column}>{footer}</View>
          </Fixed>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** The bottom of a page that stays put. Short messages keep clear of it. */
export function Fixed({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const onLayout = useKeepClear();
  return (
    <View onLayout={onLayout} style={style}>
      {children}
    </View>
  );
}

export function Row({
  children,
  style,
  gap = space.sm,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  gap?: number;
}) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Spacer({ h = space.lg }: { h?: number }) {
  return <View style={{ height: h }} />;
}

/** Things that sit side by side where there's room, and one under the other on a phone. */
export function Columns({ children, min = 300, gap = space.md }: { children: React.ReactNode; min?: number; gap?: number }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -gap / 2 }}>
      {React.Children.map(children, (c) =>
        c ? <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: min, paddingHorizontal: gap / 2 }}>{c}</View> : null,
      )}
    </View>
  );
}

/* ---------- Type ---------- */

export function Title({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text accessibilityRole="header" style={[styles.title, style]}>
      {children}
    </Text>
  );
}

export function Heading({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.heading, style]}>{children}</Text>;
}

export function Eyebrow({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.eyebrow, style]}>{children}</Text>;
}

export function Body({
  children,
  muted,
  style,
  numberOfLines,
}: {
  children: React.ReactNode;
  muted?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  return (
    <Text numberOfLines={numberOfLines} style={[styles.body, muted && { color: colors.muted }, style]}>
      {children}
    </Text>
  );
}

export function Small({
  children,
  style,
  numberOfLines,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  return (
    <Text numberOfLines={numberOfLines} style={[styles.small, style]}>
      {children}
    </Text>
  );
}

/** The name of a thing in a card: a horse's request, an invoice, a person. */
export function Strong({
  children,
  style,
  numberOfLines,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  return (
    <Text numberOfLines={numberOfLines} style={[styles.strong, style]}>
      {children}
    </Text>
  );
}

/** An amount of money (or any figure) in the brand's headline type, with even numerals. */
export function Figure({
  children,
  size = 22,
  color = colors.forest,
}: {
  children: React.ReactNode;
  size?: number;
  color?: string;
}) {
  return <Text style={[{ fontFamily: fonts.serif, fontSize: size, lineHeight: size * 1.25, color }, tabular]}>{children}</Text>;
}

/* ---------- Surfaces ---------- */

export type Tone = 'paper' | 'moss' | 'saddle' | 'rose' | 'forest';

/** A fine line just inside the edge of something dark green, like the border on a member's card. */
const inlaid = (gap: number, strength = 0.42) =>
  `inset 0 0 0 ${gap}px ${colors.forest}, inset 0 0 0 ${gap + 1}px rgba(216, 193, 153, ${strength})`;

/**
 * A panel: for something that wants an answer, a form, or a figure that matters. A list of things goes straight on the
 * page between fine lines instead (`list`), like the pages of a ledger.
 */
export function Card({
  children,
  onPress,
  style,
  tone = 'paper',
  label,
  list,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  tone?: Tone;
  /** Rows between fine lines, with no panel round them. */
  list?: boolean;
  /** What a screen reader says, when the card can be tapped and its words don't say enough. */
  label?: string;
}) {
  const toneStyle: ViewStyle | null = {
    paper: null,
    moss: { backgroundColor: colors.moss, borderColor: 'transparent' },
    saddle: { backgroundColor: colors.saddleSoft, borderColor: 'transparent' },
    rose: { backgroundColor: colors.roseSoft, borderColor: 'transparent' },
    forest: { backgroundColor: colors.forest, borderColor: colors.forest, boxShadow: inlaid(5) },
  }[tone];
  if (list) return <View style={[styles.list, style]}>{children}</View>;
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        // A link, not a button: some cards hold buttons of their own, and a button can't sit inside another on the web.
        accessibilityRole="link"
        accessibilityLabel={label}
        style={({ pressed, hovered }: Press) => [
          styles.card,
          eased,
          toneStyle,
          hovered && tone === 'paper' && { boxShadow: shadow.hover, borderColor: colors.brass },
          hovered && tone !== 'paper' && { opacity: 0.93 },
          style,
          pressed && pressedStyle,
        ]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, toneStyle, style]}>{children}</View>;
}

/** The small link beside a section's title, or at the end of a card: words with a fine brass line under them. */
export function LinkText({
  label,
  onPress,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      hitSlop={12}
      style={({ pressed, hovered }: Press) => [
        { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 28 },
        eased,
        (pressed || hovered) && { opacity: 0.65 },
        style,
      ]}
    >
      {icon && <Icon name={icon} size={15} color={colors.saddle} />}
      <View style={styles.linkLine}>
        <Text style={styles.link}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function Section({
  title,
  action,
  note,
  sub,
  children,
  style,
}: {
  title: string;
  action?: { label: string; onPress: () => void; icon?: IconName };
  /** A line under the title. */
  note?: string;
  /** A part of a bigger section: a quieter heading. */
  sub?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ marginBottom: sub ? space.xl : 36 }, style]}>
      <Row style={{ justifyContent: 'space-between', marginBottom: note ? 2 : sub ? 4 : 10, minHeight: 30 }} gap={space.md}>
        <Text accessibilityRole="header" {...level(sub ? 3 : 2)} style={sub ? styles.subTitle : styles.sectionTitle}>
          {title}
        </Text>
        {action && <LinkText label={action.label} onPress={action.onPress} icon={action.icon} />}
      </Row>
      {!!note && <Small style={{ marginBottom: 10 }}>{note}</Small>}
      {children}
    </View>
  );
}

/** Which heading level a title is, for screen readers on the web. */
export function level(n: 1 | 2 | 3): object {
  return Platform.OS === 'web' ? { 'aria-level': n } : {};
}

export function ListItem({
  title,
  subtitle,
  left,
  right,
  onPress,
  last,
  note,
  numberOfLines,
  side,
  strong,
  alarm,
}: {
  title: string;
  subtitle?: string;
  /** Something to notice about it, on a line of its own in the accent colour. */
  note?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  onPress?: () => void;
  last?: boolean;
  /** Cuts a long second line short, e.g. the start of a message. */
  numberOfLines?: number;
  /** A button of its own at the end of the row. It goes beside the part that opens the row, never inside it. */
  side?: React.ReactNode;
  /** Stands out from the rest, e.g. a chat with something unread. */
  strong?: boolean;
  /** The note is something wrong, so it's red. */
  alarm?: boolean;
}) {
  const row = (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'link' : undefined}
      style={({ pressed, hovered }: Press) => [
        styles.listItem,
        eased,
        !!side && { flex: 1, marginRight: 0 },
        onPress && hovered && { backgroundColor: HOVER },
        pressed && { backgroundColor: PRESSED },
      ]}
    >
      {left}
      <View style={{ flex: 1 }}>
        <Text style={[styles.listTitle, strong && { fontFamily: fonts.sansBold }]}>{title}</Text>
        {!!subtitle && (
          <Text
            numberOfLines={numberOfLines}
            style={[styles.small, { marginTop: 1 }, strong && { fontFamily: fonts.sansMedium, color: colors.ink }]}
          >
            {subtitle}
          </Text>
        )}
        {!!note && (
          <Text style={[styles.small, { fontFamily: fonts.sansMedium, color: alarm ? colors.rose : colors.saddle }]}>{note}</Text>
        )}
      </View>
      {/* In a box of its own, so a badge sits level with the middle of the row. */}
      {right ? <View>{right}</View> : onPress && !side ? <Icon name="chevron-right" size={15} color={colors.faint} /> : null}
    </Pressable>
  );
  return (
    <>
      {side ? (
        <Row gap={6}>
          {row}
          {side}
        </Row>
      ) : (
        row
      )}
      {!last && <View style={styles.hairline} />}
    </>
  );
}

/** Rows that start short, with a link to see the rest, so years of invoices don't fill the page. */
export function LongList<T>({
  items,
  row,
  first = 8,
  step,
  noun = '',
}: {
  items: readonly T[];
  row: (item: T, last: boolean) => React.ReactNode;
  /** How many to show to begin with. */
  first?: number;
  /** For lists that could run to thousands: how many more to show at a time, rather than all of them. */
  step?: number;
  /** What they are, for the link: "Show all 34 invoices". */
  noun?: string;
}) {
  const [show, setShow] = React.useState(first);
  // Not worth a link for one or two more.
  const cut = items.length > show + 2;
  const shown = cut ? items.slice(0, show) : items;
  return (
    <Card list>
      {shown.map((item, i) => (
        <React.Fragment key={i}>{row(item, i === shown.length - 1 && !cut)}</React.Fragment>
      ))}
      {cut && (
        <LinkText
          label={step ? `Show more (${items.length - show} left)` : `Show all ${items.length}${noun ? ` ${noun}` : ''}`}
          onPress={() => setShow(step ? show + step : Infinity)}
          style={{ alignSelf: 'center', minHeight: 54 }}
        />
      )}
    </Card>
  );
}

export function KeyValue({ label, value, last }: { label: string; value?: string; last?: boolean }) {
  return (
    <View style={[styles.kv, !last && styles.listDivider]}>
      <Text style={styles.kvLabel}>{label}</Text>
      <Text style={[styles.kvValue, !value && { color: colors.hint, fontFamily: fonts.sans }]}>{value || 'Not added'}</Text>
    </View>
  );
}

/**
 * Label and value rows that only show what's been filled in. Anything still blank is gathered into one line at the end,
 * with a link to add it for anyone who can, rather than a page of dashes.
 */
export function Facts({
  rows,
  onAdd,
  blanks,
}: {
  rows: readonly (readonly [label: string, value: string | undefined | null | false])[];
  onAdd?: () => void;
  /** Says what's blank even with no link to add it, e.g. where the section already has an Edit. */
  blanks?: boolean;
}) {
  const filled = rows.filter(([, v]) => !!v && !!v.trim());
  const blank = rows.filter(([, v]) => !v || !v.trim()).map(([l]) => l.toLowerCase());
  const more = blank.length > 0 && (!!onAdd || !!blanks || !filled.length);
  return (
    <>
      {filled.map(([l, v], i) => (
        <KeyValue key={l} label={l} value={v as string} last={i === filled.length - 1 && !more} />
      ))}
      {more && (
        <Row style={{ justifyContent: 'space-between', paddingVertical: 10 }} gap={space.md}>
          <Small style={{ flex: 1 }}>Not added yet: {blank.join(', ')}</Small>
          {onAdd && <LinkText label="Add" onPress={onAdd} />}
        </Row>
      )}
    </>
  );
}

export function Empty({
  icon = 'horse',
  text,
  title,
  action,
}: {
  icon?: IconName;
  text: string;
  title?: string;
  /** What to do about it. */
  action?: { label: string; onPress: () => void; icon?: IconName };
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Icon name={icon} size={24} color={colors.forest} />
      </View>
      {!!title && <Heading style={{ textAlign: 'center' }}>{title}</Heading>}
      <Body muted style={{ textAlign: 'center', maxWidth: 380 }}>
        {text}
      </Body>
      {action && (
        <Button small icon={action.icon} label={action.label} onPress={action.onPress} style={{ marginTop: space.sm }} />
      )}
    </View>
  );
}

/** A message across the page that wants doing something about: what's up, a line more, and a tap to sort it. */
export function Notice({
  icon,
  title,
  text,
  tone = 'saddle',
  onPress,
  action,
  children,
}: {
  icon: IconName;
  title: string;
  text?: string;
  tone?: 'moss' | 'saddle' | 'rose' | 'forest';
  onPress?: () => void;
  /** Words on the button. Without them the whole notice is the button. */
  action?: string;
  children?: React.ReactNode;
}) {
  const dark = tone === 'forest';
  const fg = { moss: colors.forest, saddle: colors.saddle, rose: colors.rose, forest: colors.cream }[tone];
  return (
    <Card tone={tone} onPress={onPress} style={{ marginBottom: space.lg, paddingVertical: 14, ...(dark && { padding: 20 }) }}>
      <Row gap={14} style={{ alignItems: 'center' }}>
        <Icon name={icon} size={24} color={dark ? colors.brassPale : fg} />
        <View style={{ flex: 1 }}>
          <Strong style={{ color: dark ? colors.cream : colors.ink }}>{title}</Strong>
          {!!text && <Small style={dark ? { color: colors.cream, opacity: 0.85 } : undefined}>{text}</Small>}
        </View>
        {onPress && !action && <Icon name="chevron-right" size={16} color={fg} />}
      </Row>
      {action && onPress && (
        <Button
          small
          variant={dark ? 'cream' : 'primary'}
          label={action}
          onPress={onPress}
          style={{ marginTop: space.md, alignSelf: 'flex-start' }}
        />
      )}
      {children}
    </Card>
  );
}

/* ---------- Quick actions ---------- */

export type Tile = {
  icon: IconName;
  label: string;
  onPress: () => void;
  badge?: number;
  /** What a screen reader says, where the word or two underneath leaves too much out. */
  say?: string;
};

/**
 * Quick actions: a round button for each with its name underneath, in even rows. Leave out the ones that don't apply.
 * `dark` is for on top of the dark green.
 */
export function Tiles({ items, dark }: { items: (Tile | false | null | undefined | '')[]; dark?: boolean }) {
  const roomy = useRoomy();
  const list = items.filter(Boolean) as Tile[];
  const n = list.length;
  if (!n) return null;
  // One row of up to four, or as many even rows as it takes.
  const across = roomy ? Math.min(n, 6) : n <= 4 ? n : n % 3 === 0 && n < 9 ? 3 : 4;
  const spot = 56;
  const fg = dark ? colors.cream : colors.forest;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg, marginHorizontal: -4 }}>
      {list.map((t) => (
        <Pressable
          key={t.label}
          onPress={t.onPress}
          accessibilityRole="button"
          accessibilityLabel={t.badge ? `${t.label}, ${t.badge} waiting` : (t.say ?? t.label)}
          style={({ pressed }: Press) => [
            { alignItems: 'center', gap: 9, paddingHorizontal: 4 },
            // One or two on their own stay together at the left, rather than drifting apart.
            roomy || n < 3 ? { minWidth: 104 } : { width: `${100 / across}%` },
            eased,
            pressed && pressedStyle,
          ]}
        >
          {({ hovered }: Press) => (
            <>
              <View
                style={[
                  {
                    width: spot,
                    height: spot,
                    borderRadius: spot / 2,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1,
                    borderColor: dark ? 'rgba(216, 193, 153, 0.55)' : colors.brass,
                    backgroundColor: dark ? 'rgba(245, 231, 214, 0.06)' : colors.paper,
                  },
                  eased,
                  hovered && { backgroundColor: dark ? 'rgba(245, 231, 214, 0.16)' : colors.white },
                ]}
              >
                <Icon name={t.icon} size={23} color={fg} />
                {!!t.badge && (
                  <View style={[styles.tileBadge, { borderColor: dark ? colors.forest : colors.linen }]}>
                    <Text style={styles.tileBadgeText}>{t.badge > 99 ? '99+' : t.badge}</Text>
                  </View>
                )}
              </View>
              <Text numberOfLines={2} style={[styles.tileText, { color: dark ? colors.cream : colors.ink }]}>
                {t.label}
              </Text>
            </>
          )}
        </Pressable>
      ))}
    </View>
  );
}

/** Things to pick from as big tiles that light up: for choosing several at once with a thumb. */
export function ChoiceTiles<T extends string>({
  items,
  value,
  onToggle,
  label,
  single,
}: {
  items: readonly { key: T; icon: IconName; label: string; hint?: string }[];
  value: readonly T[];
  onToggle: (key: T) => void;
  label: string;
  /** Only one can be chosen. */
  single?: boolean;
}) {
  const wide = useRoomy();
  return (
    <View
      style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -5 }}
      accessibilityRole={single ? 'radiogroup' : undefined}
      accessibilityLabel={label}
    >
      {items.map((t) => {
        const on = value.includes(t.key);
        return (
          <View key={t.key} style={{ width: wide ? `${100 / 3}%` : '50%', padding: 5 }}>
            <Pressable
              onPress={() => onToggle(t.key)}
              accessibilityRole={single ? 'radio' : 'checkbox'}
              aria-checked={on}
              accessibilityLabel={t.hint ? `${t.label}. ${t.hint}` : t.label}
              style={({ pressed, hovered }: Press) => [
                {
                  flexGrow: 1,
                  minHeight: 96,
                  padding: 14,
                  gap: 8,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: on ? colors.forest : colors.line,
                  backgroundColor: on ? colors.moss : colors.paper,
                },
                eased,
                on && { boxShadow: `inset 0 0 0 1px ${colors.forest}` },
                hovered && !on && { borderColor: colors.brass },
                pressed && pressedStyle,
              ]}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <Icon name={t.icon} size={24} color={on ? colors.forest : colors.saddle} />
                {single ? on && <Icon name="check" size={18} color={colors.forest} /> : <Tick on={on} size={20} />}
              </Row>
              <View>
                <Text style={[styles.listTitle, { fontFamily: on ? fonts.sansBold : fonts.sansMedium }]}>{t.label}</Text>
                {!!t.hint && <Small style={{ fontSize: 12, lineHeight: 16, marginTop: 1 }}>{t.hint}</Small>}
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/* ---------- Controls ---------- */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerSolid' | 'cream' | 'glass';

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  small,
  disabled,
  busy,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  small?: boolean;
  disabled?: boolean;
  /** Working on it: shows a spinner and can't be pressed twice. */
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const v = {
    primary: { bg: colors.forest, fg: colors.cream, border: colors.forest, hover: colors.forestDeep },
    secondary: { bg: 'transparent', fg: colors.forest, border: colors.forestSoft, hover: colors.moss },
    ghost: { bg: 'transparent', fg: colors.saddle, border: 'transparent', hover: PRESSED },
    danger: { bg: 'transparent', fg: colors.rose, border: '#D9AFA6', hover: colors.roseSoft },
    dangerSolid: { bg: colors.rose, fg: colors.white, border: colors.rose, hover: '#8A3F35' },
    // These two are for on top of the dark green.
    cream: { bg: colors.cream, fg: colors.forest, border: colors.cream, hover: colors.white },
    glass: {
      bg: 'rgba(245, 231, 214, 0.08)',
      fg: colors.cream,
      border: 'rgba(216, 193, 153, 0.6)',
      hover: 'rgba(245, 231, 214, 0.16)',
    },
  }[variant];
  const off = disabled || busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      hitSlop={small ? 4 : undefined}
      style={({ pressed, hovered }: Press) => [
        styles.button,
        small && styles.buttonSmall,
        eased,
        { backgroundColor: v.bg, borderColor: v.border },
        hovered && !off && { backgroundColor: v.hover },
        // The main button has a fine brass line set into it.
        variant === 'primary' && !small && { boxShadow: 'inset 0 0 0 1px rgba(216, 193, 153, 0.55)', borderWidth: 3 },
        pressed && pressedStyle,
        disabled && { opacity: 0.42 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={v.fg} /> : icon && <Icon name={icon} size={small ? 15 : 18} color={v.fg} />}
      <Text style={[styles.buttonText, small && { fontSize: 13.5, lineHeight: 19 }, { color: v.fg }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  name,
  onPress,
  color = colors.forest,
  label,
  disabled,
  size = 20,
}: {
  name: IconName;
  onPress: () => void;
  color?: string;
  label?: string;
  disabled?: boolean;
  size?: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed, hovered }: Press) => [
        styles.iconButton,
        eased,
        hovered && { backgroundColor: PRESSED },
        pressed && { opacity: 0.55 },
        disabled && { opacity: 0.3 },
      ]}
    >
      <Icon name={name} size={size} color={color} />
    </Pressable>
  );
}

export function FieldLabel({ children, optional }: { children: string; optional?: boolean }) {
  return (
    <Text style={styles.fieldLabel}>
      {children}
      {optional && <Text style={{ fontFamily: fonts.sans, color: colors.hint }}> (optional)</Text>}
    </Text>
  );
}

/** Lets a long text box grow with what's typed on the web, as it does by itself in the apps. */
const grow = Platform.OS === 'web' ? ({ fieldSizing: 'content', maxHeight: 420 } as object) : null;

/** The ring round a box being typed in. */
function ring(colour: string): ViewStyle {
  return { borderColor: colour, boxShadow: `0 0 0 1px ${colour}` };
}

export function Field({
  label,
  hint,
  problem,
  optional,
  prefix,
  multiline,
  style,
  secureTextEntry,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & {
  label: string;
  hint?: string;
  /** What's wrong with what's been typed. Shows in place of the hint. */
  problem?: string;
  optional?: boolean;
  /** Sits inside the box before the text, e.g. £. */
  prefix?: string;
}) {
  const [focused, setFocused] = React.useState(false);
  const [shown, setShown] = React.useState(false);
  return (
    <View style={{ marginBottom: space.lg }}>
      {!!label && <FieldLabel optional={optional}>{label}</FieldLabel>}
      <View
        style={[
          styles.input,
          eased,
          { flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center' },
          focused && ring(colors.forest),
          !!problem && ring(colors.rose),
        ]}
      >
        {!!prefix && <Text style={[styles.prefix, focused && { color: colors.ink }]}>{prefix}</Text>}
        <TextInput
          placeholderTextColor={colors.hint}
          multiline={multiline}
          secureTextEntry={secureTextEntry && !shown}
          accessibilityLabel={label}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.inputText,
            noOutline,
            multiline && { minHeight: 92, textAlignVertical: 'top' },
            multiline && grow,
            style,
          ]}
          {...props}
        />
        {secureTextEntry && (
          <Pressable
            onPress={() => setShown((s) => !s)}
            accessibilityRole="button"
            accessibilityLabel={shown ? 'Hide password' : 'Show password'}
            hitSlop={10}
            style={{ paddingLeft: space.sm }}
          >
            <Icon name={shown ? 'eye-off' : 'eye'} size={18} color={colors.muted} />
          </Pressable>
        )}
      </View>
      {problem ? (
        <Small style={{ marginTop: 5, color: colors.rose }}>{problem}</Small>
      ) : (
        !!hint && <Small style={{ marginTop: 5 }}>{hint}</Small>
      )}
    </View>
  );
}

/** A whole number with − and + either side. The number can be typed too, for anyone going from 10 to 60. */
export function Stepper({
  value,
  onChange,
  label,
  min = 0,
  max = 999,
}: {
  value: number;
  onChange: (n: number) => void;
  /** What's being counted, for screen readers. */
  label: string;
  min?: number;
  max?: number;
}) {
  const [text, setText] = React.useState<string | undefined>(); // only while it's being typed in
  const fit = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const done = () => {
    if (text !== undefined && text !== '' && fit(Number(text)) !== value) onChange(fit(Number(text)));
    setText(undefined);
  };
  const step = (by: number, icon: IconName, name: string) => (
    <Pressable
      onPress={() => {
        setText(undefined);
        onChange(fit(value + by));
      }}
      disabled={fit(value + by) === value}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`${name} ${label}`}
      style={({ pressed, hovered }: Press) => [
        { width: 38, height: 42, alignItems: 'center', justifyContent: 'center' },
        eased,
        hovered && { backgroundColor: colors.linen },
        pressed && { backgroundColor: colors.oat },
        fit(value + by) === value && { opacity: 0.3 },
      ]}
    >
      <Icon name={icon} size={17} color={colors.forest} />
    </Pressable>
  );
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: colors.stone,
        backgroundColor: colors.white,
        overflow: 'hidden',
      }}
    >
      {step(-1, 'minus', 'One less:')}
      <TextInput
        value={text ?? String(value)}
        keyboardType="number-pad"
        accessibilityLabel={label}
        selectTextOnFocus
        onChangeText={(v) => setText(v.replace(/\D/g, ''))}
        onBlur={done}
        onSubmitEditing={done}
        style={[
          { width: 40, height: 42, padding: 0, textAlign: 'center', fontFamily: fonts.sansBold, fontSize: 16, color: colors.ink },
          tabular,
          noOutline,
        ]}
      />
      {step(1, 'plus', 'One more:')}
    </View>
  );
}

/** A short list of names that can be added to, renamed and taken from, e.g. the yard's arenas. */
export function NameList({
  label,
  hint,
  items,
  onChange,
  onRename,
  placeholder,
}: {
  label: string;
  hint?: string;
  items: readonly string[];
  onChange: (items: string[]) => void;
  /** Lets a name be tapped to change it, where what's behind it has to change too. */
  onRename?: (from: string, to: string) => void;
  placeholder?: string;
}) {
  const [text, setText] = React.useState('');
  const [editing, setEditing] = React.useState<{ from: string; to: string } | undefined>();
  const has = (name: string) => items.some((i) => i.toLowerCase() === name.trim().toLowerCase());
  const there = !!text.trim() && has(text);
  const add = () => {
    if (!text.trim() || there) return;
    onChange([...items, text.trim()]);
    setText('');
  };
  const clash = !!editing && editing.to.trim().toLowerCase() !== editing.from.toLowerCase() && has(editing.to);
  const rename = () => {
    if (!editing || !editing.to.trim() || clash) return;
    if (editing.to.trim() !== editing.from) onRename?.(editing.from, editing.to.trim());
    setEditing(undefined);
  };
  return (
    <View style={{ marginBottom: space.sm }}>
      {!!label && <FieldLabel>{label}</FieldLabel>}
      {items.length > 0 && (
        <View style={[styles.list, { marginBottom: 14 }]}>
          {items.map((i, n) => (
            <Row key={i} style={[{ minHeight: 48 }, n < items.length - 1 && styles.listDivider]} gap={0}>
              <Text style={[styles.listTitle, { flex: 1 }]}>{i}</Text>
              {onRename && (
                <IconButton
                  name="edit-2"
                  size={16}
                  color={colors.muted}
                  label={`Rename ${i}`}
                  onPress={() => setEditing({ from: i, to: i })}
                />
              )}
              <IconButton
                name="x"
                size={18}
                color={colors.muted}
                label={`Remove ${i}`}
                onPress={() => onChange(items.filter((x) => x !== i))}
              />
            </Row>
          ))}
        </View>
      )}
      <Row gap={10} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field
            label=""
            accessibilityLabel={`Add to ${label.toLowerCase() || 'the list'}`}
            value={text}
            onChangeText={setText}
            onSubmitEditing={add}
            placeholder={placeholder}
            hint={hint}
            problem={there ? 'That’s already on the list.' : undefined}
          />
        </View>
        <Button
          variant="secondary"
          label="Add"
          onPress={add}
          disabled={!text.trim() || there}
          style={{ paddingHorizontal: 20 }}
        />
      </Row>
      {editing && (
        <Sheet
          onClose={() => setEditing(undefined)}
          title={`Rename ${editing.from}`}
          footer={<Button label="Save" onPress={rename} disabled={!editing.to.trim() || clash} />}
        >
          <Field
            label="Name"
            value={editing.to}
            onChangeText={(to) => setEditing({ ...editing, to })}
            onSubmitEditing={rename}
            autoFocus
            selectTextOnFocus
            problem={clash ? 'That’s already on the list.' : undefined}
          />
        </Sheet>
      )}
    </View>
  );
}

/** The square with a tick in it. */
export function Tick({ on, size = 24 }: { on: boolean; size?: number }) {
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius.xs,
          borderWidth: 1.5,
          borderColor: on ? colors.forest : colors.taupe,
          backgroundColor: on ? colors.forest : colors.white,
          alignItems: 'center',
          justifyContent: 'center',
        },
        eased,
      ]}
    >
      {on && <Icon name="check" size={size * 0.66} color={colors.cream} />}
    </View>
  );
}

/** A tick box. Several can be ticked at once. */
export function Checkbox({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      aria-checked={value}
      accessibilityLabel={label}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, minHeight: 44 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Tick on={value} />
      <Text style={[styles.listTitle, { flexShrink: 1 }]}>{label}</Text>
    </Pressable>
  );
}

/** A row of tick boxes for a list of options; the value is everything ticked. */
export function Checkboxes<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: readonly T[] | undefined;
  onChange: (v: T[]) => void;
}) {
  const ticked = value ?? [];
  return (
    <View style={{ marginBottom: space.md }}>
      <FieldLabel>{label}</FieldLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg }}>
        {options.map((o) => (
          <Checkbox
            key={o}
            label={o}
            value={ticked.includes(o)}
            onChange={(on) => onChange(on ? options.filter((x) => x === o || ticked.includes(x)) : ticked.filter((x) => x !== o))}
          />
        ))}
      </View>
    </View>
  );
}

export function Toggle({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <Row style={{ justifyContent: 'space-between', marginBottom: space.md, minHeight: 40 }} gap={space.md}>
      <Pressable
        style={{ flex: 1 }}
        onPress={() => onChange(!value)}
        // The switch itself is what screen readers use; this just makes the words a bigger target.
        aria-hidden
        tabIndex={-1}
      >
        <Text style={styles.listTitle}>{label}</Text>
        {!!hint && <Small style={{ marginTop: 1 }}>{hint}</Small>}
      </Pressable>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ true: colors.forest, false: colors.taupe }}
        thumbColor={colors.white}
        // On the web the "on" knob has its own colour (teal by default).
        {...(Platform.OS === 'web' ? ({ activeThumbColor: colors.white } as object) : null)}
      />
    </Row>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly T[];
  value: T | undefined;
  onChange: (v: T) => void;
  label?: string;
}) {
  return (
    <View style={{ marginBottom: space.lg }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {label && <FieldLabel>{label}</FieldLabel>}
      <View style={styles.chipWrap}>
        {options.map((o) => (
          <Chip key={o} label={o} active={o === value} onPress={() => onChange(o)} role="radio" />
        ))}
      </View>
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  count,
  icon,
  role = 'button',
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  /** How many are behind it, e.g. unpaid invoices. */
  count?: number;
  icon?: IconName;
  role?: 'button' | 'radio' | 'checkbox';
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole={role}
      {...(role === 'button' ? { accessibilityState: { selected: !!active } } : { 'aria-checked': !!active })}
      style={({ pressed, hovered }: Press) => [
        styles.chip,
        eased,
        hovered && !active && { borderColor: colors.brass, backgroundColor: colors.white },
        active && { backgroundColor: colors.forest, borderColor: colors.forest },
        pressed && { opacity: 0.8 },
      ]}
    >
      {icon && <Icon name={icon} size={14} color={active ? colors.cream : colors.forest} />}
      <Text style={[styles.chipText, active && { color: colors.linen }]}>{label}</Text>
      {count !== undefined && (
        <Text style={[styles.chipText, tabular, { color: active ? colors.cream : colors.muted, opacity: active ? 0.8 : 1 }]}>
          {count}
        </Text>
      )}
    </Pressable>
  );
}

/** Filters above a list, in one line that slides sideways when there are more than fit. */
export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { key: T; label: string; count?: number; icon?: IconName }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const wide = useWide();
  const chips = options.map((o) => (
    <Chip
      key={o.key}
      label={o.label}
      count={o.count}
      icon={o.icon}
      active={o.key === value}
      onPress={() => onChange(o.key)}
      role="radio"
    />
  ));
  // With a mouse there's no sliding, so they wrap instead.
  if (wide)
    return (
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.chipWrap, { marginBottom: space.lg }]}>
        {chips}
      </View>
    );
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      // Runs to the edges of the page, so it's plain there's more to the side.
      style={{ marginHorizontal: -space.lg, marginBottom: space.md, flexGrow: 0 }}
      contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg, paddingVertical: 2 }}
    >
      {chips}
    </ScrollView>
  );
}

/** A few views of the same page, side by side: the one you're on has a brass line under it. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  style,
}: {
  options: readonly { key: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  style?: StyleProp<ViewStyle>;
}) {
  const roomy = useRoomy();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={[
        { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: space.xl },
        roomy && { gap: space.xl },
        style,
      ]}
    >
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            aria-selected={on}
            style={({ pressed, hovered }: Press) => [
              {
                minHeight: 46,
                paddingHorizontal: 6,
                marginBottom: -1,
                borderBottomWidth: 2,
                borderBottomColor: on ? colors.brass : hovered ? colors.stone : 'transparent',
                flexDirection: 'row',
                gap: 6,
                alignItems: 'center',
                justifyContent: 'center',
              },
              !roomy && { flex: 1 },
              eased,
              pressed && { opacity: 0.6 },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{
                fontFamily: on ? fonts.sansBold : fonts.sansMedium,
                fontSize: 14,
                lineHeight: 20,
                color: on ? colors.forest : colors.muted,
              }}
            >
              {o.label}
            </Text>
            {!!o.count && (
              <Text style={[{ fontFamily: fonts.sansBold, fontSize: 12, color: on ? colors.saddle : colors.muted }, tabular]}>
                {o.count}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Where something has got to, in a word or two after a dot of its colour: "New", "Overdue". */
export function Pill({
  label,
  tone = 'oat',
  icon,
  centred,
  end,
}: {
  label: string;
  tone?: 'oat' | 'moss' | 'rose' | 'saddle' | 'forest';
  icon?: IconName;
  /** In the middle of what it's in, rather than at the start. */
  centred?: boolean;
  /** At the end of what it's in, under a figure that is too. */
  end?: boolean;
}) {
  const t = {
    oat: { dot: undefined, fg: colors.muted },
    moss: { dot: colors.forestSoft, fg: colors.forest },
    rose: { dot: colors.rose, fg: colors.rose },
    saddle: { dot: colors.brass, fg: colors.saddle },
    forest: { dot: colors.forest, fg: colors.forest },
  }[tone];
  return (
    <View style={[styles.pill, centred && { alignSelf: 'center' }, end && { alignSelf: 'flex-end' }]}>
      {icon ? (
        <Icon name={icon} size={14} color={t.fg} />
      ) : (
        !!t.dot && <View style={[styles.pillDot, { backgroundColor: t.dot }]} />
      )}
      <Text style={[styles.pillText, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

/* ---------- Dates ---------- */

/** A date in words, saying today or tomorrow when it is: "Tomorrow · Sat 26 Dec", "Fri 8 Jan 2027". */
export function dateInWords(iso: string): string {
  const near = relativeDay(iso);
  return near === formatDate(iso) ? formatDate(iso, { year: true }) : `${near} · ${formatDate(iso)}`;
}

/** A date: the arrows step a day at a time; tapping the date opens a month to pick from, with jumps of a week or more. */
export function DateField({
  label,
  value,
  onChange,
  onClear,
  empty = 'Not recorded',
  hint,
}: {
  label: string;
  value: string | undefined;
  onChange: (v: string) => void;
  /** For a date that may not be known yet: lets it be taken off again. */
  onClear?: () => void;
  /** What it says with no date. */
  empty?: string;
  hint?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const jump = (text: string, to: string) => <Chip key={text} label={text} active={to === value} onPress={() => onChange(to)} />;
  return (
    <View style={{ marginBottom: space.lg }}>
      <FieldLabel>{label}</FieldLabel>
      <Row style={[styles.input, { paddingHorizontal: 4 }]} gap={0}>
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value ? formatDate(value, { year: true }) : empty}. Choose from a month`}
          style={({ pressed }) => [
            { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingLeft: 10 },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Icon name="calendar" size={17} color={colors.saddle} />
          <Text style={[styles.inputText, { paddingVertical: 0 }, !value && { color: colors.hint }]}>
            {value ? dateInWords(value) : empty}
          </Text>
        </Pressable>
        {value && onClear ? (
          <IconButton name="x" size={18} color={colors.muted} label={`Clear ${label.toLowerCase()}`} onPress={onClear} />
        ) : (
          value && (
            <>
              <IconButton name="chevron-left" label="Day before" onPress={() => onChange(addDays(value, -1))} />
              <IconButton name="chevron-right" label="Day after" onPress={() => onChange(addDays(value, 1))} />
            </>
          )
        )}
      </Row>
      {!!hint && <Small style={{ marginTop: 5 }}>{hint}</Small>}
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label}
        note={value ? dateInWords(value) : 'Pick a day'}
        footer={<Button label="Done" onPress={() => setOpen(false)} />}
      >
        <MonthCalendar
          plain
          selected={value ?? ''}
          onSelect={(d) => {
            onChange(d);
            setOpen(false);
          }}
        />
        <View style={[styles.chipWrap, { marginTop: space.md }]}>
          {jump('Today', today())}
          {value && jump('− 1 week', addDays(value, -7))}
          {value && jump('+ 1 week', addDays(value, 7))}
          {value && jump('+ 6 weeks', addDays(value, 42))}
        </View>
      </Sheet>
    </View>
  );
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** A time of day, picked by tapping the hour and then the minutes, so nobody has to type 09:30 on a phone. */
export function TimeField({
  label,
  value,
  onChange,
  empty = 'No set time',
  problem,
  from = 6,
  to = 21,
}: {
  label: string;
  /** HH:MM, or nothing. */
  value: string | undefined;
  onChange: (v: string | undefined) => void;
  empty?: string;
  problem?: string;
  /** The first and last hours offered. */
  from?: number;
  to?: number;
}) {
  const [open, setOpen] = React.useState(false);
  const [, h, m] = value?.match(/^(\d{1,2}):(\d{2})/) ?? [];
  const hour = h === undefined ? undefined : Number(h);
  const cell = (key: string, text: string, on: boolean, onPress: () => void, name: string, across: number) => (
    <View key={key} style={{ width: `${100 / across}%`, padding: 3 }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="radio"
        aria-checked={on}
        accessibilityLabel={name}
        style={({ pressed, hovered }: Press) => [
          {
            height: 44,
            borderRadius: radius.sm,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: on ? colors.forest : hovered || pressed ? colors.oat : colors.linen,
          },
          eased,
        ]}
      >
        <Text
          style={[
            { fontFamily: on ? fonts.sansBold : fonts.sansMedium, fontSize: 15, color: on ? colors.cream : colors.ink },
            tabular,
          ]}
        >
          {text}
        </Text>
      </Pressable>
    </View>
  );
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  // A time outside the usual hours still shows.
  if (hour !== undefined && !hours.includes(hour)) hours.push(hour);
  return (
    <View style={{ marginBottom: space.lg }}>
      <FieldLabel>{label}</FieldLabel>
      <Row style={[styles.input, { paddingHorizontal: 4 }, !!problem && ring(colors.rose)]} gap={0}>
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value || empty}. Choose a time`}
          style={({ pressed }) => [
            { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingLeft: 10 },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Icon name="clock" size={17} color={colors.saddle} />
          <Text style={[styles.inputText, { paddingVertical: 0 }, !value && { color: colors.hint }]}>{value || empty}</Text>
        </Pressable>
        {!!value && (
          <IconButton
            name="x"
            size={18}
            color={colors.muted}
            label={`Clear ${label.toLowerCase()}`}
            onPress={() => onChange(undefined)}
          />
        )}
      </Row>
      {!!problem && <Small style={{ marginTop: 5, color: colors.rose }}>{problem}</Small>}
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title={label}
        note={value || 'Pick the hour, then the minutes'}
        footer={<Button label="Done" onPress={() => setOpen(false)} />}
      >
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Hour"
          style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -3 }}
        >
          {hours.map((n) => cell(`h${n}`, pad2(n), n === hour, () => onChange(`${pad2(n)}:${m ?? '00'}`), `${n} o’clock`, 4))}
        </View>
        <View style={{ height: 1, backgroundColor: colors.line, marginVertical: space.lg }} />
        <View accessibilityRole="radiogroup" accessibilityLabel="Minutes" style={{ flexDirection: 'row', margin: -3 }}>
          {['00', '15', '30', '45'].map((x) =>
            cell(
              `m${x}`,
              `:${x}`,
              hour !== undefined && x === m,
              () => {
                onChange(`${pad2(hour ?? 9)}:${x}`);
                setOpen(false);
              },
              `${x} minutes past`,
              4,
            ),
          )}
        </View>
      </Sheet>
    </View>
  );
}

/** A month to pick a day from; `marked` puts small coloured dots under days. */
export function MonthCalendar({
  selected,
  onSelect,
  marked = {},
  plain,
}: {
  selected: string;
  onSelect: (d: string) => void;
  marked?: Record<string, string[]>; // date -> dot colours
  /** Without the card round it, for a pop-up that's already one. */
  plain?: boolean;
}) {
  // With nothing chosen yet it opens on this month.
  const [cursor, setCursor] = React.useState(() => {
    const d = parseDate(selected || today());
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  // Follow the chosen day when it's changed some other way (the week jumps, say).
  const [followed, setFollowed] = React.useState(selected);
  if (followed !== selected) {
    const d = parseDate(selected || today());
    setFollowed(selected);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  }
  const cells = React.useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1);
    const offset = (first.getDay() + 6) % 7; // Monday first
    const daysIn = new Date(cursor.y, cursor.m + 1, 0).getDate();
    const out: (string | null)[] = Array(offset).fill(null);
    for (let i = 1; i <= daysIn; i++) out.push(toISODate(new Date(cursor.y, cursor.m, i)));
    // Always six weeks, so the calendar stays the same height from month to month instead of jumping about.
    while (out.length < 42) out.push(null);
    return out;
  }, [cursor]);
  const move = (delta: number) => {
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };
  const t = today();

  const body = (
    <>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
        <IconButton name="chevron-left" label="Previous month" onPress={() => move(-1)} />
        <Heading>
          {MONTHS_LONG[cursor.m]} {cursor.y}
        </Heading>
        <IconButton name="chevron-right" label="Next month" onPress={() => move(1)} />
      </Row>
      <View style={{ flexDirection: 'row' }} aria-hidden>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Text key={i} style={styles.weekday}>
            {d}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
        {cells.map((c, i) => (
          <DayCell
            key={i}
            date={c}
            selected={c === selected}
            today={c === t}
            dots={c ? marked[c] : undefined}
            onPress={onSelect}
            width={`${100 / 7}%`}
          />
        ))}
      </View>
    </>
  );
  return plain ? <View>{body}</View> : <Card style={{ padding: space.md }}>{body}</Card>;
}

/** One day on a calendar: its number in a circle, with up to three dots for what's on. */
export function DayCell({
  date,
  selected,
  today: isToday,
  dots = [],
  onPress,
  width,
}: {
  date: string | null;
  selected: boolean;
  today: boolean;
  dots?: string[];
  onPress: (d: string) => void;
  width: `${number}%`;
}) {
  if (!date) return <View style={{ width, height: 52 }} />;
  return (
    <Pressable
      onPress={() => onPress(date)}
      accessibilityRole="button"
      accessibilityLabel={`${formatDate(date, { year: true })}${isToday ? ', today' : ''}${dots.length ? ', something on' : ''}`}
      accessibilityState={{ selected }}
      style={{ width, height: 52, alignItems: 'center', paddingTop: 3 }}
    >
      {({ pressed, hovered }: Press) => (
        <>
          <View
            style={[
              {
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selected ? colors.forest : hovered || pressed ? colors.oat : 'transparent',
                borderWidth: isToday && !selected ? 1 : 0,
                borderColor: colors.brass,
              },
              eased,
            ]}
          >
            <Text
              style={[
                {
                  fontFamily: selected || isToday ? fonts.sansBold : fonts.sansMedium,
                  fontSize: 14.5,
                  color: selected ? colors.cream : colors.ink,
                },
                tabular,
              ]}
            >
              {parseDate(date).getDate()}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 3, height: 6, marginTop: 3 }}>
            {dots.slice(0, 3).map((col, j) => (
              <View key={j} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: col }} />
            ))}
          </View>
        </>
      )}
    </Pressable>
  );
}

/* ---------- Horses and people ---------- */

/** How light a hex colour is, from 0 (black) to 1 (white). */
function lightness(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: string, b: string) => {
  const [x, y] = [lightness(a), lightness(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

/** The shape of a stable door with an arched top, as in the logo. */
export const arch = (width: number) => ({
  borderTopLeftRadius: width / 2,
  borderTopRightRadius: width / 2,
  borderBottomLeftRadius: 2,
  borderBottomRightRadius: 2,
});

/** How wide a horse's picture is for its height. */
export const archWidth = (height: number) => Math.round(height * 0.84);

/**
 * A horse, looking out of an arched stable door: its photo or, until there is one, the logo's horse in this horse's own
 * colour. `size` is its height. `framed` puts a fine brass line round it, for a big one.
 */
export function HorseAvatar({
  colour,
  photo,
  size = 48,
  framed,
}: {
  name: string;
  colour: string;
  photo?: string;
  size?: number;
  framed?: boolean;
}) {
  const width = archWidth(size);
  const coat = coatColour(colour);
  // Dark horses on a pale ground, and pale ones on a dark.
  const ground = contrast(coat, colors.oat) >= contrast(coat, colors.forestSoft) ? colors.oat : colors.forestSoft;
  const horse = Math.round(width * 1.02);
  const picture = photo ? (
    <StoredImage uri={photo} style={[{ width, height: size, backgroundColor: colors.oat }, arch(width)]} />
  ) : (
    <View
      aria-hidden
      style={[
        { width, height: size, backgroundColor: ground, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
        arch(width),
      ]}
    >
      <Text
        allowFontScaling={false}
        selectable={false}
        style={[
          { fontFamily: fonts.icons, fontSize: horse, lineHeight: horse, width: horse, textAlign: 'center', color: coat },
          Platform.OS === 'android' && { includeFontPadding: false },
        ]}
      >
        {String.fromCharCode(HORSE)}
      </Text>
    </View>
  );
  if (!framed) return picture;
  return (
    <View style={[{ padding: 5, borderWidth: 1, borderColor: colors.brass, alignSelf: 'flex-start' }, arch(width + 12)]}>
      {picture}
    </View>
  );
}

/** A person, by their initials, like a monogram. */
export function PersonAvatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('');
  return (
    // Their name is always beside it, so a screen reader needn't spell out the letters.
    <View
      aria-hidden
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.paper,
          borderWidth: 1,
          borderColor: colors.brass,
        },
      ]}
    >
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: fonts.serif,
          fontSize: size * 0.36,
          lineHeight: size * 0.5,
          letterSpacing: 0.6,
          color: colors.forest,
        }}
      >
        {initials}
      </Text>
    </View>
  );
}

/** An icon in a fine circle, for the start of a row. */
export function IconBadge({
  name,
  tone = 'moss',
  size = 40,
}: {
  name: IconName;
  tone?: 'moss' | 'saddle' | 'rose' | 'oat' | 'forest';
  size?: number;
}) {
  const t = {
    moss: { bg: colors.paper, fg: colors.forest, line: colors.stone },
    saddle: { bg: colors.paper, fg: colors.saddle, line: colors.stone },
    rose: { bg: colors.roseSoft, fg: colors.rose, line: colors.roseSoft },
    oat: { bg: colors.paper, fg: colors.muted, line: colors.line },
    forest: { bg: colors.forest, fg: colors.cream, line: colors.forest },
  }[tone];
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: t.bg, borderWidth: 1, borderColor: t.line },
      ]}
    >
      <Icon name={name} size={Math.max(17, size * 0.46)} color={t.fg} />
    </View>
  );
}

/** Behind a row or a button with a mouse over it, and while it's being tapped. */
const HOVER = 'rgba(122, 74, 52, 0.045)';
const PRESSED = 'rgba(122, 74, 52, 0.09)';

// The yard's own colour is swapped in while the app draws (theme.ts), so colors.forest, forestSoft and moss are read in
// the components above, never here.
export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.linen },
  scrollEnd: { paddingBottom: space.xxl * 2 },
  footer: {
    paddingTop: space.md,
    paddingBottom: space.md,
    backgroundColor: colors.linen,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  title: { fontFamily: fonts.serif, fontSize: 31, color: colors.ink, lineHeight: 39, ...lining },
  heading: { fontFamily: fonts.serif, fontSize: 21, color: colors.ink, lineHeight: 28, ...lining },
  subTitle: { flex: 1, fontFamily: fonts.sansBold, fontSize: 15, lineHeight: 20, color: colors.ink },
  sectionTitle: { fontFamily: fonts.serif, fontSize: 22, color: colors.ink, lineHeight: 29, flexShrink: 1, ...lining },
  eyebrow: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    color: colors.saddle,
  },
  body: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 23, color: colors.ink },
  small: { fontFamily: fonts.sans, fontSize: 13.5, lineHeight: 19, color: colors.muted },
  strong: { fontFamily: fonts.sansBold, fontSize: 15, lineHeight: 21, color: colors.ink },
  link: { fontFamily: fonts.sansMedium, fontSize: 13.5, lineHeight: 18, color: colors.saddle },
  linkLine: { borderBottomWidth: 1, borderBottomColor: colors.brass },
  card: {
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
  },
  list: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    minHeight: 62,
    marginHorizontal: -8,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
  },
  hairline: { height: 1, backgroundColor: colors.line },
  listDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  listTitle: { fontFamily: fonts.sansMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  kv: { flexDirection: 'row', paddingVertical: 11, gap: space.md },
  kvLabel: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: colors.muted, width: 124 },
  kvValue: { fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 20, color: colors.ink, flex: 1 },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: 32, paddingHorizontal: space.lg },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: colors.brass,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  tileText: { fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 16, textAlign: 'center' },
  tileBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    borderWidth: 2,
    backgroundColor: colors.saddle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileBadgeText: { fontFamily: fonts.sansBold, fontSize: 11, lineHeight: 14, color: colors.white, ...lining },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    minHeight: 52,
    paddingVertical: 8,
    paddingHorizontal: space.xl,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  buttonSmall: { minHeight: 42, paddingVertical: 6, paddingHorizontal: 16, gap: 7 },
  buttonText: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0.15,
    textAlign: 'center',
    flexShrink: 1,
  },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  fieldLabel: { fontFamily: fonts.sansBold, fontSize: 13.5, lineHeight: 19, color: colors.ink, marginBottom: 6 },
  // The box round anything typed or chosen. The words are 16 so an iPhone doesn't zoom the page in when it's tapped.
  input: {
    minHeight: 52,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.stone,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
  },
  inputText: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.sans,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
    paddingVertical: 14,
    paddingHorizontal: 0,
  },
  prefix: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 22, color: colors.muted, marginRight: 5 },
  weekday: { flex: 1, textAlign: 'center', fontFamily: fonts.sansBold, fontSize: 11, lineHeight: 16, color: colors.muted },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 40,
    paddingVertical: 6,
    paddingHorizontal: 15,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.stone,
    backgroundColor: colors.paper,
  },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 13.5, lineHeight: 19, color: colors.ink },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 3, alignSelf: 'flex-start', flexShrink: 0 },
  pillDot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontFamily: fonts.sansBold, fontSize: 12.5, lineHeight: 17 },
  avatar: { alignItems: 'center', justifyContent: 'center' },
});

/* ---------- Are you sure? ---------- */

type ConfirmRequest = { message: string; onYes: () => void; yesLabel: string };
let showConfirm: ((r: ConfirmRequest) => void) | undefined;

/** Whether what's about to happen takes something away (the button goes red). */
const takesAway = (label: string) => /\b(delete|remove|leave|cancel|take|clear|reset|unlink|close)\b/i.test(label);

/** Ask before doing something that can't be undone. Native alert in the apps, an in-app dialog on the web. */
export function confirm(message: string, onYes: () => void, yesLabel = 'Delete') {
  if (Platform.OS === 'web') {
    if (showConfirm) showConfirm({ message, onYes, yesLabel });
    else onYes();
    return;
  }
  Alert.alert(message, undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: yesLabel, style: takesAway(yesLabel) ? 'destructive' : 'default', onPress: onYes },
  ]);
}

/** Mount once at the root so `confirm` can show its dialog on the web. */
export function ConfirmHost() {
  const [req, setReq] = React.useState<ConfirmRequest | undefined>();
  React.useEffect(() => {
    showConfirm = setReq;
    return () => {
      showConfirm = undefined;
    };
  }, []);
  if (!req) return null;
  const close = () => setReq(undefined);
  // The question is the title; anything after it explains.
  const [, question, more] = req.message.match(/^([^?]*\?)\s+(.+)$/s) ?? [null, req.message, ''];
  return (
    <Sheet
      onClose={close}
      title={question ?? undefined}
      maxWidth={400}
      footer={
        <Row gap={10}>
          <Button variant="secondary" label="Cancel" onPress={close} style={{ flex: 1, paddingHorizontal: space.md }} />
          <Button
            variant={takesAway(req.yesLabel) ? 'dangerSolid' : 'primary'}
            label={req.yesLabel}
            onPress={() => {
              close();
              req.onYes();
            }}
            style={{ flex: 1, paddingHorizontal: space.md }}
          />
        </Row>
      }
    >
      {!!more && <Body muted>{more}</Body>}
    </Sheet>
  );
}

/* ---------- Choosing and finding ---------- */

/** A drop-down: shows the chosen option, and opens a list to pick from. Long lists get a search box. */
export function Select({
  label,
  value,
  options,
  onChange,
  placeholder = 'Choose…',
  hint,
}: {
  label: string;
  value: string | undefined;
  options: string[];
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState('');
  const long = options.length > 10;
  const shown = long ? options.filter((o) => matches(q, o)) : options;
  const close = () => {
    setOpen(false);
    setQ('');
  };
  return (
    <View style={{ marginBottom: space.lg }}>
      <FieldLabel>{label}</FieldLabel>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ?? placeholder}`}
        style={({ pressed, hovered }: Press) => [
          styles.input,
          eased,
          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
          hovered && { borderColor: colors.brass },
          pressed && { opacity: 0.7 },
        ]}
      >
        <Text numberOfLines={1} style={[styles.inputText, { color: value ? colors.ink : colors.hint }]}>
          {value ?? placeholder}
        </Text>
        <Icon name="chevron-down" size={18} color={colors.muted} />
      </Pressable>
      {!!hint && <Small style={{ marginTop: 5 }}>{hint}</Small>}
      <Sheet visible={open} onClose={close} title={label}>
        {long && <SearchBox value={q} onChange={setQ} placeholder="Search" />}
        <View accessibilityRole="radiogroup" accessibilityLabel={label}>
          {shown.map((o) => {
            const on = o === value;
            return (
              <Pressable
                key={o}
                onPress={() => {
                  close();
                  onChange(o);
                }}
                accessibilityRole="radio"
                aria-checked={on}
                style={({ pressed, hovered }: Press) => [
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: space.md,
                    minHeight: 48,
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    marginHorizontal: -12,
                    borderRadius: radius.sm,
                  },
                  eased,
                  on && { backgroundColor: colors.moss },
                  hovered && !on && { backgroundColor: colors.linen },
                  pressed && { backgroundColor: colors.oat },
                ]}
              >
                <Text
                  style={{
                    flex: 1,
                    fontFamily: on ? fonts.sansBold : fonts.sans,
                    fontSize: 15.5,
                    lineHeight: 21,
                    color: colors.ink,
                  }}
                >
                  {o}
                </Text>
                {on && <Icon name="check" size={18} color={colors.forest} />}
              </Pressable>
            );
          })}
          {!shown.length && <Empty icon="search" text="Nothing matches that." />}
        </View>
      </Sheet>
    </View>
  );
}

/** A search field, e.g. for finding a horse by name. */
export function SearchBox({
  value,
  onChange,
  placeholder = 'Search horses',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [focused, setFocused] = React.useState(false);
  return (
    <View
      style={[
        styles.input,
        eased,
        { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space.md },
        focused && ring(colors.forest),
      ]}
    >
      <Icon name="search" size={18} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.hint}
        accessibilityLabel={placeholder}
        autoCorrect={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.inputText, noOutline]}
      />
      {!!value && (
        <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10}>
          <Icon name="x-circle" size={18} color={colors.muted} />
        </Pressable>
      )}
    </View>
  );
}

/** Whether a horse's name (or its owner's) matches a search. Empty searches match everything. */
export function matches(q: string, ...texts: (string | undefined)[]): boolean {
  const s = q.trim().toLowerCase();
  return !s || texts.some((t) => t?.toLowerCase().includes(s));
}
