import { Feather } from '@expo/vector-icons';
import React from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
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

import { addDays, formatDate, relativeDay } from '@/data/util';
import { coatColour, colors, fonts, radius, space } from '@/theme';

export type IconName = React.ComponentProps<typeof Feather>['name'];

export function Icon({ name, size = 18, color = colors.ink }: { name: IconName; size?: number; color?: string }) {
  return <Feather name={name} size={size} color={color} />;
}

/* ---------- Layout ---------- */

export function Screen({
  children,
  scroll = true,
  padded = true,
  edges = [],
}: {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: ('top' | 'bottom')[];
}) {
  const inner = padded ? styles.padded : undefined;
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView contentContainerStyle={[inner, styles.scrollEnd]} keyboardShouldPersistTaps="handled">
            <View style={styles.maxWidth}>{children}</View>
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, inner]}>
            <View style={[styles.maxWidth, { flex: 1 }]}>{children}</View>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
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

/* ---------- Type ---------- */

export function Title({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.title, style]}>{children}</Text>;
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

export function Small({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.small, style]}>{children}</Text>;
}

/* ---------- Surfaces ---------- */

export function Card({
  children,
  onPress,
  style,
  tone = 'paper',
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  tone?: 'paper' | 'moss' | 'saddle' | 'rose' | 'forest';
}) {
  const toneStyle = {
    paper: null,
    moss: { backgroundColor: colors.moss, borderColor: colors.moss },
    saddle: { backgroundColor: colors.saddleSoft, borderColor: colors.saddleSoft },
    rose: { backgroundColor: colors.roseSoft, borderColor: colors.roseSoft },
    forest: { backgroundColor: colors.forest, borderColor: colors.forest },
  }[tone];
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, toneStyle, style, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, toneStyle, style]}>{children}</View>;
}

export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
  children: React.ReactNode;
}) {
  return (
    <View style={{ marginBottom: space.xl }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
        <Eyebrow>{title}</Eyebrow>
        {action && (
          <Pressable onPress={action.onPress} hitSlop={10}>
            <Text style={styles.link}>{action.label}</Text>
          </Pressable>
        )}
      </Row>
      {children}
    </View>
  );
}

export function ListItem({
  title,
  subtitle,
  left,
  right,
  onPress,
  last,
}: {
  title: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.listItem, !last && styles.listDivider, pressed && { opacity: 0.7 }]}
    >
      {left}
      <View style={{ flex: 1 }}>
        <Text style={styles.listTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.small}>{subtitle}</Text>}
      </View>
      {right ?? (onPress ? <Icon name="chevron-right" color={colors.faint} /> : null)}
    </Pressable>
  );
}

export function KeyValue({ label, value, last }: { label: string; value?: string; last?: boolean }) {
  return (
    <View style={[styles.kv, !last && styles.listDivider]}>
      <Text style={styles.kvLabel}>{label}</Text>
      <Text style={[styles.kvValue, !value && { color: colors.faint }]}>{value || '—'}</Text>
    </View>
  );
}

export function Empty({ icon = 'feather', text }: { icon?: IconName; text: string }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={22} color={colors.faint} />
      <Body muted style={{ textAlign: 'center' }}>
        {text}
      </Body>
    </View>
  );
}

/* ---------- Controls ---------- */

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  small,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const v = {
    primary: { bg: colors.forest, fg: colors.cream, border: colors.forest },
    secondary: { bg: 'transparent', fg: colors.forest, border: colors.stone },
    ghost: { bg: 'transparent', fg: colors.saddle, border: 'transparent' },
    danger: { bg: 'transparent', fg: colors.rose, border: colors.roseSoft },
  }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: v.bg, borderColor: v.border },
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.8 },
        style,
      ]}
    >
      {icon && <Icon name={icon} size={small ? 14 : 16} color={v.fg} />}
      <Text style={[styles.buttonText, small && { fontSize: 13 }, { color: v.fg }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  name,
  onPress,
  color = colors.forest,
  label,
}: {
  name: IconName;
  onPress: () => void;
  color?: string;
  label?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]}
    >
      <Icon name={name} size={20} color={color} />
    </Pressable>
  );
}

