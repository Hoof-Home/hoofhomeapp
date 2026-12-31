import React from 'react';
import { View } from 'react-native';

import { Card, Row, Section, Select, Small, Toggle } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { HALF_HOURS, inQuietHours } from '@/data/util';
import { space } from '@/theme';

const DEFAULT_QUIET = { from: '21:00', to: '07:00' };

/** Quiet hours: the signed-in person picks times when push notifications are silenced. They still land in the inbox. */
export function QuietHours() {
  const { mutate } = useStore();
  const me = useMe();
  const q = me.quiet;
  const set = (next: { from: string; to: string } | undefined) =>
    mutate((d) => {
      const u = d.users.find((x) => x.id === me.id);
      if (u) u.quiet = next;
    });

  return (
    <Section title="Quiet hours">
      <Card style={!q && { paddingBottom: 4 }}>
        <Toggle
          label="Silence push notifications"
          hint="Between the times you choose, nothing pops up on your phone. Everything still goes in your inbox."
          value={!!q}
          onChange={(v) => set(v ? DEFAULT_QUIET : undefined)}
        />
        {q && (
          <>
            <Row gap={space.md}>
              <View style={{ flex: 1 }}>
                <Select label="From" value={q.from} options={HALF_HOURS} onChange={(from) => set({ ...q, from })} />
              </View>
              <View style={{ flex: 1 }}>
                <Select label="Until" value={q.to} options={HALF_HOURS} onChange={(to) => set({ ...q, to })} />
              </View>
            </Row>
            <Small>
              {q.from === q.to
                ? 'Pick two different times.'
                : `Silenced from ${q.from} to ${q.to}${q.from > q.to ? ' the next morning' : ''}.${
                    inQuietHours(q) ? ' Quiet hours are on now.' : ''
                  }`}
            </Small>
          </>
        )}
      </Card>
    </Section>
  );
}
