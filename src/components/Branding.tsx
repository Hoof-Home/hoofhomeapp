import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { LOGO, pickImage } from '@/data/images';
import { useStore } from '@/data/store';
import { BRAND_COLOURS, colors, fonts, radius, space } from '@/theme';

import { type Press, eased, pressedStyle } from './press';
import { StoredImage } from './StoredImage';
import { toast } from './Toast';
import { Button, Card, Icon, Row, Section, Small } from './ui';

/** The yard's own logo and app colour. Everyone signed in to the yard sees them. */
export function Branding() {
  const { db, mutate } = useStore();
  const brand = db.yard.brand ?? {};
  const current = brand.colour ?? BRAND_COLOURS[0].hex;
  const [problem, setProblem] = useState('');

  const setBrand = (patch: { logo?: string; colour?: string }) =>
    mutate((d) => {
      const next = { ...d.yard.brand, ...patch };
      d.yard.brand = next.logo || next.colour ? next : undefined;
    });

  const upload = async () => {
    setProblem('');
    const uri = await pickImage('library', LOGO);
    if (!uri) return;
    if (uri.length > 1_500_000) return setProblem('That picture is too big. Try a smaller logo file (under about 1 MB).');
    setBrand({ logo: uri });
    toast('That’s your logo at the top of every page');
  };
  const removeLogo = () => {
    const { logo } = brand;
    setBrand({ logo: undefined });
    toast('Logo removed', { undo: () => setBrand({ logo }) });
  };

  return (
    <>
      <Section title="Your logo" note={`At the top of every page, for everyone at ${db.yard.name}.`}>
        <Card>
          <Row gap={space.lg}>
            <View
              style={{
                width: 76,
                height: 76,
                borderRadius: radius.sm,
                borderWidth: brand.logo ? 1 : 1.5,
                borderStyle: brand.logo ? 'solid' : 'dashed',
                borderColor: brand.logo ? colors.oat : colors.taupe,
                backgroundColor: colors.linen,
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              {brand.logo ? (
                <StoredImage
                  uri={brand.logo}
                  style={{ width: 74, height: 74 }}
                  resizeMode="contain"
                  accessibilityLabel="Your logo"
                />
              ) : (
                <Icon name="image" size={24} color={colors.taupe} />
              )}
            </View>
            <View style={{ flex: 1, alignItems: 'flex-start', gap: space.sm }}>
              <Button small icon="upload" label={brand.logo ? 'Change your logo' : 'Add your logo'} onPress={upload} />
              {brand.logo ? (
                <Button small variant="ghost" label="Remove it" onPress={removeLogo} />
              ) : (
                <Small>A square picture works best.</Small>
              )}
            </View>
          </Row>
          {!!problem && <Small style={{ marginTop: space.md, color: colors.rose }}>{problem}</Small>}
        </Card>
      </Section>
      <Section title="Your colour" note="Buttons, ticks and highlights change straight away.">
        <Card>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Your colour"
            style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg }}
          >
            {BRAND_COLOURS.map((c) => {
              const on = c.hex.toLowerCase() === current.toLowerCase();
              return (
                <Pressable
                  key={c.hex}
                  onPress={() => setBrand({ colour: c.hex === BRAND_COLOURS[0].hex ? undefined : c.hex })}
                  accessibilityRole="radio"
                  aria-checked={on}
                  accessibilityLabel={c.name}
                  style={({ pressed }: Press) => [
                    { alignItems: 'center', width: '33.33%', minWidth: 84, maxWidth: 110, flexGrow: 1, gap: 6 },
                    eased,
                    pressed && pressedStyle,
                  ]}
                >
                  {/* A ring round the chosen one, with the card showing between. */}
                  <View
                    style={{
                      padding: 3,
                      borderRadius: 29,
                      borderWidth: 2,
                      borderColor: on ? c.hex : 'transparent',
                    }}
                  >
                    <View
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 23,
                        backgroundColor: c.hex,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {on && <Icon name="check" size={22} color={colors.cream} />}
                    </View>
                  </View>
                  <Text
                    style={{
                      fontFamily: on ? fonts.sansBold : fonts.sansMedium,
                      fontSize: 13,
                      color: on ? colors.ink : colors.muted,
                      textAlign: 'center',
                    }}
                  >
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
      </Section>
    </>
  );
}