export function Field({ label, hint, multiline, style, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.faint}
        multiline={multiline}
        style={[styles.input, multiline && { minHeight: 88, textAlignVertical: 'top' }, style]}
        accessibilityLabel={label}
        {...props}
      />
      {!!hint && <Small style={{ marginTop: 4 }}>{hint}</Small>}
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
      accessibilityLabel={label}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          borderWidth: 1.5,
          borderColor: value ? colors.forest : colors.taupe,
          backgroundColor: value ? colors.forest : colors.paper,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {value && <Feather name="check" size={15} color={colors.cream} />}
      </View>
      <Text style={styles.listTitle}>{label}</Text>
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
      <Text style={styles.fieldLabel}>{label}</Text>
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
    <Row style={{ justifyContent: 'space-between', marginBottom: space.md }}>
      <Pressable
        style={{ flex: 1 }}
        onPress={() => onChange(!value)}
        accessibilityRole="switch"
        accessibilityState={{ checked: value }}
      >
        <Text style={styles.listTitle}>{label}</Text>
        {!!hint && <Small>{hint}</Small>}
      </Pressable>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.forest, false: colors.stone }}
        thumbColor={colors.paper}
        // On the web the "on" knob has its own colour (teal by default).
        {...(Platform.OS === 'web' ? ({ activeThumbColor: colors.paper } as object) : null)}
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
    <View style={{ marginBottom: space.md }}>
      {label && <Text style={styles.fieldLabel}>{label}</Text>}
      <View style={styles.chipWrap}>
        {options.map((o) => (
          <Chip key={o} label={o} active={o === value} onPress={() => onChange(o)} />
        ))}
      </View>
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && { color: colors.linen }]}>{label}</Text>
    </Pressable>
  );
}

export function Pill({
  label,
  tone = 'oat',
  icon,
}: {
  label: string;
  tone?: 'oat' | 'moss' | 'rose' | 'saddle' | 'forest';
  icon?: IconName;
}) {
  const t = {
    oat: { bg: colors.oat, fg: colors.ink },
    moss: { bg: colors.moss, fg: colors.forest },
    rose: { bg: colors.roseSoft, fg: colors.rose },
    saddle: { bg: colors.saddleSoft, fg: colors.saddle },
    forest: { bg: colors.forest, fg: colors.cream },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }]}>
      {icon && <Icon name={icon} size={11} color={t.fg} />}
      <Text style={[styles.pillText, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

/** Steps a date a day (or week) at a time — simple and works the same on every platform. */
export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Row style={styles.dateField} gap={0}>
        <IconButton name="chevrons-left" onPress={() => onChange(addDays(value, -7))} />
        <IconButton name="chevron-left" onPress={() => onChange(addDays(value, -1))} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.listTitle}>{formatDate(value, { year: true })}</Text>
          <Small>{relativeDay(value)}</Small>
        </View>
        <IconButton name="chevron-right" onPress={() => onChange(addDays(value, 1))} />
        <IconButton name="chevrons-right" onPress={() => onChange(addDays(value, 7))} />
      </Row>
    </View>
  );
}

/* ---------- Horse avatar ---------- */

export function HorseAvatar({ name, colour, photo, size = 48 }: { name: string; colour: string; photo?: string; size?: number }) {
  const bg = coatColour(colour);
  const light = ['#A8A49C', '#C2A36B', '#D3B370', '#E7DCC2'].includes(bg);
  if (photo) {
    return <Image source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}>
      <Text style={{ fontFamily: fonts.serif, fontSize: size * 0.48, color: light ? colors.ink : colors.linen }}>
        {name.slice(0, 1).toUpperCase()}
      </Text>
    </View>
  );
}

export function PersonAvatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('');
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.oat }]}>
      <Text style={{ fontFamily: fonts.sansBold, fontSize: size * 0.34, color: colors.forestSoft }}>{initials}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.linen },
  padded: { padding: space.lg },
  scrollEnd: { paddingBottom: space.xxl * 2 },
  maxWidth: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  title: { fontFamily: fonts.serif, fontSize: 30, color: colors.ink, lineHeight: 38 },
  heading: { fontFamily: fonts.serif, fontSize: 20, color: colors.ink, lineHeight: 27 },
  eyebrow: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    color: colors.saddle,
  },
  body: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.ink },
  small: { fontFamily: fonts.sans, fontSize: 12.5, lineHeight: 18, color: colors.muted },
  link: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.saddle },
  card: {
    backgroundColor: colors.paper,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.stone,
    padding: space.lg,
  },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  listDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.stone },
  listTitle: { fontFamily: fonts.sansMedium, fontSize: 14, color: colors.ink },
  kv: { flexDirection: 'row', paddingVertical: 10, gap: space.md },
  kvLabel: { fontFamily: fonts.sans, fontSize: 14, color: colors.muted, width: 120 },
  kvValue: { fontFamily: fonts.sansMedium, fontSize: 14, color: colors.ink, flex: 1 },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl, paddingHorizontal: space.lg },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: 13,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  buttonSmall: { paddingVertical: 7, paddingHorizontal: space.md },
  buttonText: { fontFamily: fonts.sansBold, fontSize: 14, letterSpacing: 0.3 },
  iconButton: { padding: 8 },
  fieldLabel: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.muted, marginBottom: 6 },
  input: {
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.stone,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    paddingVertical: 11,
  },
  dateField: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.stone,
    borderRadius: radius.sm,
    paddingVertical: 2,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.stone,
    backgroundColor: colors.paper,
  },
  chipActive: { backgroundColor: colors.forest, borderColor: colors.forest },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.ink },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  pillText: { fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 0.3 },
  avatar: { alignItems: 'center', justifyContent: 'center' },
});

