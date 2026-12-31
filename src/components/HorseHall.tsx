import { router } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { useMe, useStore } from '@/data/store';
import type { Horse } from '@/data/types';
import { ageFrom, horseBarn } from '@/data/util';
import { colors, fonts, lining, space } from '@/theme';

import { Arches } from './Hall';
import { type Press, eased } from './press';
import { HorseAvatar, Icon, Row, type Tile, Tiles, level } from './ui';
import { useWide } from './useWide';

/**
 * The top of a horse's page, on the dark green: its portrait in a brass frame, its name, whose it is and where it lives, and
 * the few things most often done with it.
 */
export function HorseHall({
  horse,
  onPhoto,
  tiles,
}: {
  horse: Horse;
  /** Adds or changes the photo, for those who can. */
  onPhoto?: () => void;
  tiles: (Tile | false | null | undefined | '')[];
}) {
  const { db } = useStore();
  const me = useMe();
  const wide = useWide();
  const owner = db.users.find((u) => u.id === horse.ownerId);
  const stable = db.stables.find((s) => s.id === horse.stableId);
  const about = [
    horse.yearOfBirth ? `${ageFrom(horse.yearOfBirth)} years` : '',
    horse.heightHands && `${horse.heightHands}hh`,
    [horse.colour.toLowerCase(), horse.sex.toLowerCase()].filter(Boolean).join(' '),
  ];
  const home = [`${horse.livery} livery`, stable?.name ?? horseBarn(db, horse)];
  const small = [{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.cream, opacity: 0.88 }, lining];
  const big = wide ? 46 : horse.name.length > 11 ? 28 : 35;
  const portrait = <HorseAvatar framed name={horse.name} colour={horse.colour} photo={horse.photo} size={wide ? 196 : 134} />;
  const shortcuts = tiles.some(Boolean) && (
    <View style={{ marginTop: wide ? 26 : 24 }}>
      <Tiles dark items={tiles} />
    </View>
  );
  return (
    <View
      style={{
        backgroundColor: colors.forest,
        paddingHorizontal: wide ? 40 : space.lg,
        paddingTop: wide ? 6 : 8,
        paddingBottom: wide ? 40 : 24,
        overflow: 'hidden',
      }}
    >
      {wide ? (
        <Arches width={280} height={300} style={{ right: 48 }} />
      ) : (
        <Arches width={250} strength={0.18} style={{ right: -120 }} />
      )}
      <View style={{ width: '100%', maxWidth: wide ? 1080 : 760, alignSelf: wide ? 'flex-start' : 'center' }}>
        <Row gap={wide ? 40 : 20}>
          {onPhoto ? (
            <Pressable
              onPress={onPhoto}
              accessibilityRole="button"
              accessibilityLabel={horse.photo ? 'Change the photo' : 'Add a photo'}
              style={({ pressed }) => pressed && { opacity: 0.8 }}
            >
              {portrait}
              <View
                style={{
                  position: 'absolute',
                  right: -5,
                  bottom: -5,
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  borderWidth: 3,
                  borderColor: colors.forest,
                  backgroundColor: colors.cream,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="camera" size={15} color={colors.forest} />
              </View>
            </Pressable>
          ) : (
            portrait
          )}
          <View style={{ flex: 1 }}>
            <Text
              accessibilityRole="header"
              {...level(1)}
              style={[{ fontFamily: fonts.serif, fontSize: big, lineHeight: big * 1.22, color: colors.cream }, lining]}
            >
              {horse.name}
            </Text>
            {!!horse.stableName && (
              <Text
                style={{
                  fontFamily: fonts.serifItalic,
                  fontSize: wide ? 20 : 16.5,
                  lineHeight: wide ? 28 : 23,
                  color: colors.brassPale,
                }}
              >
                {horse.stableName}
              </Text>
            )}
            <Text style={[...small, { marginTop: 7 }]}>{about.filter(Boolean).join(' · ')}</Text>
            <Text style={small}>{home.filter(Boolean).join(' · ')}</Text>
            {me.role !== 'owner' && owner && owner.id !== me.id && (
              <Pressable
                onPress={() => router.push(`/client/${owner.id}`)}
                accessibilityRole="link"
                hitSlop={8}
                style={({ pressed, hovered }: Press) => [
                  { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, minHeight: 30, marginTop: 1 },
                  eased,
                  (pressed || hovered) && { opacity: 0.7 },
                ]}
              >
                <Icon name="user" size={16} color={colors.brassPale} />
                <View style={{ borderBottomWidth: 1, borderBottomColor: colors.brass }}>
                  <Text style={{ fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 19, color: colors.cream }}>
                    {owner.name}
                  </Text>
                </View>
              </Pressable>
            )}
            {wide && shortcuts}
          </View>
        </Row>
        {!wide && shortcuts}
      </View>
    </View>
  );
}
