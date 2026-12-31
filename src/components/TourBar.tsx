import { type Href, router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';

import { useStore } from '@/data/store';
import type { Role } from '@/data/types';
import { homeFor } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

import { type Press, eased } from './press';
import { Sheet } from './Sheet';
import { Button, Icon, IconBadge, type IconName, Row, Small, Strong } from './ui';

/** The three sides of a yard, for trying the app out: on the welcome page, and to swap between while looking round. */
export const VIEWS: { role: Role; icon: IconName; title: string; about: string }[] = [
  { role: 'yard', icon: 'sun', title: 'Yard owner', about: 'The day at a glance, requests, the diary and invoicing' },
  { role: 'staff', icon: 'check-square', title: 'Yard staff', about: 'What each horse needs today, ticked off as it’s done' },
  { role: 'owner', icon: 'horse', title: 'Horse owner', about: 'Their horse’s records, requests, lessons and bills' },
];

/** Goes in as someone at the sample yard, landing on their home page with nothing of the last person's behind it. */
export function useLookRound() {
  const { tour } = useStore();
  return (as: Role) => {
    if (router.canDismiss()) router.dismissAll();
    tour.start(as);
    router.replace(homeFor(as));
  };
}

/** Sits above the bottom bar while someone looks round the sample yard: who they're seeing it as, and the way to their own. */
export function TourBar() {
  const { tour, me } = useStore();
  const look = useLookRound();
  const [open, setOpen] = useState(false);
  const { width } = useWindowDimensions();
  if (!tour.on || !me) return null;
  const now = VIEWS.find((v) => v.role === me.role)!;
  const leave = (to: Href) => {
    setOpen(false);
    if (router.canDismiss()) router.dismissAll();
    tour.end();
    // The sign-up page sends anyone signed in to their yard, so let the sample go first.
    setTimeout(() => router.replace(to), 0);
  };
  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.forest,
          paddingLeft: space.lg,
          paddingRight: 6,
          minHeight: 46,
        }}
      >
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Sample yard, seen as a ${now.title.toLowerCase()}. See it as someone else`}
          style={({ pressed }: Press) => [
            { flex: 1, maxWidth: 420, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46 },
            pressed && { opacity: 0.7 },
          ]}
        >
          <Icon name="eye" size={16} color={colors.cream} />
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.sans, fontSize: 13.5, color: colors.cream }}>
            {width < 360 ? 'As a ' : 'Sample yard as '}
            <Text style={{ fontFamily: fonts.sansBold }}>{now.title.toLowerCase()}</Text>
          </Text>
          <Icon name="chevron-up" size={16} color={colors.cream} />
        </Pressable>
        <Button small variant="cream" label="Get started" onPress={() => leave('/signup')} style={{ minHeight: 34 }} />
      </View>
      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        title="See the yard as…"
        note="Swap sides to see how a request, a lesson or an invoice looks to everyone."
        footer={
          <Row gap={10}>
            <Button variant="secondary" label="Leave" onPress={() => leave('/')} style={{ flex: 1, paddingHorizontal: 12 }} />
            <Button label="Get started" onPress={() => leave('/signup')} style={{ flex: 1, paddingHorizontal: 12 }} />
          </Row>
        }
      >
        <ViewChoices
          value={me.role}
          onChoose={(r) => {
            setOpen(false);
            look(r);
          }}
        />
        <Small style={{ marginTop: space.sm, textAlign: 'center' }}>
          Everything here is made up, and nothing you do is kept.
        </Small>
      </Sheet>
    </>
  );
}

/** The three sides of the yard to choose from: a list, or side by side where there's room for that. */
export function ViewChoices({ value, onChoose, across }: { value?: Role; onChoose: (role: Role) => void; across?: boolean }) {
  return (
    <View style={{ flexDirection: across ? 'row' : 'column', gap: across ? 14 : 10 }}>
      {VIEWS.map((v) => {
        const on = v.role === value;
        return (
          <Pressable
            key={v.role}
            onPress={() => onChoose(v.role)}
            accessibilityRole="button"
            accessibilityLabel={`${v.title}: ${v.about}`}
            style={({ pressed, hovered }: Press) => [
              {
                flex: across ? 1 : undefined,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                padding: across ? 18 : 14,
                borderRadius: radius.sm,
                borderWidth: 1.5,
                borderColor: on ? colors.forest : colors.line,
                backgroundColor: on ? colors.moss : colors.paper,
              },
              eased,
              hovered && !on && { borderColor: colors.taupe },
              pressed && { opacity: 0.75 },
            ]}
          >
            <IconBadge name={v.icon} tone={on ? 'forest' : 'moss'} size={42} />
            <View style={{ flex: 1 }}>
              <Strong>{v.title}</Strong>
              <Small>{v.about}</Small>
            </View>
            <Icon name={on ? 'check' : 'chevron-right'} color={on ? colors.forest : colors.faint} />
          </Pressable>
        );
      })}
    </View>
  );
}