type ConfirmRequest = { message: string; onYes: () => void; yesLabel: string };
let showConfirm: ((r: ConfirmRequest) => void) | undefined;

/** Ask before doing something that can't be undone. Native alert in the apps, an in-app dialog on the web. */
export function confirm(message: string, onYes: () => void, yesLabel = 'Delete') {
  if (Platform.OS === 'web') {
    if (showConfirm) showConfirm({ message, onYes, yesLabel });
    else onYes();
    return;
  }
  Alert.alert(message, undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: yesLabel, style: 'destructive', onPress: onYes },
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
  return (
    <Modal transparent visible animationType="fade" onRequestClose={close}>
      <Pressable
        onPress={close}
        style={{
          flex: 1,
          backgroundColor: 'rgba(27,53,38,0.45)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: space.xl,
        }}
      >
        <Pressable style={[styles.card, { width: '100%', maxWidth: 380, padding: space.xl }]}>
          <Heading>{req.message}</Heading>
          <Row style={{ marginTop: space.xl, justifyContent: 'flex-end' }}>
            <Button small variant="secondary" label="Cancel" onPress={close} />
            <Button
              small
              label={req.yesLabel}
              onPress={() => {
                close();
                req.onYes();
              }}
            />
          </Row>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** A drop-down: shows the chosen option, and opens a list to pick from. */
export function Select({
  label,
  value,
  options,
  onChange,
  placeholder = 'Choose…',
}: {
  label: string;
  value: string | undefined;
  options: string[];
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ?? placeholder}`}
        style={[styles.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
      >
        <Text style={{ fontFamily: fonts.sans, fontSize: 15, color: value ? colors.ink : colors.faint }}>
          {value ?? placeholder}
        </Text>
        <Icon name="chevron-down" size={18} color={colors.muted} />
      </Pressable>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(27,53,38,0.45)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: space.xl,
          }}
        >
          <Pressable style={[styles.card, { width: '100%', maxWidth: 380, paddingVertical: space.sm }]}>
            <Text style={[styles.fieldLabel, { marginHorizontal: space.lg, marginTop: space.sm }]}>{label}</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {options.map((o) => (
                <Pressable
                  key={o}
                  onPress={() => {
                    setOpen(false);
                    onChange(o);
                  }}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 14,
                    paddingHorizontal: space.lg,
                    backgroundColor: pressed ? colors.oat : 'transparent',
                  })}
                >
                  <Text style={{ fontFamily: o === value ? fonts.sansBold : fonts.sans, fontSize: 15, color: colors.ink }}>
                    {o}
                  </Text>
                  {o === value && <Icon name="check" size={16} color={colors.forest} />}
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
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
  return (
    <View style={{ marginBottom: space.md, justifyContent: 'center' }}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        accessibilityLabel={placeholder}
        autoCorrect={false}
        style={{
          paddingVertical: 12,
          paddingLeft: 40,
          paddingRight: 14,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.stone,
          backgroundColor: colors.white,
          fontFamily: fonts.sans,
          fontSize: 15,
          color: colors.ink,
        }}
      />
      <View style={{ position: 'absolute', left: 14 }} pointerEvents="none">
        <Feather name="search" size={17} color={colors.faint} />
      </View>
    </View>
  );
}

/** Whether a horse's name (or its owner's) matches a search. Empty searches match everything. */
export function matches(q: string, ...texts: (string | undefined)[]): boolean {
  const s = q.trim().toLowerCase();
  return !s || texts.some((t) => t?.toLowerCase().includes(s));
}
