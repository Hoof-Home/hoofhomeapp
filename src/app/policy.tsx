import { Stack, router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { Button, Heading, Screen, Small, Spacer } from '@/components/ui';
import { PRIVACY, PolicyBlock, TERMS } from '@/data/policies';
import { colors, fonts, space } from '@/theme';

/** The privacy policy (/policy?doc=privacy) and terms of use (/policy?doc=terms). Open to everyone, signed in or not. */
export default function PolicyScreen() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const p = doc === 'terms' ? TERMS : PRIVACY;
  const other = p === TERMS ? { label: 'Privacy & cookies', doc: 'privacy' } : { label: 'Terms of use', doc: 'terms' };
  return (
    <>
      <Stack.Screen options={{ title: p.title }} />
      <Screen>
        <Small>Last updated {p.updated}</Small>
        <Spacer h={space.md} />
        <Blocks blocks={p.intro} />
        {p.sections.map((s) => (
          <View key={s.heading} style={{ marginTop: space.xl }}>
            <Heading style={{ marginBottom: space.sm }}>{s.heading}</Heading>
            <Blocks blocks={s.body} />
          </View>
        ))}
        <Spacer h={space.lg} />
        <Button
          variant="secondary"
          label={`Read our ${other.label.toLowerCase()}`}
          onPress={() => router.replace({ pathname: '/policy', params: { doc: other.doc } })}
        />
        <Spacer h={90} />
      </Screen>
    </>
  );
}

const text = { fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: colors.ink };

/** A line of policy text: **bold** parts in bold. */
function Rich({ children }: { children: string }) {
  return (
    <>
      {children.split(/\*\*(.+?)\*\*/).map((part, i) =>
        i % 2 ? (
          <Text key={i} style={{ fontFamily: fonts.sansBold }}>
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </>
  );
}

function Blocks({ blocks }: { blocks: PolicyBlock[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        if ('h' in b)
          return (
            <Text key={i} style={[text, { fontFamily: fonts.sansBold, marginTop: space.md, marginBottom: space.xs }]}>
              {b.h}
            </Text>
          );
        if ('ul' in b)
          return (
            <View key={i} style={{ marginBottom: space.sm }}>
              {b.ul.map((item, j) => (
                <View key={j} style={{ flexDirection: 'row', marginBottom: 4 }}>
                  <Text style={[text, { width: 18 }]}>•</Text>
                  <Text style={[text, { flex: 1 }]}>
                    <Rich>{item}</Rich>
                  </Text>
                </View>
              ))}
            </View>
          );
        if ('table' in b)
          return (
            <View key={i} style={{ marginBottom: space.sm, borderTopWidth: 0.5, borderColor: colors.stone }}>
              {b.table.map((row, j) => (
                <View
                  key={j}
                  style={{ flexDirection: 'row', borderBottomWidth: 0.5, borderColor: colors.stone, paddingVertical: 6 }}
                >
                  {row.map((cell, k) => (
                    <Text
                      key={k}
                      style={[
                        text,
                        { width: ['22%', '44%', '34%'][k], paddingRight: 8, fontSize: 14 },
                        j === 0 && { fontFamily: fonts.sansBold },
                      ]}
                    >
                      {cell}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          );
        return (
          <Text key={i} style={[text, { marginBottom: space.sm }]}>
            <Rich>{b.p}</Rich>
          </Text>
        );
      })}
    </>
  );
}
