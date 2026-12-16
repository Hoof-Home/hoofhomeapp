import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, Row, Section, Small, Spacer } from '@/components/ui';
import { pickImage } from '@/data/images';
import { useStore } from '@/data/store';
import { BRAND_COLOURS, colors, fonts, space } from '@/theme';
import { StoredImage } from '@/components/StoredImage';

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
    const uri = await pickImage('library');
    if (!uri) return;
    if (uri.length > 1_500_000) return setProblem('That picture is too big. Try a smaller logo file (under about 1 MB).');
    setBrand({ logo: uri });
  };

  return (
    <Section title="Branding">
      <Small style={{ marginBottom: space.md }}>
        Your logo and colour show at the top of every page for everyone at {db.yard.name}.
      </Small>
      <Card>
        <Row style={{ alignItems: 'center' }} gap={space.md}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 12,
              backgroundColor: colors.oat,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            {brand.logo ? (
              <StoredImage
                uri={brand.logo}
                style={{ width: 64, height: 64 }}
                resizeMode="contain"
                accessibilityLabel="Your logo"
              />
            ) : (
              <Text style={{ fontFamily: fonts.sansMedium, fontSize: 11, color: colors.faint }}>No logo</Text>
            )}
          </View>
          <View style={{ flex: 1, gap: space.sm }}>
            <Button small icon="upload" label={brand.logo ? 'Change logo' : 'Upload logo'} onPress={upload} />
            {!!brand.logo && <Button small variant="ghost" label="Remove logo" onPress={() => setBrand({ logo: undefined })} />}
          </View>
        </Row>
        {!!problem && <Small style={{ marginTop: space.sm, color: colors.rose }}>{problem}</Small>}
        <Small style={{ marginTop: space.sm }}>A square logo works best, PNG or JPG.</Small>
      </Card>
      <Spacer h={space.md} />
      <Card>
        <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink, marginBottom: space.sm }}>App colour</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          {BRAND_COLOURS.map((c) => {
            const on = c.hex.toLowerCase() === current.toLowerCase();
            return (
              <Pressable
                key={c.hex}
                onPress={() => setBrand({ colour: c.hex === BRAND_COLOURS[0].hex ? undefined : c.hex })}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={c.name}
                style={{ alignItems: 'center', width: 64 }}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: c.hex,
                    borderWidth: on ? 3 : 0,
                    borderColor: colors.saddle,
                  }}
                />
                <Text
                  style={{
                    marginTop: 4,
                    fontFamily: on ? fonts.sansBold : fonts.sans,
                    fontSize: 11,
                    color: colors.ink,
                    textAlign: 'center',
                  }}
                >
                  {c.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Small style={{ marginTop: space.md }}>Buttons, ticks and highlights change to your colour straight away.</Small>
      </Card>
    </Section>
  );
}
