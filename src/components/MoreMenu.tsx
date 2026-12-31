import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { colors, fonts, radius } from '@/theme';

import { type Press, eased } from './press';
import { Sheet } from './Sheet';
import { Button, type ButtonVariant, Icon, type IconName, Small } from './ui';

export type MenuItem = { icon: IconName; label: string; hint?: string; onPress: () => void; danger?: boolean };

/** The "…" button: things that can be done but aren't what most people are here for, one tap away instead of in the way. */
export function MoreMenu({
  title,
  items,
  label = 'More options',
}: {
  title: string;
  items: (MenuItem | false | null | undefined)[];
  /** What a screen reader calls the button. */
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const list = items.filter(Boolean) as MenuItem[];
  if (!list.length) return null;
  const choose = (item: MenuItem) => {
    setOpen(false);
    // An iPhone won't open one pop-up while another is still closing.
    setTimeout(item.onPress, Platform.OS === 'ios' ? 350 : 0);
  };
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={4}
        style={({ pressed, hovered }: Press) => [
          {
            width: 40,
            height: 40,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: colors.stone,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: hovered ? colors.white : colors.paper,
          },
          eased,
          pressed && { opacity: 0.6 },
        ]}
      >
        <Icon name="more-horizontal" size={18} color={colors.forest} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={title} maxWidth={400}>
        <MenuList items={list} onChoose={choose} />
      </Sheet>
    </>
  );
}

/** A button with words on it that opens a list of things to do: "Add" on the diary. With only one thing, it just does it. */
export function MenuButton({
  label,
  icon,
  title,
  note,
  items,
  variant,
}: {
  label: string;
  icon?: IconName;
  title: string;
  note?: string;
  items: (MenuItem | false | null | undefined)[];
  variant?: ButtonVariant;
}) {
  const [open, setOpen] = useState(false);
  const list = items.filter(Boolean) as MenuItem[];
  if (!list.length) return null;
  return (
    <>
      <Button
        small
        variant={variant}
        icon={icon}
        label={label}
        onPress={() => (list.length === 1 ? list[0].onPress() : setOpen(true))}
      />
      <Sheet visible={open} onClose={() => setOpen(false)} title={title} note={note} maxWidth={400}>
        <MenuList
          items={list}
          onChoose={(item) => {
            setOpen(false);
            setTimeout(item.onPress, Platform.OS === 'ios' ? 350 : 0);
          }}
        />
      </Sheet>
    </>
  );
}

/** A plain list of things to do, each with its icon. */
export function MenuList({ items, onChoose }: { items: MenuItem[]; onChoose: (item: MenuItem) => void }) {
  return (
    <View style={{ gap: 2 }}>
      {items.map((m) => (
        <Pressable
          key={m.label}
          onPress={() => onChoose(m)}
          accessibilityRole="button"
          accessibilityLabel={m.hint ? `${m.label}. ${m.hint}` : m.label}
          style={({ pressed, hovered }: Press) => [
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              minHeight: 52,
              paddingVertical: 8,
              paddingHorizontal: 12,
              marginHorizontal: -12,
              borderRadius: radius.sm,
            },
            eased,
            hovered && { backgroundColor: colors.linen },
            pressed && { backgroundColor: colors.oat },
          ]}
        >
          <Icon name={m.icon} size={18} color={m.danger ? colors.rose : colors.forest} />
          <View style={{ flex: 1 }}>
            <Text
              style={{ fontFamily: fonts.sansMedium, fontSize: 15.5, lineHeight: 21, color: m.danger ? colors.rose : colors.ink }}
            >
              {m.label}
            </Text>
            {!!m.hint && <Small>{m.hint}</Small>}
          </View>
        </Pressable>
      ))}
    </View>
  );
}
