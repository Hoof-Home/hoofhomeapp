import React from 'react';
import { Image, Text, View } from 'react-native';

import { colors, fonts, lining, radius, tabular } from '@/theme';

import { Doorway } from './Hall';
import { Card, HorseAvatar, Icon, type IconName, Row, Small, Strong, styles } from './ui';

/**
 * What the app looks like, for the welcome page: the start of a made-up day, drawn with the app's own pieces and seen
 * through a stable-door arch like the one in the logo. It's only a picture: nothing in it can be tapped.
 */
export function Preview({ width = 340 }: { width?: number }) {
  return (
    <View aria-hidden pointerEvents="none">
      <Doorway width={width}>
        <View style={{ alignItems: 'center', paddingTop: 42, paddingBottom: 24, paddingHorizontal: 30 }}>
          <Image source={require('../../assets/mark-cream.png')} style={{ width: 34, height: 34 }} resizeMode="contain" />
          <Text style={{ fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 17, color: colors.brassPale, marginTop: 14 }}>
            Willowbrook Farm
          </Text>
          <Text
            numberOfLines={1}
            style={[{ fontFamily: fonts.serif, fontSize: width < 310 ? 21.5 : 25, lineHeight: 34, color: colors.cream }, lining]}
          >
            Good morning, <Text style={{ fontFamily: fonts.serifItalic }}>Harriet</Text>
          </Text>
          <Text
            style={{
              fontFamily: fonts.sans,
              fontSize: 13,
              lineHeight: 19,
              color: colors.cream,
              opacity: 0.86,
              textAlign: 'center',
              marginTop: 3,
              maxWidth: 250,
            }}
          >
            One thing needs you. Next in the diary: Farrier at 09:30.
          </Text>
          <Row gap={0} style={{ marginTop: 18, alignSelf: 'stretch', justifyContent: 'space-evenly' }}>
            <Way icon="extras" label="Log an extra" />
            <Way icon="send" label="Message all" />
            <Way icon="megaphone" label="Post a notice" />
          </Row>
        </View>

        <View style={{ backgroundColor: colors.linen, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 22 }}>
          <Heading>Waiting for you</Heading>
          <Card style={{ padding: 14, marginTop: 8, marginBottom: 18 }}>
            <Row gap={12}>
              <HorseAvatar name="Pip" colour="Grey" size={42} />
              <View style={{ flex: 1 }}>
                <Strong>Can Pip stay in today?</Strong>
                <Small>From Olivia Bennett</Small>
              </View>
            </Row>
            <Row gap={8} style={{ marginTop: 12 }}>
              <Pretend label="Accept" icon="check" filled />
              <Pretend label="Can’t do it" />
            </Row>
          </Card>

          <Heading>In the diary today</Heading>
          <View style={{ marginTop: 6 }}>
            <Line icon="farrier" title="Farrier · Bramble" sub="Dan Hughes" at="09:30" />
            <Line icon="lesson" title="Jumping lesson" sub="Sophie · Duchess" at="11:00" last />
          </View>
        </View>
      </Doorway>
    </View>
  );
}

function Heading({ children }: { children: string }) {
  return <Text style={[{ fontFamily: fonts.serif, fontSize: 18, lineHeight: 25, color: colors.ink }, lining]}>{children}</Text>;
}

/** One of the round shortcuts under the greeting. */
function Way({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: 21,
          borderWidth: 1,
          borderColor: 'rgba(216, 193, 153, 0.6)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={19} color={colors.cream} />
      </View>
      <Text style={{ fontFamily: fonts.sansMedium, fontSize: 11, lineHeight: 15, color: colors.cream }}>{label}</Text>
    </View>
  );
}

/** Looks like a button. */
function Pretend({ label, icon, filled }: { label: string; icon?: IconName; filled?: boolean }) {
  return (
    <View
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        height: 36,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: colors.forest,
        backgroundColor: filled ? colors.forest : colors.paper,
      }}
    >
      {icon && <Icon name={icon} size={16} color={colors.cream} />}
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 13, color: filled ? colors.cream : colors.forest }}>{label}</Text>
    </View>
  );
}

function Line({ icon, title, sub, at, last }: { icon: IconName; title: string; sub: string; at: string; last?: boolean }) {
  return (
    <Row gap={12} style={{ paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: last ? 1 : 0, borderColor: colors.line }}>
      <Text style={[{ fontFamily: fonts.serif, fontSize: 17, lineHeight: 23, width: 48, color: colors.ink }, tabular]}>{at}</Text>
      <View style={{ flex: 1 }}>
        <Text style={[styles.listTitle, { fontSize: 14, lineHeight: 19 }]}>{title}</Text>
        <Small style={{ fontSize: 12, lineHeight: 16 }}>{sub}</Small>
      </View>
      <Icon name={icon} size={20} color={colors.forest} />
    </Row>
  );
}
