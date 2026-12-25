import React from 'react';
import { Image, Text, View } from 'react-native';

import { MONTHS_LONG } from '@/data/util';
import { colors, fonts, lining, radius, tabular } from '@/theme';

import { Card, HorseAvatar, Icon, IconBadge, type IconName, Row, Small, Strong, styles } from './ui';

/**
 * What the app looks like, for the welcome page: the start of a made-up day, drawn with the app's own pieces and seen
 * through a stable-door arch like the one in the logo. It's only a picture: nothing in it can be tapped.
 */
export function Preview({ width = 340 }: { width?: number }) {
  const month = MONTHS_LONG[new Date().getMonth()];
  return (
    <View
      aria-hidden
      pointerEvents="none"
      style={{
        // A fine line round the arch, as in the logo. It's open at the bottom, where the arch runs into the page.
        width: width + 18,
        paddingTop: 8,
        paddingHorizontal: 8,
        borderWidth: 1.5,
        borderBottomWidth: 0,
        borderColor: 'rgba(245, 231, 214, 0.42)',
        borderTopLeftRadius: (width + 18) / 2,
        borderTopRightRadius: (width + 18) / 2,
      }}
    >
      <View
        style={{
          borderTopLeftRadius: width / 2,
          borderTopRightRadius: width / 2,
          backgroundColor: colors.linen,
          overflow: 'hidden',
          paddingTop: 38,
          paddingBottom: 24,
          paddingHorizontal: 16,
          gap: 10,
        }}
      >
        <View style={{ alignItems: 'center', marginBottom: 6 }}>
          <Image source={require('../../assets/mark-forest.png')} style={{ width: 38, height: 38 }} resizeMode="contain" />
          <Text style={[{ fontFamily: fonts.serif, fontSize: 23, lineHeight: 31, color: colors.ink, marginTop: 10 }, lining]}>
            Good morning, Harriet
          </Text>
          <Small>Willowbrook Farm</Small>
        </View>

        <Row gap={8}>
          <Count n="4" label="Horses" icon="heart" />
          <Count n="1" label="Vet care" icon="plus-circle" rose />
          <Count n="3" label="To do" icon="check-square" />
        </Row>

        <Card style={{ padding: 14 }}>
          <Row gap={11}>
            <HorseAvatar name="Pip" colour="Grey" size={38} />
            <View style={{ flex: 1 }}>
              <Strong>Can Pip stay in today?</Strong>
              <Small>From Olivia Bennett · Top Barn</Small>
            </View>
          </Row>
          <Row gap={8} style={{ marginTop: 12 }}>
            <Pretend label="Accept" icon="check" filled />
            <Pretend label="Can’t do it" />
          </Row>
        </Card>

        <Card style={{ paddingVertical: 3 }}>
          <Line icon="tool" title="Farrier · Bramble" sub="Dan Hughes" at="09:30" />
          <Line icon="user-check" title="Lesson · Duchess" sub="Sophie Lane, indoor arena" at="11:00" />
          <Line icon="credit-card" title={`${month} invoices sent`} sub="£1,392 to your horse owners" last />
        </Card>
      </View>
    </View>
  );
}

function Count({ n, label, icon, rose }: { n: string; label: string; icon: IconName; rose?: boolean }) {
  return (
    <View
      style={[
        styles.card,
        { flex: 1, padding: 11, borderRadius: radius.sm + 2 },
        rose && { backgroundColor: colors.roseSoft, borderColor: 'transparent', boxShadow: 'none' },
      ]}
    >
      <Row style={{ justifyContent: 'space-between' }}>
        <Text
          style={[{ fontFamily: fonts.serif, fontSize: 21, lineHeight: 26, color: rose ? colors.rose : colors.forest }, tabular]}
        >
          {n}
        </Text>
        <Icon name={icon} size={14} color={rose ? colors.rose : colors.taupe} />
      </Row>
      <Small style={{ fontSize: 12, lineHeight: 16 }}>{label}</Small>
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
        borderRadius: 18,
        borderWidth: 1,
        borderColor: filled ? colors.forest : colors.stone,
        backgroundColor: filled ? colors.forest : colors.paper,
      }}
    >
      {icon && <Icon name={icon} size={14} color={colors.cream} />}
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 13, color: filled ? colors.cream : colors.forest }}>{label}</Text>
    </View>
  );
}

function Line({ icon, title, sub, at, last }: { icon: IconName; title: string; sub: string; at?: string; last?: boolean }) {
  return (
    <>
      <Row gap={11} style={{ paddingVertical: 10 }}>
        <IconBadge name={icon} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.listTitle, { fontSize: 14, lineHeight: 19 }]}>{title}</Text>
          <Small style={{ fontSize: 12, lineHeight: 16 }}>{sub}</Small>
        </View>
        {!!at && <Text style={[{ fontFamily: fonts.sansBold, fontSize: 12.5, color: colors.ink }, tabular]}>{at}</Text>}
      </Row>
      {!last && <View style={styles.hairline} />}
    </>
  );
}
