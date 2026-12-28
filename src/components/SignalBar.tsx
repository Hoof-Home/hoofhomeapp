import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useStore } from '@/data/store';
import { addDays, formatDate, today, toISODate } from '@/data/util';
import { colors, fonts, space } from '@/theme';

import type { Press } from './press';
import { toast } from './Toast';
import { Icon, type IconName } from './ui';

/** "09:14", "yesterday at 17:40" or "12 Dec". */
function when(iso: string): string {
  const d = new Date(iso);
  const day = toISODate(d);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (day === today()) return `at ${time}`;
  return day === addDays(today(), -1) ? `yesterday at ${time}` : `on ${formatDate(day, { weekday: false })}`;
}

function Bar(p: { icon: IconName; text: string; action: string; onPress: () => void; alarm?: boolean }) {
  const ink = p.alarm ? colors.white : colors.ink;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion={p.alarm ? 'assertive' : 'polite'}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: p.alarm ? colors.rose : colors.oat,
        paddingLeft: space.lg,
        paddingRight: 6,
        minHeight: 48,
        paddingVertical: 4,
      }}
    >
      <Icon name={p.icon} size={17} color={p.alarm ? colors.white : colors.saddle} />
      <Text style={{ flex: 1, fontFamily: fonts.sansMedium, fontSize: 13.5, lineHeight: 19, color: ink }}>{p.text}</Text>
      <Pressable
        onPress={p.onPress}
        accessibilityRole="button"
        accessibilityLabel={p.action}
        style={({ pressed }: Press) => ({
          minHeight: 40,
          paddingHorizontal: 12,
          justifyContent: 'center',
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text style={{ fontFamily: fonts.sansBold, fontSize: 13.5, color: ink }}>{p.action}</Text>
      </Pressable>
    </View>
  );
}

/**
 * Sits above the bottom bar when there's something to say about the signal: there is none, so this is what was here
 * last, and whatever they do now will be saved when it's back. If the server ever says no to a change, it says so here.
 */
export function SignalBar() {
  const { signal, syncProblem, clearSyncProblem, tryAgain } = useStore();
  const [trying, setTrying] = useState(false);
  const waited = useRef(false);
  const lost = signal?.state === 'lost';

  useEffect(() => {
    if (!lost) setTrying(false);
  }, [lost]);

  useEffect(() => {
    if (!signal) return;
    if (signal.state !== 'ok') waited.current ||= signal.state === 'lost' && signal.waiting > 0;
    else if (waited.current) {
      waited.current = false;
      if (!syncProblem) toast('Back online. Everything’s saved');
    }
  }, [signal, syncProblem]);

  if (syncProblem) return <Bar alarm icon="alert-circle" text={syncProblem} action="OK" onPress={clearSyncProblem} />;
  if (!signal || signal.state === 'ok') return null;

  const n = signal.waiting;
  const asItWas = signal.asOf ? `Showing the yard as it was ${when(signal.asOf)}.` : '';
  if (signal.state === 'slow') {
    if (!n && !signal.old) return null;
    return <Bar icon="wifi" text={`Weak signal. ${n ? 'Still saving…' : asItWas}`} action="Try again" onPress={tryAgain} />;
  }
  return (
    <Bar
      icon="wifi-off"
      text={`No signal. ${n ? `Your ${n === 1 ? 'change' : `${n} changes`} will be saved when it’s back.` : asItWas}`}
      action={trying ? 'Trying…' : 'Try again'}
      onPress={() => {
        setTrying(true);
        setTimeout(() => setTrying(false), 3000);
        tryAgain();
      }}
    />
  );
}
